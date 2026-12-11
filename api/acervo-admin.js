// Painel admin > Acervo > Versões e Métricas.
//
// POST /api/acervo-admin  { action, ...dados }   (token da sessão no header; só admin)
//   versoes.list                      lista as versões da página
//   versoes.save   { versao }         cria ou atualiza uma versão
//   config.get                        pixel_id, clarity_id e afins
//   config.save    { chave, valor }   grava uma configuração
//   mudancas.list / mudancas.add { versao, o_que_mudou, por_que }   (linha do tempo; a tela nova é Andamento > Alterações)
//   (versoes.save também registra sozinho na linha do tempo o que mudou de preço, checkout, status e endereço)
//   links.list / links.add { link } / links.remove { id }  (links com UTM salvos, com visitas e vendas de cada um)
//   metricas       { de, ate }        números do período: resumo, período anterior, por dia, por versão, por origem, seções, vendas
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

async function requireAdmin(req) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return null
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return null
  const { data: profile } = await supabase.from('users').select('id, email, is_admin').eq('id', data.user.id).maybeSingle()
  return profile?.is_admin ? profile : null
}

const CAMPOS_VERSAO = ['id', 'codigo', 'nome', 'rota', 'status', 'preco', 'preco_de', 'preco_nota', 'reforco', 'checkout_url', 'o_que_muda', 'inicio', 'fim']
const CONFIG_PUBLICA = new Set(['pixel_id', 'clarity_id'])

// O que muda numa versão e vale registrar na linha do tempo (Andamento > Alterações),
// com o valor de antes e o de depois
const RASTREADOS = [
  { campo: 'preco', tipo: 'preco', rotulo: 'Preço' },
  { campo: 'preco_de', tipo: 'preco', rotulo: 'Preço "de"' },
  { campo: 'checkout_url', tipo: 'checkout', rotulo: 'Checkout' },
  { campo: 'status', tipo: 'status', rotulo: 'Status' },
  { campo: 'rota', tipo: 'versao', rotulo: 'Endereço' },
]
const STATUS_VERSAO = { ativa: 'ativa', pausada: 'pausada', rascunho: 'rascunho' }
async function registrarMudancasDaVersao(antes, depois, quem) {
  try {
    const linhas = []
    const base = { produto: 'acervo', origem: 'automatico', quem, versao: String(depois.id), ref: String(depois.id) }
    if (!antes) {
      linhas.push({ ...base, tipo: 'versao', o_que_mudou: `Versão ${depois.id} criada${depois.nome ? ` (${depois.nome})` : ''}`, por_que: depois.o_que_muda || '', depois: depois.preco || null })
    } else {
      for (const r of RASTREADOS) {
        const a = antes[r.campo] ?? '', d = depois[r.campo] ?? ''
        if (String(a) === String(d)) continue
        const fmt = (x) => (r.campo === 'status' ? (STATUS_VERSAO[x] || x || '') : String(x || ''))
        linhas.push({ ...base, tipo: r.tipo, o_que_mudou: `${r.rotulo} da versão ${depois.id}: ${fmt(a) || 'vazio'} → ${fmt(d) || 'vazio'}`, por_que: '', antes: fmt(a) || null, depois: fmt(d) || null })
      }
    }
    if (!linhas.length) return
    const { error } = await supabase.from('acervo_mudancas').insert(linhas)
    if (error) console.error('linha do tempo (versão):', error.message)
  } catch (e) {
    console.error('linha do tempo (versão):', e?.message || e)
  }
}

async function salvarVersao(v, quem = '') {
  const linha = {}
  for (const k of CAMPOS_VERSAO) if (k in v) linha[k] = v[k] === '' && (k === 'inicio' || k === 'fim') ? null : v[k]
  if (!linha.id || !linha.rota) return { error: 'Versão precisa de id e rota.' }
  linha.updated_at = new Date().toISOString()
  const { data: antes } = await supabase.from('acervo_versoes').select('*').eq('id', linha.id).maybeSingle()
  const { data, error } = await supabase.from('acervo_versoes').upsert(linha, { onConflict: 'id' }).select().maybeSingle()
  if (error) return { error: error.message }
  // Registro na linha do tempo por último: a versão já foi salva, e um erro aqui não volta pra tela
  if (data) await registrarMudancasDaVersao(antes, data, quem)
  return { versao: data }
}

// Busca tudo do período em poucas consultas e agrega aqui (volume pequeno)
// Resumo enxuto do período anterior de mesmo tamanho, pra mostrar a variação
async function resumoAnterior(ini, fim) {
  const tam = new Date(fim).getTime() - new Date(ini).getTime()
  const ini0 = new Date(new Date(ini).getTime() - tam).toISOString()
  const [{ data: eventos }, { data: vendas }] = await Promise.all([
    supabase.from('acervo_eventos').select('tipo, visitante').in('tipo', ['page_view', 'checkout_click']).gte('created_at', ini0).lt('created_at', ini).limit(50000),
    supabase.from('acervo_vendas').select('valor, status, tipo_oferta').eq('status', 'paid').gte('criado_em', ini0).lt('criado_em', ini).limit(5000),
  ])
  const ev = eventos || [], vd = vendas || []
  const principais = vd.filter(v => !v.tipo_oferta || v.tipo_oferta === 'main')
  return {
    visitas: ev.filter(e => e.tipo === 'page_view').length,
    visitantes: new Set(ev.filter(e => e.tipo === 'page_view').map(e => e.visitante)).size,
    clicaram_comprar: new Set(ev.filter(e => e.tipo === 'checkout_click').map(e => e.visitante)).size,
    vendas: principais.length,
    receita: vd.reduce((t, v) => t + (Number(v.valor) || 0), 0),
  }
}

// Dia (America/Sao_Paulo) de um instante, pra agrupar por dia do jeito que a Ingrid vê
const diaSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))

async function metricas({ de, ate }) {
  const ini = de ? new Date(de).toISOString() : new Date(Date.now() - 30 * 864e5).toISOString()
  const fim = ate ? new Date(new Date(ate).getTime() + 864e5).toISOString() : new Date(Date.now() + 864e5).toISOString()

  const [{ data: eventos, error: e1 }, { data: vendas, error: e2 }, anterior] = await Promise.all([
    supabase.from('acervo_eventos').select('tipo, visitante, sessao, variante, utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, fbclid, fbc, dispositivo, cidade, estado, created_at, dados').gte('created_at', ini).lt('created_at', fim).limit(50000),
    supabase.from('acervo_vendas').select('*').gte('criado_em', ini).lt('criado_em', fim).order('criado_em', { ascending: false }).limit(5000),
    resumoAnterior(ini, fim).catch(() => null),
  ])
  if (e1 || e2) return { error: (e1 || e2).message }

  // Venda = pedido pago da oferta principal. O order bump chega como pedido
  // separado: entra na receita e no "levaram o bump", não na conta de vendas.
  const pagas = vendas.filter(v => v.status === 'paid')
  const ehBump = (v) => Boolean(v.tipo_oferta) && v.tipo_oferta !== 'main'
  const aprovadas = pagas.filter(v => !ehBump(v))
  const kits = pagas.filter(ehBump)
  const soma = (lista) => lista.reduce((t, v) => t + (Number(v.valor) || 0), 0)

  function funil(filtro) {
    const ev = eventos.filter(filtro.ev)
    const vd = aprovadas.filter(filtro.vd)
    const visitantes = new Set(ev.filter(e => e.tipo === 'page_view').map(e => e.visitante))
    const preco = new Set(ev.filter(e => e.tipo === 'secao_vista' && e.dados?.secao === 'preco').map(e => e.visitante))
    const cliques = new Set(ev.filter(e => e.tipo === 'checkout_click').map(e => e.visitante))
    const checkout = ev.filter(e => e.tipo === 'checkout_carregou')
    return {
      visitas: ev.filter(e => e.tipo === 'page_view').length,
      visitantes: visitantes.size,
      chegaram_no_preco: preco.size,
      clicaram_comprar: cliques.size,
      abriram_checkout: new Set(checkout.map(e => e.visitante || e.dados?.pedido)).size,
      vendas: vd.length,
      com_bump: kits.filter(filtro.vd).length,
      receita: soma(vd) + soma(kits.filter(filtro.vd)),
    }
  }

  const resumo = funil({ ev: () => true, vd: () => true })

  const variantes = [...new Set([...eventos.map(e => e.variante), ...aprovadas.map(v => v.variante)].filter(Boolean))].sort()
  const porVersao = variantes.map(v => ({ variante: v, ...funil({ ev: e => e.variante === v, vd: s => s.variante === v }) }))

  // Visitas e vendas agrupadas por cada dimensão da UTM. Com o modelo da Cakto no anúncio,
  // campanha = utm_campaign, conjunto = utm_medium, anúncio = utm_content, posicionamento = utm_term.
  const limpo = (v) => (v && String(v).length > 1 ? String(v) : '')
  // Canal: anúncio da Meta (clique com fbclid ou utm da Meta), link com UTM próprio, ou o site
  // de onde a pessoa veio. WhatsApp e e-mail chegam sem referrer, por isso os links deles precisam de UTM.
  const FONTES_META = new Set(['fb', 'ig', 'an', 'msg', 'facebook', 'instagram', 'meta'])
  const canalDe = (o) => {
    const src = limpo(o.utm_source).toLowerCase()
    if (o.fbclid || o.fbc || (FONTES_META.has(src) && String(o.utm_campaign || '').includes('|'))) return 'Anúncio Meta'
    if (src) {
      if (src === 'ig-organico' || src === 'instagram' || src === 'ig') return 'Instagram orgânico'
      if (src === 'fb-organico' || src === 'facebook' || src === 'fb') return 'Facebook orgânico'
      if (src === 'manychat') return 'Instagram orgânico'
      if (src === 'whatsapp-api') return 'WhatsApp API'
      if (src === 'whatsapp' || src === 'wpp') return 'WhatsApp'
      if (src === 'emailmkt' || src === 'email' || src === 'e-mail' || src === 'newsletter') return 'E-mail'
      if (['cpc', 'ppc', 'paid', 'display', 'video', 'influencer'].includes(limpo(o.utm_medium).toLowerCase())) return `Anúncio: ${src}`
      return `Link com UTM: ${src}`
    }
    const ref = String(o.referrer || '').toLowerCase()
    if (!ref) return 'Direto ou sem origem'
    if (ref.includes('instagram.')) return 'Instagram orgânico'
    if (ref.includes('facebook.') || ref.includes('fb.')) return 'Facebook orgânico'
    if (ref.includes('google.')) return 'Google'
    if (ref.includes('youtube.') || ref.includes('youtu.be')) return 'YouTube'
    if (ref.includes('tiktok.')) return 'TikTok'
    if (ref.includes('metodoavva.com')) return 'Dentro do site'
    try { return `Outro: ${new URL(ref).hostname.replace(/^www\./, '')}` } catch { return 'Outro' }
  }
  const DIMENSOES = {
    canal: canalDe,
    origem: (o) => [limpo(o.utm_source) || '(sem origem)', limpo(o.utm_medium), limpo(o.utm_campaign)].filter(Boolean).join(' · '),
    campanha: (o) => limpo(o.utm_campaign) || '(sem campanha)',
    conjunto: (o) => limpo(o.utm_medium) || '(sem conjunto)',
    anuncio: (o) => limpo(o.utm_content) || '(sem anúncio)',
    posicionamento: (o) => limpo(o.utm_term) || '(sem posicionamento)',
  }
  const agrupar = (chave) => {
    const g = {}
    for (const e of eventos.filter(e => e.tipo === 'page_view')) {
      const k = chave(e); g[k] = g[k] || { origem: k, visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
      g[k].visitas++; g[k].visitantes.add(e.visitante)
    }
    for (const v of aprovadas) {
      const k = chave(v); g[k] = g[k] || { origem: k, visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
      g[k].vendas++; g[k].receita += Number(v.valor) || 0
    }
    return Object.values(g).map(x => ({ ...x, visitantes: x.visitantes.size })).sort((a, b) => b.vendas - a.vendas || b.visitas - a.visitas).slice(0, 60)
  }
  const porOrigem = agrupar(DIMENSOES.origem)
  const porDimensao = Object.fromEntries(Object.entries(DIMENSOES).map(([k, f]) => [k, agrupar(f)]))

  const porDispositivo = {}
  for (const e of eventos.filter(e => e.tipo === 'page_view')) {
    const k = e.dispositivo || '?'; porDispositivo[k] = (porDispositivo[k] || 0) + 1
  }

  // Até onde as pessoas chegam: visitantes únicos que viram cada seção
  const secoes = {}
  for (const e of eventos.filter(e => e.tipo === 'secao_vista')) {
    const k = e.dados?.secao || '?'; secoes[k] = secoes[k] || new Set(); secoes[k].add(e.visitante)
  }
  const ORDEM = ['hero', 'o-que-encontra', 'como-funciona', 'espiadinha', 'preco', 'pra-quem', '30-dias', 'quem-faz', 'faq']
  const leitura = ORDEM.map(k => ({ secao: k, visitantes: secoes[k]?.size || 0 }))

  const espiadinhas = eventos.filter(e => e.tipo === 'espiadinha_aberta').length
  const abandonos = eventos.filter(e => e.tipo === 'checkout_abandono').length

  // Jornada de cada venda: primeira visita e origem do visitante
  const porVisitante = {}
  for (const e of eventos) {
    if (!e.visitante) continue
    const j = porVisitante[e.visitante] = porVisitante[e.visitante] || { primeira: e.created_at, visitas: 0, secoes: new Set() }
    if (e.created_at < j.primeira) j.primeira = e.created_at
    if (e.tipo === 'page_view') j.visitas++
    if (e.tipo === 'secao_vista' && e.dados?.secao) j.secoes.add(e.dados.secao)
  }
  const lista = vendas.slice(0, 200).map(v => {
    const j = v.visitante ? porVisitante[v.visitante] : null
    return {
      pedido_id: v.pedido_id, ref_id: v.ref_id, status: v.status, evento: v.evento, variante: v.variante,
      valor: v.valor, metodo: v.metodo, nome: v.nome, email: v.email, cidade: v.cidade, estado: v.estado,
      utm_source: v.utm_source, utm_campaign: v.utm_campaign, utm_content: v.utm_content, utm_term: v.utm_term,
      fbc: Boolean(v.fbc), fbp: Boolean(v.fbp), criado_em: v.criado_em, pago_em: v.pago_em,
      jornada: j ? { primeira_visita: j.primeira, visitas: j.visitas, secoes: j.secoes.size } : null,
    }
  })

  const pendentes = vendas.filter(v => v.status === 'waiting_payment').length
  const reembolsos = vendas.filter(v => ['refunded', 'chargedback', 'refund_requested'].includes(v.status)).length

  // Dia a dia: visitas, visitantes, vendas e receita, com os dias sem nada preenchidos com zero
  const dias = {}
  for (let t = new Date(ini).getTime(); t < new Date(fim).getTime(); t += 864e5) dias[diaSP(new Date(t).toISOString())] = { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
  for (const e of eventos) {
    if (e.tipo !== 'page_view') continue
    const d = dias[diaSP(e.created_at)] = dias[diaSP(e.created_at)] || { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
    d.visitas++; d.visitantes.add(e.visitante)
  }
  for (const v of pagas) {
    const d = dias[diaSP(v.criado_em)] = dias[diaSP(v.criado_em)] || { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
    if (!ehBump(v)) d.vendas++
    d.receita += Number(v.valor) || 0
  }
  const porDia = Object.entries(dias).sort(([a], [b]) => a.localeCompare(b)).map(([dia, d]) => ({ dia, visitas: d.visitas, visitantes: d.visitantes.size, vendas: d.vendas, receita: d.receita }))

  return {
    periodo: { de: ini, ate: fim },
    resumo: { ...resumo, espiadinhas, abandonos, pendentes, reembolsos, eventos: eventos.length },
    anterior, porDia,
    porVersao, porOrigem, porDimensao, porDispositivo, leitura, vendas: lista,
  }
}

// Lista os links salvos com o que cada um trouxe: visitas e visitantes (page_view com as mesmas UTMs)
// e vendas pagas da oferta principal com as mesmas UTMs. Sem limite de data: o link vale desde que foi criado.
async function listarLinks() {
  const { data: links, error } = await supabase.from('acervo_links').select('*').order('created_at', { ascending: false })
  if (error) return { error: error.message }
  if (!links?.length) return { links: [] }
  const [{ data: ev }, { data: vd }] = await Promise.all([
    supabase.from('acervo_eventos').select('visitante, utm_source, utm_medium, utm_campaign, utm_content, utm_term').eq('tipo', 'page_view').not('utm_source', 'is', null).neq('utm_source', ''),
    supabase.from('acervo_vendas').select('valor, status, tipo_oferta, utm_source, utm_medium, utm_campaign, utm_content, utm_term').eq('status', 'paid'),
  ])
  const chave = (o) => ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].map(k => String(o[k] || '').trim().toLowerCase()).join('|')
  const stats = {}
  for (const e of ev || []) { const k = chave(e); stats[k] = stats[k] || { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }; stats[k].visitas++; stats[k].visitantes.add(e.visitante) }
  for (const v of vd || []) {
    const k = chave(v); stats[k] = stats[k] || { visitas: 0, visitantes: new Set(), vendas: 0, receita: 0 }
    if (!v.tipo_oferta || v.tipo_oferta === 'main') stats[k].vendas++
    stats[k].receita += Number(v.valor) || 0
  }
  return { links: links.map(l => { const s = stats[chave(l)]; return { ...l, visitas: s?.visitas || 0, visitantes: s?.visitantes.size || 0, vendas: s?.vendas || 0, receita: s?.receita || 0 } }) }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const admin = await requireAdmin(req)
  if (!admin) return res.status(401).json({ error: 'Sem permissão.' })

  const body = req.body && typeof req.body === 'object' ? req.body : {}
  const { action } = body
  try {
    if (action === 'versoes.list') {
      const { data, error } = await supabase.from('acervo_versoes').select('*').order('id')
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ versoes: data })
    }
    if (action === 'versoes.save') return res.status(200).json(await salvarVersao(body.versao || {}, admin.email || ''))
    if (action === 'config.get') {
      const { data } = await supabase.from('acervo_config').select('chave, valor, publico, updated_at')
      return res.status(200).json({ config: data || [], capi: Boolean(process.env.META_CAPI_TOKEN) })
    }
    if (action === 'config.save') {
      const chave = String(body.chave || '')
      if (!chave) return res.status(400).json({ error: 'Chave vazia.' })
      const { error } = await supabase.from('acervo_config').upsert({ chave, valor: String(body.valor ?? ''), publico: CONFIG_PUBLICA.has(chave), updated_at: new Date().toISOString() }, { onConflict: 'chave' })
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ ok: true })
    }
    if (action === 'mudancas.list') {
      const { data, error } = await supabase.from('acervo_mudancas').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ mudancas: data })
    }
    if (action === 'mudancas.add') {
      const o_que_mudou = String(body.o_que_mudou || '').trim()
      if (!o_que_mudou) return res.status(400).json({ error: 'Diga o que mudou.' })
      const { error } = await supabase.from('acervo_mudancas').insert({ versao: body.versao || null, o_que_mudou, por_que: String(body.por_que || ''), quem: admin.email || '', produto: 'acervo', origem: 'manual', tipo: String(body.tipo || '') })
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ ok: true })
    }
    if (action === 'metricas') return res.status(200).json(await metricas(body))
    if (action === 'links.list') return res.status(200).json(await listarLinks())
    if (action === 'links.add') {
      const l = body.link || {}
      const nome = String(l.nome || '').trim()
      if (!nome) return res.status(400).json({ error: 'Dê um nome pro link.' })
      if (!String(l.link || '').startsWith('http')) return res.status(400).json({ error: 'Link inválido.' })
      const { error } = await supabase.from('acervo_links').insert({
        nome, grupo: String(l.grupo || 'organico'), canal: String(l.canal || ''), versao: l.versao || null, rota: String(l.rota || '/acervo-de-anuncios'),
        utm_source: String(l.utm_source || ''), utm_medium: String(l.utm_medium || ''), utm_campaign: String(l.utm_campaign || ''), utm_content: String(l.utm_content || ''), utm_term: String(l.utm_term || ''),
        link: String(l.link), quem: admin.email || '',
      })
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ ok: true })
    }
    if (action === 'links.remove') {
      const { error } = await supabase.from('acervo_links').delete().eq('id', Number(body.id))
      if (error) return res.status(500).json({ error: error.message })
      return res.status(200).json({ ok: true })
    }
    return res.status(400).json({ error: 'Ação desconhecida.' })
  } catch (err) {
    console.error('acervo-admin', err)
    return res.status(500).json({ error: 'Erro interno.' })
  }
}
