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
// Variáveis de ambiente (opcionais):
//   META_CAPI_TOKEN   token da API de Conversões (Gerenciador de Eventos > Configurações)
//   META_PIXEL_ID     id do Pixel (se não vier, usa o da tabela acervo_config)
//   META_TEST_CODE    código de teste do Gerenciador de Eventos, só enquanto valida
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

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

// Eventos da página que também vão pra Meta, com o nome que o Pixel usa
const PARA_META = {
  page_view: 'PageView',
  espiadinha_aberta: 'ViewContent',
  checkout_click: 'InitiateCheckout',
}

const sha = (v) => crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex')

async function enviarParaMeta(eventos, { ip, ua }) {
  const token = process.env.META_CAPI_TOKEN
  if (!token) return { skipped: 'sem_token' }
  let pixel = process.env.META_PIXEL_ID
  if (!pixel) {
    const { data } = await supabase.from('acervo_config').select('valor').eq('chave', 'pixel_id').maybeSingle()
    pixel = data?.valor
  }
  if (!pixel) return { skipped: 'sem_pixel' }

  const data = eventos.filter(e => PARA_META[e.tipo]).map(e => ({
    event_name: PARA_META[e.tipo],
    event_time: Math.floor(Date.now() / 1000),
    event_id: e.id,
    event_source_url: e.url,
    action_source: 'website',
    user_data: {
      client_ip_address: ip || undefined,
      client_user_agent: ua || undefined,
      fbp: e.fbp || undefined,
      fbc: e.fbc || undefined,
      external_id: e.visitante ? [sha(e.visitante)] : undefined,
    },
    custom_data: { acervo_variante: e.variante, ...(e.dados || {}) },
  }))
  if (!data.length) return { skipped: 'nenhum_evento_meta' }

  const body = { data }
  if (process.env.META_TEST_CODE) body.test_event_code = process.env.META_TEST_CODE
  const r = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (!r.ok) {
    console.error('meta capi', r.status, await r.text().catch(() => ''))
    return { error: r.status }
  }
  return { sent: data.length }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })

  const body = ler(req)
  const lista = Array.isArray(body.eventos) ? body.eventos.slice(0, MAX_EVENTOS) : []
  if (!lista.length) return res.status(400).json({ error: 'sem_eventos' })

  const ua = txt(req.headers['user-agent'], 300) || ''
  const ip = ipDoPedido(req)
  const geo = {
    cidade: txt(req.headers['x-vercel-ip-city'] && decodeURIComponent(String(req.headers['x-vercel-ip-city'])), 80),
    estado: txt(req.headers['x-vercel-ip-country-region'], 40),
    pais: txt(req.headers['x-vercel-ip-country'], 8),
  }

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
      dispositivo: dispositivo(ua),
      user_agent: ua,
      dados: e.dados && typeof e.dados === 'object' ? e.dados : {},
    })
  }
  if (!linhas.length) return res.status(400).json({ error: 'eventos_invalidos' })

  const { error } = await supabase.from('acervo_eventos').insert(linhas)
  if (error) console.error('acervo_eventos insert', error)

  let meta = null
  try {
    meta = await enviarParaMeta(lista.filter(e => e && TIPOS.has(e.tipo) && e.id), { ip, ua })
  } catch (err) {
    console.error('meta capi error', err)
  }

  return res.status(200).json({ ok: !error, gravados: linhas.length, meta })
}
