// Recebe o Database Webhook do Supabase (INSERT em aplicacoes) e avisa por e-mail via Resend.
// O texto do aviso está em lib/emails/mentoria.js (padrão) ou editado no Hub.
import { createClient } from '@supabase/supabase-js'
import { emailsDoGatilho } from '../lib/emails/carregar.js'
import { dadosAplicacao } from '../lib/emails/mentoria.js'
import { enviarResend } from '../lib/emails/enviar.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const secret = process.env.APLICACAO_WEBHOOK_SECRET
  if (!secret || req.headers['x-webhook-secret'] !== secret) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return res.status(500).json({ error: 'missing_resend_key' })

  const payload = req.body || {}
  if (payload.type !== 'INSERT' || payload.table !== 'aplicacoes' || !payload.record) {
    return res.status(200).json({ ignored: true })
  }

  const a = payload.record
  const destPadrao = (process.env.NOTIFY_TO || 'ingridandrade@arthea.com.br,floraschueler@gmail.com')
  const fromPadrao = process.env.NOTIFY_FROM || 'Mentoria Avva <onboarding@resend.dev>'

  // O aviso editado no Hub (Mentoria › Configurações › E-mails) ou, no padrão, o texto de sempre
  const mails = await emailsDoGatilho(supabase, 'aplicacao_nova', { ...dadosAplicacao(a), registro: a })
  if (!mails.length) return res.status(200).json({ ok: true, desligado: true })

  const envios = []
  for (const m of mails) {
    const to = String(m.destinatarios || destPadrao).split(',').map(s => s.trim()).filter(Boolean)
    for (const dest of to) envios.push({ dest, mail: { ...m, from: m.from || fromPadrao, replyTo: a.email || undefined } })
  }
  const enviar = ({ dest, mail }) => enviarResend(dest, mail).then(r => ({ dest, status: r.status || (r.skipped ? 500 : 200), body: r.error || '' }))

  // Um envio por destinatária: se o Resend recusar uma (ex.: domínio não verificado), a outra ainda recebe
  const resultados = await Promise.all(envios.map(enviar))
  const falhas = resultados.filter(r => r.status >= 300)
  falhas.forEach(f => console.error('resend error', f.dest, f.status, f.body))

  if (falhas.length === resultados.length) {
    return res.status(502).json({ error: 'email_failed', resultados })
  }
  return res.status(200).json({ ok: true, resultados })
}
