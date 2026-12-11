// Painel admin > Acervo > Métricas > Anúncios.
//
// Lê o desempenho dos anúncios na conta da Meta e cruza com o que o Hub mediu
// (visitas e vendas com a UTM que a Meta preenche: "nome|número" da campanha,
// do conjunto e do anúncio). Só leitura: nenhuma chamada daqui cria, pausa ou
// edita anúncio, e nenhum token sai desta função.
//
// POST /api/meta-ads  { de, ate }   (token da sessão no header; só admin)
//   → { configurado: false, motivo }                         sem token ou sem conta
//   → { error }                                               a Meta recusou ou não respondeu
//   → { configurado: true, conta, periodo, resumo, porDia, campanhas, tokenDe }
//
// Variáveis na Vercel:
//   META_AD_ACCOUNT_ID   número da conta de anúncios (com ou sem "act_")
//   META_ADS_TOKEN       token de leitura (ads_read). Opcional: sem ele, tenta o META_CAPI_TOKEN
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const GRAPH = 'https://graph.facebook.com/v21.0'
const TEMPO_LIMITE = 12000
const CACHE_MS = 10 * 60 * 1000

async function requireAdmin(req) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return null
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return null
  const { data: profile } = await supabase.from('users').select('id, email, is_admin').eq('id', data.user.id).maybeSingle()
  return profile?.is_admin ? profile : null
}

export function credenciais() {
  const conta = String(process.env.META_AD_ACCOUNT_ID || '').trim().replace(/^act_/, '')
  const token = process.env.META_ADS_TOKEN || process.env.META_CAPI_TOKEN || ''
  const tokenDe = process.env.META_ADS_TOKEN ? 'ads' : process.env.META_CAPI_TOKEN ? 'pixel' : ''
  return { conta, token, tokenDe }
}

// Mensagem em português pros erros mais comuns da Meta
export function explicarErroMeta(body) {
  const e = body?.error || {}
  if (e.code === 190) return 'A Meta recusou o token (inválido ou vencido). Gere um token novo no Gerenciador de Negócios.'
  if (e.code === 10 || e.code === 200 || e.code === 294 || /ads_read|permission/i.test(e.message || '')) return 'O token não tem permissão pra ler anúncios (ads_read). Gere um token de usuário do sistema com essa permissão.'
  if (e.code === 100 && /act_/.test(e.message || '')) return 'A Meta não encontrou essa conta de anúncios. Confira o META_AD_ACCOUNT_ID.'
  if (e.code === 17 || e.code === 4 || e.code === 32) return 'A Meta pediu pra esperar um pouco (limite de consultas). Tente de novo em alguns minutos.'
  return `A Meta respondeu com erro${e.message ? `: ${e.message}` : ''}.`
}

async function pedir(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE)
  try {
    const r = await fetch(url, { signal: ctrl.signal })
    const body = await r.json().catch(() => ({}))
    if (!r.ok || body.error) throw new Error(explicarErroMeta(body))
    return body
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('A Meta não respondeu a tempo.')
    throw e
  } finally {
    clearTimeout(t)
  }
}

// Lê todas as páginas de um endpoint de insights (a Meta devolve 25 por vez por padrão)
async function insights(conta, token, params) {
  const q = new URLSearchParams({ access_token: token, limit: '500', ...params })
  let url = `${GRAPH}/act_${conta}/insights?${q}`
  const linhas = []
  for (let i = 0; i < 6 && url; i++) {
    const body = await pedir(url)
    linhas.push(...(body.data || []))
    url = body.paging?.next || ''
  }
  return linhas
}

const num = (v) => Number(v) || 0
const acao = (lista, tipo) => num((lista || []).find(a => a.action_type === tipo)?.value)
const compras = (l) => acao(l.actions, 'purchase') || acao(l.actions, 'omni_purchase')
const valorCompras = (l) => acao(l.action_values, 'purchase') || acao(l.action_values, 'omni_purchase')

// Último pedaço de "nome|número" → o número que a Meta preencheu
const idDe = (v) => {
  const s = String(v || '')
  const i = s.lastIndexOf('|')
  return i >= 0 ? s.slice(i + 1).trim() : ''
}

function novoHub() { return { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 } }
function fecharHub(h) { return { visitas: h.visitas, visitantes: h.visitantes.size, vendas: h.vendas, receita: h.receita } }

// O que o Hub mediu por campanha, conjunto e anúncio da Meta no período
async function hubPorAnuncio(ini, fim) {
  const [{ data: eventos }, { data: vendas }] = await Promise.all([
    supabase.from('acervo_eventos').select('visitante, utm_campaign, utm_medium, utm_content').eq('tipo', 'page_view').like('utm_campaign', '%|%').gte('created_at', ini).lt('created_at', fim).limit(50000),
    supabase.from('acervo_vendas').select('valor, status, tipo_oferta, utm_campaign, utm_medium, utm_content').eq('status', 'paid').like('utm_campaign', '%|%').gte('criado_em', ini).lt('criado_em', fim).limit(5000),
  ])
  const mapa = { campanha: {}, conjunto: {}, anuncio: {}, total: novoHub() }
  const pega = (nivel, id) => (mapa[nivel][id] = mapa[nivel][id] || novoHub())
  for (const e of eventos || []) {
    const ids = { campanha: idDe(e.utm_campaign), conjunto: idDe(e.utm_medium), anuncio: idDe(e.utm_content) }
    mapa.total.visitas++; mapa.total.visitantes.add(e.visitante)
    for (const [nivel, id] of Object.entries(ids)) {
      if (!id) continue
      const h = pega(nivel, id); h.visitas++; h.visitantes.add(e.visitante)
    }
  }
  for (const v of vendas || []) {
    const principal = !v.tipo_oferta || v.tipo_oferta === 'main'
    const ids = { campanha: idDe(v.utm_campaign), conjunto: idDe(v.utm_medium), anuncio: idDe(v.utm_content) }
    if (principal) mapa.total.vendas++
    mapa.total.receita += num(v.valor)
    for (const [nivel, id] of Object.entries(ids)) {
      if (!id) continue
      const h = pega(nivel, id)
      if (principal) h.vendas++
      h.receita += num(v.valor)
    }
  }
  return mapa
}

const metaDe = (l) => ({
  gasto: num(l.spend), impressoes: num(l.impressions), cliques: num(l.clicks), cliques_link: num(l.inline_link_clicks),
  compras: compras(l), valor_compras: valorCompras(l),
})
const somar = (a, b) => { for (const k of Object.keys(b)) a[k] = num(a[k]) + num(b[k]); return a }

const cache = new Map()

export async function anuncios({ de, ate }) {
  const { conta, token, tokenDe } = credenciais()
  if (!token) return { configurado: false, motivo: 'sem_token' }
  if (!conta) return { configurado: false, motivo: 'sem_conta' }

  const hoje = new Date().toISOString().slice(0, 10)
  const since = /^\d{4}-\d{2}-\d{2}$/.test(de || '') ? de : new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
  const until = /^\d{4}-\d{2}-\d{2}$/.test(ate || '') ? ate : hoje
  const chave = `${conta}:${since}:${until}`
  const guardado = cache.get(chave)
  if (guardado && Date.now() - guardado.em < CACHE_MS) return { ...guardado.dados, cache: true }

  const ini = new Date(since).toISOString()
  const fim = new Date(new Date(until).getTime() + 864e5).toISOString()
  const time_range = JSON.stringify({ since, until })
  const campos = 'spend,impressions,clicks,inline_link_clicks,actions,action_values'

  const [contaInfo, porDiaBruto, porAnuncioBruto, hub] = await Promise.all([
    pedir(`${GRAPH}/act_${conta}?fields=id,name,currency,account_status&access_token=${encodeURIComponent(token)}`),
    insights(conta, token, { fields: campos, time_range, time_increment: '1', level: 'account' }),
    insights(conta, token, { fields: `campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,${campos}`, time_range, level: 'ad' }),
    hubPorAnuncio(ini, fim),
  ])

  const porDia = porDiaBruto.map(l => ({ dia: l.date_start, ...metaDe(l) })).sort((a, b) => a.dia.localeCompare(b.dia))

  // Árvore campanha → conjunto → anúncio, cada nível com o lado da Meta e o lado do Hub
  const campanhas = {}
  for (const l of porAnuncioBruto) {
    const c = campanhas[l.campaign_id] = campanhas[l.campaign_id] || { id: l.campaign_id, nome: l.campaign_name, meta: {}, conjuntos: {} }
    const s = c.conjuntos[l.adset_id] = c.conjuntos[l.adset_id] || { id: l.adset_id, nome: l.adset_name, meta: {}, anuncios: [] }
    const m = metaDe(l)
    somar(c.meta, m); somar(s.meta, m)
    s.anuncios.push({ id: l.ad_id, nome: l.ad_name, meta: m, hub: fecharHub(hub.anuncio[l.ad_id] || novoHub()) })
  }
  const porGasto = (a, b) => b.meta.gasto - a.meta.gasto
  const arvore = Object.values(campanhas).map(c => ({
    ...c, hub: fecharHub(hub.campanha[c.id] || novoHub()),
    conjuntos: Object.values(c.conjuntos).map(s => ({ ...s, hub: fecharHub(hub.conjunto[s.id] || novoHub()), anuncios: s.anuncios.sort(porGasto) })).sort(porGasto),
  })).sort(porGasto)

  const resumo = { gasto: 0, impressoes: 0, cliques: 0, cliques_link: 0, compras: 0, valor_compras: 0 }
  for (const d of porDia) somar(resumo, { gasto: d.gasto, impressoes: d.impressoes, cliques: d.cliques, cliques_link: d.cliques_link, compras: d.compras, valor_compras: d.valor_compras })

  const dados = {
    configurado: true, tokenDe,
    conta: { id: contaInfo.id, nome: contaInfo.name, moeda: contaInfo.currency, ativa: contaInfo.account_status === 1 },
    periodo: { de: since, ate: until },
    resumo: { meta: resumo, hub: fecharHub(hub.total) },
    porDia, campanhas: arvore,
  }
  cache.set(chave, { em: Date.now(), dados })
  return dados
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const admin = await requireAdmin(req)
  if (!admin) return res.status(401).json({ error: 'Sem permissão.' })
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    return res.status(200).json(await anuncios(body))
  } catch (err) {
    console.error('meta-ads', err.message)
    return res.status(200).json({ error: err.message || 'Erro ao falar com a Meta.' })
  }
}
