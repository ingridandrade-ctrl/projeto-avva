// Envio de eventos pra API de Conversões da Meta, usado pelo coletor da
// página (api/acervo-track.js) e pelo webhook da Cakto (api/cakto-webhook.js).
//
// Regra do conjunto: cada etapa do funil tem um dono só, pra Meta não contar
// em dobro.
//   PageView, ViewContent, SecaoPreco, EspiadinhaAberta, InitiateCheckout → página (navegador + servidor, mesmo id)
//   PreencheuCheckout, AddPaymentInfo, BumpAdicionado, Purchase            → webhook da Cakto (só servidor)
//
// InitiateCheckout é o clique no botão de comprar, que é o exemplo da própria Meta pra esse evento
// ("a pessoa clica no botão de checkout"). O checkout da Cakto não tem Pixel nosso: o que acontece lá
// dentro só chega pelo webhook, e o primeiro sinal é a pessoa ter digitado nome e e-mail (PreencheuCheckout).
//
// Variáveis de ambiente:
//   META_CAPI_TOKEN   token da API de Conversões (Gerenciador de Eventos > Configurações)
//   META_PIXEL_ID     id do Pixel (se não vier, usa o da tabela acervo_config)
//   META_TEST_CODE    código de teste do Gerenciador de Eventos, só enquanto valida
import crypto from 'node:crypto'

export const PRODUTO_ACERVO = { content_name: 'Acervo de Anúncios', content_ids: ['acervo-anuncios'], content_type: 'product' }

// Seções que viram evento na Meta: só as que servem de público ou de meta de otimização.
// As outras ficam só no nosso banco, pro painel.
export const SECOES_META = { 'o-que-encontra': 'ViewContent', preco: 'SecaoPreco' }
export const PADRAO_META = new Set(['PageView', 'ViewContent', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase', 'Lead'])

// Nome do evento da Meta pra um evento do coletor (null = fica só no nosso banco)
export function nomeMeta(tipo, dados = {}) {
  if (tipo === 'page_view') return 'PageView'
  if (tipo === 'secao_vista') return SECOES_META[dados.secao] || null
  if (tipo === 'espiadinha_aberta') return 'EspiadinhaAberta'
  if (tipo === 'checkout_click') return 'InitiateCheckout'
  return null
}

export const hashear = (v) => (v == null || v === '' ? undefined : crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex'))

// Cidade no formato da Meta: minúscula, sem acento, sem espaço nem pontuação ("São Paulo" → "saopaulo")
export const cidadeMeta = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')

// Página de vendas, usada como event_source_url quando o pedido não traz a URL do checkout
// (a Meta exige event_source_url em evento de site)
export const URL_PAGINA = 'https://metodoavva.com/acervo-de-anuncios'

// Telefone no formato que a Meta espera: só dígitos, com DDI (Brasil = 55)
export function hashTelefone(v) {
  const d = String(v || '').replace(/\D/g, '')
  if (!d) return undefined
  return hashear(d.length <= 11 ? `55${d}` : d)
}

// Dados da pessoa a partir de um pedido do webhook da Cakto
export function userDataDoPedido(order = {}) {
  const c = order.customer || {}
  const g = order._geo || {}
  const a = { ...(order.address || {}) }
  if (!a.city && g.cidade) a.city = g.cidade
  if (!a.state && g.estado) a.state = g.estado
  if (!a.country && g.pais) a.country = g.pais
  const nome = String(c.name || order.customerName || '').trim().split(/\s+/)
  return limpar({
    em: hashear(c.email || order.customerEmail),
    ph: hashTelefone(c.phone),
    fn: nome[0] ? hashear(nome[0]) : undefined,
    ln: nome.length > 1 ? hashear(nome[nome.length - 1]) : undefined,
    ct: a.city ? hashear(cidadeMeta(a.city)) : undefined,
    st: a.state ? hashear(String(a.state).replace(/[^a-z]/gi, '').slice(0, 2)) : undefined,
    // CEP brasileiro inteiro (8 dígitos); os 5 dígitos são regra só pros EUA
    zp: a.zipcode ? hashear(String(a.zipcode).replace(/\D/g, '')) : undefined,
    country: hashear(a.country ? String(a.country).slice(0, 2) : 'br'),
    external_id: order.sck ? [hashear(order.sck)] : undefined,
    fbp: order.fbp || undefined,
    fbc: order.fbc || undefined,
    // IP e navegador da última visita à página (o webhook chega do servidor da Cakto, sem eles)
    client_ip_address: order._ip || undefined,
    client_user_agent: order._ua || undefined,
  })
}

export function limpar(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

export const segundos = (iso) => {
  const t = iso ? Date.parse(iso) : NaN
  const s = Number.isFinite(t) ? Math.floor(t / 1000) : Math.floor(Date.now() / 1000)
  // A Meta aceita até 7 dias pra trás e nada no futuro
  return Math.min(Math.max(s, Math.floor(Date.now() / 1000) - 6 * 86400), Math.floor(Date.now() / 1000))
}

// Manda uma lista de eventos já montados. Devolve o que aconteceu, nunca lança.
export async function enviarEventosMeta(data, { supabase } = {}) {
  const token = process.env.META_CAPI_TOKEN
  if (!token) return { skipped: 'sem_token' }
  let pixel = process.env.META_PIXEL_ID
  if (!pixel && supabase) {
    const { data: cfg } = await supabase.from('acervo_config').select('valor').eq('chave', 'pixel_id').maybeSingle()
    pixel = cfg?.valor
  }
  if (!pixel) return { skipped: 'sem_pixel' }
  if (!data.length) return { skipped: 'nenhum_evento' }

  const body = { data }
  if (process.env.META_TEST_CODE) body.test_event_code = process.env.META_TEST_CODE
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!r.ok) {
      console.error('meta capi', r.status, await r.text().catch(() => ''))
      return { error: r.status }
    }
    return { sent: data.length }
  } catch (err) {
    console.error('meta capi error', err)
    return { error: 'rede' }
  }
}
