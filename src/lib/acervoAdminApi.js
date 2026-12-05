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

// Parâmetros de URL pro Gerenciador de Anúncios da Meta (cola em Destino > Parâmetros de URL).
// A Meta preenche sozinha: site_source_name vira fb, ig, msg ou an; os outros trazem nome|id.
export const UTM_META = 'utm_source={{site_source_name}}&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}'
