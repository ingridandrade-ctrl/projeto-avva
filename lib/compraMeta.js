// Monta o Purchase que vai pra Meta: um por compradora, no pedido principal, com o valor total.
//
// A Cakto manda o order bump como um pedido separado (offer_type 'orderbump', mesmo cliente, criado no
// mesmo instante e pago junto). Se cada pedido virasse um Purchase, quem leva Acervo + Planilha contaria
// como duas compras na campanha. Então o bump nunca manda Purchase (só o BumpAdicionado), e o pedido
// principal procura os bumps da mesma compra e soma tudo num evento só.
import { segundos, userDataDoPedido, URL_PAGINA } from './metaCapi.js'

const JANELA_MS = 10 * 60 * 1000 // pedidos da mesma compra nascem no mesmo segundo; a janela é folga

export const ehPrincipal = (order) => !order?.offer_type || order.offer_type === 'main'

// Entre os pedidos devolvidos pela API, quais são bumps (ou upsell) pagos da mesma compra
export function bumpsDaCompra(order, pedidos = []) {
  const t0 = Date.parse(order?.createdAt || '') || 0
  const cliente = order?.customer?.id
  return (pedidos || []).filter(p =>
    p && String(p.id) !== String(order.id) &&
    !ehPrincipal(p) &&
    p.status === 'paid' &&
    (!cliente || !p.customer?.id || String(p.customer.id) === String(cliente)) &&
    Math.abs((Date.parse(p.createdAt || '') || 0) - t0) <= JANELA_MS
  )
}

// Filtros pra pedir à API só os pedidos em volta deste
export function filtroDaCompra(order) {
  const t0 = Date.parse(order?.createdAt || '') || Date.now()
  return {
    customer: order?.customer?.id || undefined,
    createdAt__gte: new Date(t0 - JANELA_MS).toISOString(),
    createdAt__lt: new Date(t0 + JANELA_MS).toISOString(),
    limit: 20,
  }
}

const idDoItem = (p) => String(p?.product?.short_id || p?.product?.id || 'item')

// O evento Purchase do pedido principal, com os bumps somados
export function purchaseDaCompra(order, bumps = [], { variante } = {}) {
  const itens = [order, ...bumps]
  const valor = itens.reduce((t, p) => t + (Number(p.amount) || 0), 0)
  const produto = order.product || {}
  const oferta = order.offer || {}
  return {
    event_name: 'Purchase', event_id: String(order.id), event_time: segundos(order.paidAt || order.createdAt), action_source: 'website',
    event_source_url: order.checkoutUrl || URL_PAGINA, user_data: userDataDoPedido(order),
    custom_data: {
      content_name: produto.name || undefined,
      content_type: 'product',
      // ids do produto e da oferta principal, e o produto de cada bump: as conversões na Meta filtram por aqui
      content_ids: [produto.short_id || produto.id, oferta.short_id || oferta.id, ...bumps.map(idDoItem)].filter(Boolean).map(String),
      contents: itens.map(p => ({ id: idDoItem(p), quantity: 1, item_price: Number(p.amount) || 0 })),
      num_items: itens.length,
      value: valor || undefined, currency: 'BRL',
      order_id: String(order.id), tipo_oferta: 'main', com_bump: bumps.length > 0, acervo_variante: variante,
    },
  }
}
