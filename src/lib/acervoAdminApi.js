// Chama /api/acervo-admin (versões, configurações, métricas) com o token da sessão.
export async function acervoAdmin(session, action, data = {}) {
  const token = session?.access_token
  if (!token) return { error: 'Sessão expirada. Entre de novo.' }
  try {
    const r = await fetch('/api/acervo-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...data }),
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return { error: body.error || `Erro ${r.status}` }
    return body
  } catch {
    return { error: 'Sem conexão com o servidor.' }
  }
}

export const SITE = 'https://metodoavva.com'

// Modelo oficial de UTM da Cakto pro Meta: cola em Destino > Parâmetros de URL do anúncio
export const UTM_META = 'utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}'
