// Leitura na API pública da Cakto, com a Chave de API (escopos read + orders) nas variáveis
// CAKTO_CLIENT_ID e CAKTO_CLIENT_SECRET. Sem elas, tudo aqui devolve null e quem chama segue sem.
const CAKTO_API = 'https://api.cakto.com.br'
let token = { value: null, expiresAt: 0 }

export async function tokenDaCakto() {
  const clientId = process.env.CAKTO_CLIENT_ID
  const clientSecret = process.env.CAKTO_CLIENT_SECRET
  if (!clientId || !clientSecret) return null
  if (token.value && Date.now() < token.expiresAt - 60_000) return token.value
  const r = await fetch(`${CAKTO_API}/public_api/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret }),
  })
  if (!r.ok) {
    console.error('cakto token error', r.status, await r.text().catch(() => ''))
    return null
  }
  const t = await r.json()
  token = { value: t.access_token, expiresAt: Date.now() + (t.expires_in || 3600) * 1000 }
  return token.value
}

// Lista pedidos (GET /public_api/orders/) com os filtros da API. null se não tiver chave ou der erro.
export async function listarPedidos(query = {}) {
  try {
    const t = await tokenDaCakto()
    if (!t) return null
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]))
    const r = await fetch(`${CAKTO_API}/public_api/orders/?${qs}`, { headers: { Authorization: `Bearer ${t}` } })
    if (!r.ok) {
      console.error('cakto orders error', r.status, await r.text().catch(() => ''))
      return null
    }
    const j = await r.json()
    return Array.isArray(j?.results) ? j.results : []
  } catch (e) {
    console.error('cakto orders', e.message)
    return null
  }
}
