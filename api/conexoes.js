// Painel admin > Configurações > Conexões.
//
// Diz se cada serviço ligado ao Hub está configurado e respondendo.
// Só leitura: nenhuma chamada daqui grava, envia e-mail ou muda configuração,
// e nenhum valor de chave sai desta função, só "existe" ou "não existe".
//
// POST /api/conexoes   (token da sessão no header; só admin)
//   → { conexoes: [{ id, nome, status, resumo, detalhes }], checadoEm }
//   status: ok | atencao | erro | nao_configurado
import { createClient } from '@supabase/supabase-js'
import { credenciais as credenciaisMetaAds, explicarErroMeta } from './meta-ads.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

async function requireAdmin(req) {
  const auth = req.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return null
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) return null
  const { data: profile } = await supabase.from('users').select('id, is_admin').eq('id', data.user.id).maybeSingle()
  return profile?.is_admin ? profile : null
}

const tem = (nome) => Boolean(process.env[nome])
const TEMPO_LIMITE = 7000

// fetch com limite de tempo, pra uma conexão lenta não travar a tela
async function pedir(url, opts = {}) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE)
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

const fmtQuando = (iso) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso))

// ── Cada checagem devolve { status, resumo, detalhes } ──

async function banco() {
  if (!tem('VITE_SUPABASE_URL') || !tem('SUPABASE_SERVICE_ROLE_KEY')) {
    return { status: 'nao_configurado', resumo: 'Faltam as variáveis do Supabase na Vercel.', detalhes: [] }
  }
  const { count, error } = await supabase.from('users').select('id', { count: 'exact', head: true })
  if (error) return { status: 'erro', resumo: `O banco respondeu com erro: ${error.message}`, detalhes: [] }
  return { status: 'ok', resumo: 'Banco respondendo.', detalhes: [`${count ?? 0} contas na tabela de usuários`, 'Ping diário (keepalive) configurado na Vercel pra não pausar por inatividade'] }
}

async function caktoWebhook() {
  const detalhes = []
  if (!tem('CAKTO_WEBHOOK_SECRET')) {
    return { status: 'nao_configurado', resumo: 'Sem o secret do webhook (CAKTO_WEBHOOK_SECRET). Compras não liberam acesso.', detalhes }
  }
  detalhes.push('Secret do webhook configurado')
  detalhes.push(tem('CAKTO_KIT_PRODUCT_ID') ? 'Kit reconhecido pelo id do produto' : 'Kit reconhecido pelo nome do produto (CAKTO_KIT_PRODUCT_ID não definido)')
  const { data, error } = await supabase.from('cakto_events').select('id, created_at').order('created_at', { ascending: false }).limit(1)
  if (error) return { status: 'atencao', resumo: 'Secret ok, mas não consegui ler os eventos recebidos.', detalhes }
  const ultimo = data?.[0]
  if (!ultimo) return { status: 'atencao', resumo: 'Secret ok, mas nenhum evento da Cakto chegou ainda.', detalhes }
  const [evento] = ultimo.id.split(':')
  const dias = (Date.now() - new Date(ultimo.created_at).getTime()) / 864e5
  detalhes.push(`Último evento: ${evento} em ${fmtQuando(ultimo.created_at)}`)
  if (dias > 30) return { status: 'atencao', resumo: 'Nenhum evento da Cakto há mais de 30 dias. Vale conferir se o webhook continua cadastrado lá.', detalhes }
  return { status: 'ok', resumo: 'Webhook recebendo eventos.', detalhes }
}

async function caktoApi() {
  if (!tem('CAKTO_CLIENT_ID') || !tem('CAKTO_CLIENT_SECRET')) {
    return { status: 'nao_configurado', resumo: 'Sem chave de API da Cakto. O login por e-mail não consulta a Cakto; só quem já está no banco entra.', detalhes: [] }
  }
  try {
    // Só pede um token de leitura, igual ao login faz. Não consulta nem altera nada.
    const r = await pedir('https://api.cakto.com.br/public_api/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.CAKTO_CLIENT_ID, client_secret: process.env.CAKTO_CLIENT_SECRET }),
    })
    if (!r.ok) return { status: 'erro', resumo: `A Cakto recusou a chave de API (resposta ${r.status}).`, detalhes: [] }
    return { status: 'ok', resumo: 'Chave de API aceita pela Cakto.', detalhes: ['Usada no login por e-mail pra achar compras que o webhook não trouxe'] }
  } catch (e) {
    return { status: 'erro', resumo: e.name === 'AbortError' ? 'A Cakto não respondeu a tempo.' : `Não consegui falar com a Cakto: ${e.message}`, detalhes: [] }
  }
}

async function resend() {
  const detalhes = []
  const from = process.env.ACERVO_FROM || 'Acervo de Anúncios <suporte@metodoavva.com>'
  const replyTo = process.env.ACERVO_REPLY_TO || 'suporte@metodoavva.com'
  detalhes.push(`Remetente: ${from}${tem('ACERVO_FROM') ? '' : ' (padrão do código)'}`)
  detalhes.push(`Resposta vai pra: ${replyTo}${tem('ACERVO_REPLY_TO') ? '' : ' (padrão do código)'}`)
  detalhes.push(tem('NOTIFY_TO') ? 'Aviso de aplicação nova da Mentoria configurado' : 'Aviso de aplicação nova da Mentoria sem destinatário (NOTIFY_TO)')
  if (!tem('RESEND_API_KEY')) {
    return { status: 'nao_configurado', resumo: 'Sem a chave do Resend. Nenhum e-mail automático sai.', detalhes }
  }
  try {
    const r = await pedir('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } })
    if (!r.ok) {
      const corpo = await r.json().catch(() => ({}))
      // Chave "só de envio" (sending access): envia normalmente, mas não deixa listar domínios
      if (r.status === 401 && /restricted/i.test(`${corpo.name || ''} ${corpo.message || ''}`)) {
        detalhes.push('A chave do Resend é só de envio: os e-mails saem, mas não dá pra conferir daqui se o domínio está verificado')
        return { status: 'atencao', resumo: 'Chave só de envio. Pra ver o status do domínio aqui, crie no Resend uma chave com acesso total e troque RESEND_API_KEY na Vercel.', detalhes }
      }
      return { status: 'erro', resumo: `O Resend recusou a chave (resposta ${r.status}${corpo.message ? `: ${corpo.message}` : ''}).`, detalhes }
    }
    const { data = [] } = await r.json().catch(() => ({}))
    const verificados = data.filter(d => d.status === 'verified')
    for (const d of data) detalhes.push(`Domínio ${d.name}: ${d.status === 'verified' ? 'verificado' : d.status}`)
    if (!data.length) return { status: 'atencao', resumo: 'Chave aceita, mas nenhum domínio cadastrado no Resend.', detalhes }
    if (!verificados.length) return { status: 'atencao', resumo: 'Chave aceita, mas nenhum domínio verificado. Os e-mails podem cair em spam ou não sair.', detalhes }
    return { status: 'ok', resumo: 'Resend respondendo e domínio verificado.', detalhes }
  } catch (e) {
    return { status: 'erro', resumo: e.name === 'AbortError' ? 'O Resend não respondeu a tempo.' : `Não consegui falar com o Resend: ${e.message}`, detalhes }
  }
}

async function meta() {
  const detalhes = []
  let pixel = process.env.META_PIXEL_ID
  if (!pixel) {
    const { data } = await supabase.from('acervo_config').select('valor').eq('chave', 'pixel_id').maybeSingle()
    pixel = data?.valor || ''
  }
  if (!pixel) return { status: 'nao_configurado', resumo: 'Sem ID do Pixel. Preencha em Acervo › Configurações › Versões da página.', detalhes }
  detalhes.push(`Pixel ${pixel} carregado na página de vendas`)
  if (!tem('META_CAPI_TOKEN')) {
    return { status: 'atencao', resumo: 'Pixel no navegador ok. API de Conversões sem token (META_CAPI_TOKEN): eventos saem só pelo navegador.', detalhes }
  }
  if (tem('META_TEST_CODE')) detalhes.push('Código de teste da Meta ativo: os eventos estão indo pra aba de teste, não pra conta real')
  try {
    // Leitura simples: só confirma que o token enxerga esse Pixel
    const r = await pedir(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixel)}?fields=id,name&access_token=${encodeURIComponent(process.env.META_CAPI_TOKEN)}`)
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      return { status: 'erro', resumo: `A Meta recusou o token da API de Conversões${body?.error?.message ? `: ${body.error.message}` : ''}.`, detalhes }
    }
    const info = await r.json().catch(() => ({}))
    if (info.name) detalhes.push(`Nome do Pixel na Meta: ${info.name}`)
    return { status: tem('META_TEST_CODE') ? 'atencao' : 'ok', resumo: tem('META_TEST_CODE') ? 'Token aceito, mas em modo de teste.' : 'Pixel e API de Conversões funcionando.', detalhes }
  } catch (e) {
    return { status: 'erro', resumo: e.name === 'AbortError' ? 'A Meta não respondeu a tempo.' : `Não consegui falar com a Meta: ${e.message}`, detalhes }
  }
}

async function metaAds() {
  const { conta, token, tokenDe } = credenciaisMetaAds()
  const detalhes = []
  if (!token) return { status: 'nao_configurado', resumo: 'Sem token pra ler os anúncios (META_ADS_TOKEN). O dashboard de anúncios em Métricas fica vazio.', detalhes }
  if (!conta) return { status: 'nao_configurado', resumo: 'Falta o número da conta de anúncios (META_AD_ACCOUNT_ID). O dashboard de anúncios em Métricas fica vazio.', detalhes }
  detalhes.push(tokenDe === 'ads' ? 'Lendo com o token próprio de anúncios (META_ADS_TOKEN)' : 'Lendo com o token do Pixel (META_CAPI_TOKEN), que por acaso enxerga a conta')
  try {
    // Só leitura: confirma que o token enxerga a conta de anúncios
    const r = await pedir(`https://graph.facebook.com/v21.0/act_${encodeURIComponent(conta)}?fields=id,name,currency,account_status&access_token=${encodeURIComponent(token)}`)
    const body = await r.json().catch(() => ({}))
    if (!r.ok || body.error) {
      const dica = tokenDe === 'pixel' ? ' Gere um token de anúncios (ads_read) e salve como META_ADS_TOKEN.' : ''
      return { status: 'erro', resumo: explicarErroMeta(body) + dica, detalhes }
    }
    detalhes.push(`Conta ${body.name || conta} · moeda ${body.currency || '?'}`)
    if (body.account_status && body.account_status !== 1) detalhes.push('A conta não está ativa na Meta (status ' + body.account_status + ')')
    return { status: body.account_status === 1 || !body.account_status ? 'ok' : 'atencao', resumo: 'Meta Ads respondendo. O dashboard de anúncios em Métricas está ligado.', detalhes }
  } catch (e) {
    return { status: 'erro', resumo: e.name === 'AbortError' ? 'A Meta não respondeu a tempo.' : `Não consegui falar com a Meta: ${e.message}`, detalhes }
  }
}

async function clarity() {
  const { data } = await supabase.from('acervo_config').select('valor').eq('chave', 'clarity_id').maybeSingle()
  if (!data?.valor) return { status: 'nao_configurado', resumo: 'Sem ID do Clarity. Opcional: mapa de calor e gravações da página de vendas.', detalhes: [] }
  return { status: 'ok', resumo: 'Clarity configurado na página de vendas.', detalhes: [`Projeto ${data.valor}`] }
}

async function hotmart() {
  if (!tem('HOTMART_HOTTOK')) return { status: 'nao_configurado', resumo: 'Sem o hottok da Hotmart. Só importa se ainda entrar venda por lá.', detalhes: [] }
  return { status: 'ok', resumo: 'Webhook da Hotmart com token configurado.', detalhes: [] }
}

async function mentoria() {
  if (!tem('APLICACAO_WEBHOOK_SECRET')) return { status: 'atencao', resumo: 'Formulário da Mentoria sem secret (APLICACAO_WEBHOOK_SECRET): o aviso por e-mail de aplicação nova não está protegido.', detalhes: [] }
  return { status: 'ok', resumo: 'Formulário da Mentoria protegido.', detalhes: [] }
}

const CONEXOES = [
  { id: 'banco', nome: 'Supabase (banco e login)', check: banco },
  { id: 'cakto_webhook', nome: 'Cakto · webhook de compras', check: caktoWebhook },
  { id: 'cakto_api', nome: 'Cakto · chave de API', check: caktoApi },
  { id: 'resend', nome: 'Resend (e-mails)', check: resend },
  { id: 'meta', nome: 'Meta · Pixel e API de Conversões', check: meta },
  { id: 'meta_ads', nome: 'Meta Ads · leitura dos anúncios', check: metaAds },
  { id: 'clarity', nome: 'Microsoft Clarity', check: clarity },
  { id: 'mentoria', nome: 'Formulário da Mentoria', check: mentoria },
  { id: 'hotmart', nome: 'Hotmart · webhook', check: hotmart },
]

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' })
  const admin = await requireAdmin(req)
  if (!admin) return res.status(401).json({ error: 'Sem permissão.' })

  const conexoes = await Promise.all(CONEXOES.map(async c => {
    try {
      const r = await c.check()
      return { id: c.id, nome: c.nome, ...r }
    } catch (e) {
      return { id: c.id, nome: c.nome, status: 'erro', resumo: `Falha na checagem: ${e.message}`, detalhes: [] }
    }
  }))
  return res.status(200).json({ conexoes, checadoEm: new Date().toISOString() })
}
