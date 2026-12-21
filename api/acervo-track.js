// Coletor de eventos da página de vendas do Acervo.
//
// A página manda cada evento pra cá (visita, seção vista, clique nos botões),
// e a função grava no Supabase com a localização aproximada que a Vercel já
// descobre pelo IP. Se o Pixel da Meta e o token da API de Conversões estiverem
// configurados, o mesmo evento segue pro servidor da Meta com o mesmo id do
// Pixel do navegador, que é o que evita contar em dobro.
//
// POST /api/acervo-track  { eventos: [ { tipo, id, visitante, sessao, variante, rota, url, referrer, utm, fbclid, fbp, fbc, dados } ] }
//
// Quais eventos vão pra Meta e com que nome está em lib/metaCapi.js.
import { createClient } from '@supabase/supabase-js'
import { nomeMeta, PRODUTO_ACERVO, hashear, cidadeMeta, limpar, enviarEventosMeta } from '../lib/metaCapi.js'
import { ehRobo } from '../lib/robos.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

const TIPOS = new Set(['page_view', 'secao_vista', 'espiadinha_aberta', 'cta_click', 'checkout_click', 'saida'])
const MAX_EVENTOS = 25
const txt = (v, max = 500) => (v == null ? null : String(v).slice(0, max))

function ler(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  try { return JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : (req.body || '{}')) } catch { return {} }
}

function dispositivo(ua = '') {
  if (/iPad|Tablet/i.test(ua)) return 'tablet'
  if (/Mobi|Android|iPhone/i.test(ua)) return 'celular'
  return 'computador'
}

function ipDoPedido(req) {
  const xf = req.headers['x-forwarded-for']
  return (Array.isArray(xf) ? xf[0] : String(xf || '')).split(',')[0].trim() || req.socket?.remoteAddress || null
}

// Eventos da página que também vão pra Meta (nome e dados do produto vêm do lib/metaCapi.js)
async function enviarParaMeta(eventos, { ip, ua, geo = {} }) {
  const data = []
  for (const e of eventos) {
    const nome = nomeMeta(e.tipo, e.dados || {})
    if (!nome) continue
    const custom = { ...PRODUTO_ACERVO, acervo_variante: e.variante, ...(e.dados || {}) }
    if (nome === 'InitiateCheckout' && e.dados?.valor) { custom.value = Number(e.dados.valor); custom.currency = 'BRL' }
    data.push({
      event_name: nome,
      event_time: Math.floor(Date.now() / 1000),
      event_id: e.id,
      event_source_url: e.url,
      action_source: 'website',
      user_data: limpar({
        client_ip_address: ip || undefined,
        client_user_agent: ua || undefined,
        fbp: e.fbp || undefined,
        fbc: e.fbc || undefined,
        external_id: e.visitante ? [hashear(e.visitante)] : undefined,
        ct: geo.cidade ? hashear(cidadeMeta(geo.cidade)) : undefined,
        st: geo.estado ? hashear(geo.estado) : undefined,
        country: geo.pais ? hashear(geo.pais) : undefined,
      }),
      custom_data: custom,
    })
  }
  return enviarEventosMeta(data, { supabase })
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const body = ler(req)
  const ua = txt(req.headers['user-agent'], 300) || ''
  const ip = ipDoPedido(req)

  // Só o veredito (pessoa ou robô), pedido pelo HTML antes da página carregar. Não grava nada.
  if (body.verdito) {
    const robo = ehRobo({ ip, ua })
    return res.status(200).json(robo ? { ok: true, ignorado: robo } : { ok: true })
  }

  const lista = Array.isArray(body.eventos) ? body.eventos.slice(0, MAX_EVENTOS) : []
  if (!lista.length) return res.status(400).json({ error: 'sem_eventos' })
  const geo = {
    cidade: txt(req.headers['x-vercel-ip-city'] && decodeURIComponent(String(req.headers['x-vercel-ip-city'])), 80),
    estado: txt(req.headers['x-vercel-ip-country-region'], 40),
    pais: txt(req.headers['x-vercel-ip-country'], 8),
  }

  // Robô da Meta (revisão de anúncio, checagem de link): não grava, não manda pra Meta.
  // A página recebe `ignorado` e segura o Pixel e o Clarity pra ele também não contar.
  const robo = ehRobo({ ip, ua })
  if (robo) return res.status(200).json({ ok: true, ignorado: robo, gravados: 0 })

  const linhas = []
  for (const e of lista) {
    if (!e || !TIPOS.has(e.tipo)) continue
    linhas.push({
      tipo: e.tipo,
      visitante: txt(e.visitante, 64),
      sessao: txt(e.sessao, 64),
      variante: txt(e.variante, 16),
      rota: txt(e.rota, 120),
      url: txt(e.url, 600),
      referrer: txt(e.referrer, 600),
      utm_source: txt(e.utm?.utm_source, 200),
      utm_medium: txt(e.utm?.utm_medium, 200),
      utm_campaign: txt(e.utm?.utm_campaign, 200),
      utm_term: txt(e.utm?.utm_term, 200),
      utm_content: txt(e.utm?.utm_content, 200),
      fbclid: txt(e.fbclid, 300),
      fbp: txt(e.fbp, 120),
      fbc: txt(e.fbc, 400),
      ...geo,
      ip: txt(ip, 64),
      dispositivo: dispositivo(ua),
      user_agent: ua,
      dados: e.dados && typeof e.dados === 'object' ? e.dados : {},
    })
  }
  if (!linhas.length) return res.status(400).json({ error: 'eventos_invalidos' })

  // Banco e Meta em paralelo: a página espera essa resposta pra carregar o Pixel
  const [gravacao, meta] = await Promise.all([
    supabase.from('acervo_eventos').insert(linhas),
    enviarParaMeta(lista.filter(e => e && TIPOS.has(e.tipo) && e.id), { ip, ua, geo }).catch(err => { console.error('meta capi error', err); return null }),
  ])
  if (gravacao.error) console.error('acervo_eventos insert', gravacao.error)

  return res.status(200).json({ ok: !gravacao.error, gravados: linhas.length, meta })
}
