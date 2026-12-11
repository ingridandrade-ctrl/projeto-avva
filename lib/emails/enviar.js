// Envio pelo Resend, usado pelo teste do Hub e pelo aviso da Mentoria.
//
// As funções de envio do webhook da Cakto e de Alunas continuam as delas (juntar tudo
// numa só fica pra depois, em separado, como o documento do admin pede).

export async function enviarResend(to, { subject, html, text, from, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { skipped: true, error: 'RESEND_API_KEY não configurada na Vercel.' }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], reply_to: replyTo || undefined, subject, html, text }),
  })
  if (!r.ok) {
    const body = await r.text().catch(() => '')
    console.error('resend error', r.status, body)
    let motivo = ''
    try { motivo = JSON.parse(body)?.message || '' } catch { /* corpo não é JSON */ }
    return { error: `O Resend respondeu ${r.status}${motivo ? `: ${motivo}` : ''}`, status: r.status }
  }
  return { sent: true, status: r.status }
}
