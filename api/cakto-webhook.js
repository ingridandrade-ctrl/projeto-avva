// Webhook da Cakto: libera (e bloqueia) o acesso à área de membros.
//
// Fluxo:
//   compra aprovada  -> cria a conta no Supabase (login só por e-mail), marca o
//                       Kit de Execução se veio como order bump e manda o e-mail
//                       de boas-vindas pelo Resend
//   reembolso / chargeback -> bloqueia o acesso na hora
//   (venda aprovada, reembolso e chargeback também entram na linha do tempo do
//    admin, em acervo_mudancas, por último e sem nunca interromper o fluxo)
//   abandono de checkout, Pix gerado, cartão recusado -> e-mail de pré-compra
//                       (um por pessoa/pedido, e nunca pra quem já tem acesso)
//
// Cadastre em Cakto > Apps > Webhook (ou pela API) a URL
//   https://metodoavva.com/api/cakto-webhook
// com os eventos purchase_approved, refund, chargeback, checkout_abandonment,
// pix_gerado e purchase_refused. O "secret" gerado pela Cakto vai na variável
// CAKTO_WEBHOOK_SECRET da Vercel.
//
// Variáveis de ambiente:
//   CAKTO_WEBHOOK_SECRET   secret do webhook (obrigatório)
//   CAKTO_KIT_PRODUCT_ID   id do produto "Kit de Execução" na Cakto (opcional:
//                          sem ele, o kit é reconhecido pelo nome do produto)
//   RESEND_API_KEY         chave do Resend (sem ela, o e-mail de boas-vindas é pulado)
//   ACERVO_FROM            remetente, ex.: "Acervo de Anúncios <acervo@metodoavva.com>"
//   ACERVO_REPLY_TO        pra onde vai a resposta da aluna (padrão suporte@metodoavva.com)
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { formataVencimento } from '../lib/emails/acervo.js'
import { emailsDoGatilho } from '../lib/emails/carregar.js'
import { PRODUTO_ACERVO, URL_PAGINA, userDataDoPedido, enviarEventosMeta, segundos } from '../lib/metaCapi.js'
import { listarPedidos } from '../lib/caktoApi.js'
import { ehPrincipal, bumpsDaCompra, filtroDaCompra, purchaseDaCompra } from '../lib/compraMeta.js'

const TOLERANCE_SECONDS = 5 * 60

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// Na Vercel o corpo já chega lido em req.body (objeto ou string). Sem ele,
// lê o stream. O corpo cru só existe no segundo caso; é ele que valida a
// assinatura do header. Com o corpo já lido, vale o "secret" do próprio corpo.
async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return { rawBody: req.body, payload: JSON.parse(req.body.toString('utf8') || '{}') }
    if (typeof req.body === 'string') return { rawBody: Buffer.from(req.body), payload: JSON.parse(req.body || '{}') }
    return { rawBody: null, payload: req.body }
  }
  const rawBody = await new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
  return { rawBody, payload: JSON.parse(rawBody.toString('utf8') || '{}') }
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''))
  const bb = Buffer.from(String(b || ''))
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb)
}

// Valida a origem: assinatura no header (preferida) ou o campo "secret" do corpo.
function isFromCakto(req, rawBody, payload, secret) {
  const signature = req.headers['x-cakto-signature']
  const timestamp = req.headers['x-cakto-timestamp']
  if (signature && timestamp && rawBody) {
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return false
    const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex')
    // Em transição de versão o header pode trazer "v1=...,v2=..."
    return String(signature).split(',').some(s => safeEqual(s.trim(), `v1=${expected}`))
  }
  return safeEqual(payload?.secret, secret)
}

// Só a compra do Acervo libera a área de membros. Outros produtos (Planilha de
// Projeções como order bump ou vendida sozinha) ficam registrados em acervo_vendas
// e na Meta, mas não criam conta nem bloqueiam acesso.
const ACERVO_PRODUCT_ID = '1f37e424-2a13-4830-9e11-ae31aae17aac'
function isAcervoProduct(order) {
  const product = order?.product || {}
  const id = process.env.CAKTO_PRODUCT_ID || ACERVO_PRODUCT_ID
  if (product.id === id || product.short_id === id) return true
  return /acervo/i.test(product.name || '')
}

function isKitProduct(order) {
  const kitId = process.env.CAKTO_KIT_PRODUCT_ID
  const product = order?.product || {}
  if (kitId && (product.id === kitId || product.short_id === kitId)) return true
  return /kit de execu/i.test(product.name || '')
}

// Envia um e-mail pelo Resend. Sem RESEND_API_KEY, pula em silêncio.
// Remetente e resposta vêm do e-mail editado no Hub; sem eles, os de sempre.
async function sendEmail(to, { subject, html, text, from: fromHub, replyTo: replyHub }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { skipped: true }
  const from = fromHub || process.env.ACERVO_FROM || 'Acervo de Anúncios <suporte@metodoavva.com>'
  const replyTo = replyHub || process.env.ACERVO_REPLY_TO || 'suporte@metodoavva.com'
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject, html, text }),
  })
  if (!r.ok) console.error('resend error', r.status, await r.text().catch(() => ''))
  return { status: r.status }
}

// Manda todos os e-mails ligados pro gatilho (o editado no Hub ou o padrão do código)
async function sendGatilho(gatilho, to, dados) {
  const mails = await emailsDoGatilho(supabase, gatilho, dados)
  let r = { skipped: mails.length ? undefined : 'desligado' }
  for (const m of mails) r = await sendEmail(to, m)
  return r
}
const sendWelcomeEmail = ({ email, name, hasKit }) => sendGatilho('compra_aprovada', email, { nome: name, email, kit: hasKit })

// Quem já tem acesso liberado não precisa de e-mail de pré-compra
async function hasAccess(email) {
  const { data } = await supabase
    .from('users')
    .select('id, access_blocked')
    .eq('email', email)
    .maybeSingle()
  return Boolean(data && !data.access_blocked)
}

// Grava (ou atualiza) o pedido na tabela de vendas do rastreio, com tudo que a Cakto manda:
// UTMs, fbp, fbc, endereço, valores e datas. É o que liga a venda à visita no painel.
const num = (v) => (v == null || v === '' ? null : Number(v))
async function registrarVenda(event, order) {
  if (!order?.id) return
  const c = order.customer || {}
  const a = order.address || {}
  const linha = {
    pedido_id: String(order.id),
    ref_id: order.refId || null,
    evento: event,
    status: order.status || null,
    visitante: order.sck || null,
    variante: varianteDe(order) || null,
    valor: num(order.amount), valor_base: num(order.baseAmount), taxas: num(order.fees), desconto: num(order.discount),
    metodo: order.paymentMethod || null, parcelas: order.installments ?? null, cupom: order.couponCode || null,
    email: normalizeEmail(c.email) || null, nome: c.name || null, telefone: c.phone || null, documento: c.docNumber || null,
    cidade: a.city || null, estado: a.state || null, pais: a.country || null, cep: a.zipcode || null,
    utm_source: order.utm_source || null, utm_medium: order.utm_medium || null, utm_campaign: order.utm_campaign || null,
    utm_term: order.utm_term || null, utm_content: order.utm_content || null, sck: order.sck || null,
    fbp: order.fbp || null, fbc: order.fbc || null,
    produto: order.product?.name || null, oferta: order.offer?.name || null, afiliado: order.affiliate || null, tipo_oferta: order.offer_type || null,
    checkout_url: order.checkoutUrl || null,
    criado_em: order.createdAt || null, pago_em: order.paidAt || null, reembolsado_em: order.refundedAt || null, chargeback_em: order.chargedbackAt || null,
    dados: { reason: order.reason || null, refund_reason: order.refund_reason || null, refusal_category: order.refusal_category || null, parent_order: order.parent_order || null },
    updated_at: new Date().toISOString(),
  }
  const { error } = await supabase.from('acervo_vendas').upsert(linha, { onConflict: 'pedido_id' })
  if (error) console.error('acervo_vendas upsert', error)
}

// Abandono de checkout vira um evento do rastreio (não existe pedido)
async function registrarAbandono(data) {
  const { error } = await supabase.from('acervo_eventos').insert({
    tipo: 'checkout_abandono', visitante: data?.sck || null, variante: varianteDe(data) || null,
    utm_source: data?.utm_source || null, utm_medium: data?.utm_medium || null, utm_campaign: data?.utm_campaign || null,
    utm_term: data?.utm_term || null, utm_content: data?.utm_content || null, fbp: data?.fbp || null, fbc: data?.fbc || null,
    dados: { email: normalizeEmail(data?.customerEmail) || null, nome: data?.customerName || null, oferta: data?.offer?.name || null, checkout_url: data?.checkoutUrl || null, criado_em: data?.createdAt || null },
  })
  if (error) console.error('acervo_eventos abandono', error)
}

// O abandono chega sem sck, sem UTM e sem fbc/fbp: a Cakto só manda a URL do checkout. Mas a URL
// carrega tudo isso, porque a nossa página põe sck e fbclid no link. Lê de lá o que faltar.
// Vale pros pedidos também, caso algum campo venha vazio.
const CAMPOS_URL = ['sck', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']
function completarPelaUrlDoCheckout(order) {
  if (!order?.checkoutUrl) return order
  let params
  try { params = new URL(order.checkoutUrl).searchParams } catch { return order }
  const out = { ...order }
  for (const campo of CAMPOS_URL) if (!out[campo] && params.get(campo)) out[campo] = params.get(campo)
  const fbclid = params.get('fbclid')
  if (!out.fbc && fbclid) out.fbc = `fb.1.${Date.parse(order.createdAt) || Date.now()}.${fbclid}`
  return out
}

// Purchase pelo nosso servidor: liga com a chave purchase_servidor = 'sim' em acervo_config.
// O event_id é o id do pedido, o mesmo que o Pixel da Cakto usaria no Purchase do navegador: se um dia
// ele for ligado, a Meta junta os dois num evento só. Hoje o checkout não tem Pixel, e este é o único Purchase.
// Vai com o nome e o id do produto em content_name/content_ids, então a regra da conversão na Meta
// ("Compra Acervo", "Compra Planilha") não depende da oferta.
// fbp e fbc: a Cakto devolve o que o Pixel dela gravou no checkout. Sem Pixel lá, vêm vazios,
// então completa com o que a nossa página guardou da visitante (pelo sck = id da visitante).
// Versão da página: a registrada na visita; senão, o utm_content só se for o número de uma versão (1, 2…)
const varianteDe = (order) => order._variante || (/^\d{1,3}$/.test(String(order.utm_content || '')) ? order.utm_content : null) || undefined

async function versaoPelaOferta(order) {
  const ids = [order.offer?.short_id, order.offer?.id].filter(Boolean).map(String)
  if (!ids.length) return null
  const { data } = await supabase.from('acervo_versoes').select('id, checkout_url, status').order('id')
  const bate = (data || []).filter(v => ids.some(id => String(v.checkout_url || '').includes(id)))
  // Se mais de uma versão usa esse checkout, fica com a ativa; se ainda assim empatar, a primeira
  return (bate.find(v => v.status === 'ativa') || bate[0])?.id || null
}

async function completarFbDaVisitante(order) {
  if (!order?.id && !order?.sck) return order
  let lista = []
  if (order.sck) {
    const { data } = await supabase.from('acervo_eventos').select('fbp, fbc, ip, user_agent, cidade, estado, pais, variante').eq('visitante', order.sck)
      .order('created_at', { ascending: false }).limit(30)
    lista = data || []
  }
  const acha = (campo) => lista.find(e => e[campo])?.[campo] || null
  // Versão da página: a da visita registrada, porque várias versões podem usar o mesmo checkout (teste de copy
  // com o mesmo preço). Só sem visita (link direto pro checkout, ex.: ManyChat) a versão vem da oferta.
  const variante = acha('variante') || await versaoPelaOferta(order)
  return {
    ...order,
    fbp: order.fbp || acha('fbp'),
    fbc: order.fbc || acha('fbc'),
    _ip: acha('ip'),
    _ua: acha('user_agent'),
    // Versão da página que a pessoa viu. O utm_content do checkout pode ser o perfil (orgânico) ou o anúncio (Meta)
    _variante: variante,
    // Cidade, estado e país da visita (pelo IP) quando a Cakto não manda endereço (Pix não pede)
    _geo: { cidade: acha('cidade'), estado: acha('estado'), pais: acha('pais') },
  }
}

async function purchasePeloServidor() {
  const { data } = await supabase.from('acervo_config').select('valor').eq('chave', 'purchase_servidor').maybeSingle()
  return String(data?.valor || '').toLowerCase() === 'sim'
}

// Um Purchase por compradora: só o pedido principal manda, com o valor total da compra (bumps somados).
// O bump como pedido separado vira só BumpAdicionado (em rastrearCheckoutNaMeta), senão quem leva
// Acervo + Planilha conta como duas compras na campanha otimizada em compra.
async function enviarPurchase(event, order) {
  if (event !== 'purchase_approved' || !order?.id) return
  if (order.status && order.status !== 'paid') return
  if (!ehPrincipal(order)) return
  if (!(await purchasePeloServidor())) return
  if (await alreadyProcessed(`meta_purchase:${order.id}`)) return
  const bumps = await acharBumps(order)
  await enviarEventosMeta([purchaseDaCompra(order, bumps, { variante: varianteDe(order) })], { supabase })
}

// Bumps pagos da mesma compra: primeiro pela API da Cakto (os pedidos já existem e estão pagos quando o
// principal é aprovado); se não houver chave ou a API falhar, pelo que o webhook do bump já gravou em
// acervo_vendas (ele costuma chegar no mesmo segundo, então espera um pouco por ele).
async function acharBumps(order) {
  const daApi = await listarPedidos(filtroDaCompra(order))
  if (daApi) return bumpsDaCompra(order, daApi)
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data } = await supabase.from('acervo_vendas').select('pedido_id, valor, produto, tipo_oferta, status, criado_em, dados')
      .eq('status', 'paid').neq('tipo_oferta', 'main').eq('dados->>parent_order', order.refId || '')
    const bumps = (data || []).map(v => ({ id: v.pedido_id, offer_type: v.tipo_oferta, status: v.status, amount: v.valor, createdAt: v.criado_em, product: { name: v.produto } }))
    if (bumps.length || !order.refId) return bumpsDaCompra(order, bumps)
    await new Promise(r => setTimeout(r, 1000))
  }
  return []
}

// Etapas do checkout que só a Cakto enxerga viram eventos da Meta pelo servidor,
// com os dados que ela devolve (email, telefone, nome, fbp, fbc, sck):
//   PreencheuCheckout  a pessoa digitou nome e e-mail (qualquer sinal do pedido, inclusive abandono;
//                      a Cakto só avisa o abandono depois que a pessoa se identificou)
//   AddPaymentInfo     a pessoa preencheu o pagamento (Pix gerado, cartão recusado ou aprovado)
// Quem abriu o checkout e saiu sem digitar não gera webhook nenhum: aparece só no InitiateCheckout
// da página (o clique em comprar). Cada etapa sai uma vez por pedido.
async function rastrearCheckoutNaMeta(event, order) {
  if (!order) return
  // O order bump chega como pedido separado, com offer_type diferente de 'main'. Vira só o evento
  // BumpAdicionado quando pago, com o nome e o id do produto que a Cakto mandar, pra montar público
  // de quem levou e de quem não levou. Checkout e pagamento contam uma vez, no pedido principal.
  if ((order.offer_type && order.offer_type !== 'main') || (order.id && isKitProduct(order))) {
    if (event !== 'purchase_approved' || !order.id) return
    if (await alreadyProcessed(`meta_bump:${order.id}`)) return
    const produto = order.product || {}
    await enviarEventosMeta([{
      event_name: 'BumpAdicionado', event_id: `bump:${order.id}`, event_time: segundos(order.paidAt || order.createdAt), action_source: 'website',
      event_source_url: order.checkoutUrl || URL_PAGINA, user_data: userDataDoPedido(order),
      custom_data: { content_name: produto.name || 'Order bump', content_ids: [String(produto.short_id || produto.id || 'bump')], content_type: 'product', value: Number(order.amount) || undefined, currency: 'BRL', acervo_variante: varianteDe(order) },
    }], { supabase })
    return
  }
  const abandono = event === 'checkout_abandonment'
  const chave = order.id ? String(order.id) : `${normalizeEmail(order.customerEmail)}:${order.offer?.id || ''}:${order.createdAt || today()}`
  if (!chave || chave.startsWith(':')) return
  if (await alreadyProcessed(`meta_cc:${chave}`)) return

  const user_data = userDataDoPedido(order)
  const custom = { ...PRODUTO_ACERVO, acervo_variante: varianteDe(order), value: Number(order.amount) || undefined, currency: 'BRL' }
  const base = { event_time: segundos(order.createdAt), action_source: 'website', event_source_url: order.checkoutUrl || URL_PAGINA, user_data, custom_data: custom }
  const data = [{ ...base, event_name: 'PreencheuCheckout', event_id: `cc:${chave}` }]
  if (!abandono) data.push({ ...base, event_name: 'AddPaymentInfo', event_id: `api:${chave}` })
  await enviarEventosMeta(data, { supabase })

  // No nosso painel, a jornada da visitante ganha a etapa do checkout
  await supabase.from('acervo_eventos').insert({
    tipo: 'checkout_preenchido', visitante: order.sck || null, variante: varianteDe(order) || null,
    utm_source: order.utm_source || null, utm_medium: order.utm_medium || null, utm_campaign: order.utm_campaign || null,
    utm_term: order.utm_term || null, utm_content: order.utm_content || null, fbp: order.fbp || null, fbc: order.fbc || null,
    dados: { pedido: order.id || null, evento: event, abandono },
  })
}

const normalizeEmail = (v) => String(v || '').toLowerCase().trim()
const today = () => new Date().toISOString().slice(0, 10)

// checkout_abandonment vem num formato próprio: sem id, sem pedido, com os
// dados da pessoa achatados em customerName / customerEmail.
async function handleAbandonment(data) {
  const email = normalizeEmail(data?.customerEmail)
  if (!email) return { skipped: 'missing_email' }
  const key = `checkout_abandonment:${email}:${data?.offer?.id || ''}:${data?.createdAt || today()}`
  if (await alreadyProcessed(key)) return { email, duplicate: true }
  if (await hasAccess(email)) return { email, skipped: 'already_has_access' }
  const r = await sendGatilho('abandono', email, { nome: data.customerName, email, link_checkout: data.checkoutUrl })
  return { email, sent: true, ...r }
}

// pix_gerado e purchase_refused usam o formato de pedido. Só o produto
// principal interessa (o order bump do kit vem como pedido separado).
async function handlePreSale(event, order) {
  const email = normalizeEmail(order?.customer?.email)
  if (!email) return { skipped: 'missing_email' }
  if (order.offer_type && order.offer_type !== 'main') return { email, skipped: order.offer_type }
  if (isKitProduct(order)) return { email, skipped: 'kit' }
  if (!isAcervoProduct(order)) return { email, skipped: 'outro_produto' }

  // Pix: um e-mail por Pix gerado. Cartão recusado: no máximo um por dia,
  // mesmo que a pessoa tente várias vezes.
  const key = event === 'pix_gerado'
    ? `${event}:${order.id}`
    : `${event}:${email}:${today()}`
  if (await alreadyProcessed(key)) return { id: order.id, duplicate: true }
  if (await hasAccess(email)) return { id: order.id, skipped: 'already_has_access' }

  const name = order.customer?.name
  const checkoutUrl = order.checkoutUrl
  const r = event === 'pix_gerado'
    ? await sendGatilho('pix_gerado', email, { nome: name, email, link_checkout: checkoutUrl, pix_codigo: order.pix?.qrCode || '', expiresAt: order.pix?.expirationDate, pix_vence: formataVencimento(order.pix?.expirationDate) })
    : await sendGatilho('recusado', email, { nome: name, email, link_checkout: checkoutUrl })
  return { id: order.id, sent: true, ...r }
}

// Dedup: o mesmo evento pode chegar mais de uma vez (retentativas da Cakto)
async function alreadyProcessed(eventKey) {
  const { error } = await supabase.from('cakto_events').insert({ id: eventKey })
  if (!error) return false
  if (error.code === '23505') return true // chave duplicada
  console.error('cakto_events insert error:', error)
  return false // sem tabela/erro de banco: segue em frente, melhor liberar duas vezes do que nenhuma
}

async function grantAccess(order) {
  const customer = order.customer || {}
  const email = String(customer.email || '').toLowerCase().trim()
  if (!email) return { error: 'missing_email' }

  const name = customer.name || ''
  const isKit = isKitProduct(order)
  const orderId = order.id || order.refId || ''

  const { data: existing } = await supabase
    .from('users')
    .select('id, name, has_order_bump, access_blocked, cakto_order_id')
    .eq('email', email)
    .maybeSingle()

  if (existing) {
    const patch = { access_blocked: false }
    // Conta criada antes do webhook (ex.: entrou pelo login enquanto o Pix confirmava)
    // pode ter ficado sem nome: completa com o nome da compra
    if (!String(existing.name || '').trim() && name) patch.name = name
    if (isKit) patch.has_order_bump = true
    if (!existing.cakto_order_id && !isKit) patch.cakto_order_id = orderId
    await supabase.from('users').update(patch).eq('id', existing.id)
    // Compra nova de quem já tinha conta (ex.: renovação) ganha o e-mail de novo;
    // o item do kit sozinho não.
    if (!isKit) await sendWelcomeEmail({ email, name, hasKit: existing.has_order_bump })
    return { ok: true, existing: true }
  }

  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
  })
  if (authError) {
    console.error('Auth error:', authError)
    return { error: 'auth_create_failed' }
  }

  const { error: profileError } = await supabase.from('users').insert({
    id: authUser.user.id,
    email,
    name,
    has_order_bump: isKit,
    cakto_order_id: orderId,
    access_blocked: false,
  })
  if (profileError) {
    console.error('Profile error:', profileError)
    return { error: 'profile_create_failed' }
  }

  // Compra só do kit (sem o acervo) não existe no fluxo; mesmo assim, avisa.
  await sendWelcomeEmail({ email, name, hasKit: isKit })
  return { ok: true, created: true }
}

async function revokeAccess(order) {
  const email = String(order?.customer?.email || '').toLowerCase().trim()
  if (!email) return { error: 'missing_email' }
  if (isKitProduct(order)) {
    await supabase.from('users').update({ has_order_bump: false }).eq('email', email)
    return { ok: true, kitRevoked: true }
  }
  const { error } = await supabase.from('users').update({ access_blocked: true }).eq('email', email)
  if (error) {
    console.error('Block error:', error)
    return { error: 'block_failed' }
  }
  return { ok: true, blocked: true }
}

// Linha do tempo do admin (Andamento > Alterações): venda aprovada, reembolso e chargeback
// entram sozinhos. Roda DEPOIS de liberar o acesso e mandar o e-mail, e um erro aqui nunca
// chega no fluxo principal: só vai pro log.
const reais = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : `R$ ${Number(v).toFixed(2).replace('.', ',')}`)
function linhaDoTempo(event, order, resultado) {
  if (!order?.id || resultado?.duplicate || resultado?.skipped) return null
  const kit = isKitProduct(order)
  if (!kit && !isAcervoProduct(order)) return null
  const produto = kit ? 'kit' : 'acervo'
  const nome = kit ? 'Kit de Execução' : 'Acervo de Anúncios'
  const valor = reais(order.amount)
  const base = {
    produto, origem: 'automatico', quem: 'Cakto', versao: varianteDe(order) || null, ref: String(order.id),
    dados: { pedido: order.id, oferta: order.offer?.name || null, metodo: order.paymentMethod || null, utm_campaign: order.utm_campaign || null, utm_content: order.utm_content || null },
  }
  if (event === 'purchase_approved') return { ...base, tipo: 'venda', o_que_mudou: `Venda aprovada: ${nome}${valor ? ` · ${valor}` : ''}`, por_que: order.offer?.name ? `Oferta ${order.offer.name}` : '', depois: valor }
  if (event === 'refund') return { ...base, tipo: 'reembolso', o_que_mudou: `Reembolso: ${nome}${valor ? ` · ${valor}` : ''}`, por_que: order.refund_reason || order.reason || '', antes: valor }
  if (event === 'chargeback') return { ...base, tipo: 'reembolso', o_que_mudou: `Chargeback: ${nome}${valor ? ` · ${valor}` : ''}`, por_que: order.reason || '', antes: valor }
  return null
}
async function registrarLinhaDoTempo(linhas) {
  if (!linhas.length) return
  try {
    const { error } = await supabase.from('acervo_mudancas').insert(linhas)
    if (error) console.error('linha do tempo (acervo_mudancas):', error.message)
  } catch (e) {
    console.error('linha do tempo (acervo_mudancas):', e?.message || e)
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const secret = process.env.CAKTO_WEBHOOK_SECRET
  if (!secret) return res.status(500).json({ error: 'missing_webhook_secret' })

  let rawBody
  let payload
  try {
    ;({ rawBody, payload } = await readBody(req))
  } catch {
    return res.status(400).json({ error: 'invalid_json' })
  }

  if (!isFromCakto(req, rawBody, payload, secret)) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  const event = payload.event
  // Webhook V2 manda "data" como lista (principal + order bump na mesma entrega)
  const orders = Array.isArray(payload.data) ? payload.data : [payload.data].filter(Boolean)

  const EVENTOS = ['purchase_approved', 'refund', 'chargeback', 'checkout_abandonment', 'pix_gerado', 'purchase_refused']
  if (!EVENTOS.includes(event)) {
    return res.status(200).json({ ok: true, skipped: event })
  }

  try {
    const results = []
    const linhas = []
    for (const order of orders) {
      if (event === 'checkout_abandonment') {
        // Completa sck, UTMs e fbc pela URL do checkout, e depois fbp, IP e navegador pela visita,
        // senão o abandono e o PreencheuCheckout saem sem identificação nenhuma
        const abandono = await completarFbDaVisitante(completarPelaUrlDoCheckout(order))
        await registrarAbandono(abandono)
        await rastrearCheckoutNaMeta(event, abandono)
        results.push(await handleAbandonment(order))
        continue
      }
      if (!order?.id) continue
      const pedido = await completarFbDaVisitante(completarPelaUrlDoCheckout(order))
      await registrarVenda(event, pedido)
      if (['purchase_approved', 'pix_gerado', 'purchase_refused'].includes(event)) {
        await rastrearCheckoutNaMeta(event, pedido)
        if (event === 'purchase_approved') await enviarPurchase(event, pedido)
      }
      if (event === 'pix_gerado' || event === 'purchase_refused') {
        results.push(await handlePreSale(event, order))
        continue
      }
      if (await alreadyProcessed(`${event}:${order.id}`)) {
        results.push({ id: order.id, duplicate: true })
        continue
      }
      if (!isAcervoProduct(order) && !isKitProduct(order)) {
        results.push({ id: order.id, skipped: 'outro_produto', produto: order.product?.name || null })
        continue
      }
      if (event === 'purchase_approved') {
        if (order.status && order.status !== 'paid') {
          results.push({ id: order.id, skipped: order.status })
          continue
        }
        results.push({ id: order.id, ...(await grantAccess(order)) })
      } else {
        results.push({ id: order.id, ...(await revokeAccess(order)) })
      }
      const linha = linhaDoTempo(event, order, results[results.length - 1])
      if (linha) linhas.push(linha)
    }
    // Só depois de tudo o que importa (acesso e e-mail) é que a linha do tempo é escrita
    await registrarLinhaDoTempo(linhas)
    return res.status(200).json({ ok: true, event, results })
  } catch (err) {
    console.error('Webhook error:', err)
    // 200 mesmo assim: a Cakto não reenvia em erro 5xx, e o evento fica no histórico pra reenvio manual
    return res.status(200).json({ ok: false, error: 'internal_error' })
  }
}
