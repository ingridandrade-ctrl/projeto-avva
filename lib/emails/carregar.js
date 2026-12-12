// Decide o que sai em cada gatilho: o e-mail editado no Hub ou o padrão do código.
//
// Regras (são as garantias da etapa 5 do documento do admin):
//   - E-mail no padrão (usa_padrao) → a função de sempre, byte a byte igual.
//   - Tabela inexistente, fora do ar ou demorando mais de 2 s → a função de sempre.
//   - E-mail desligado no Hub → não sai (escolha manual de quem desligou).
//   - E-mail editado → o texto do Hub. Se a renderização falhar, o padrão do código.
//   - E-mails extras criados no Hub pro mesmo gatilho saem junto.
//
// Só pro servidor (recebe o cliente do Supabase com a chave de serviço).

import { welcomeEmail, abandonEmail, pixEmail, refusedEmail } from './acervo.js'
import { aplicacaoEmail } from './mentoria.js'
import { comPadrao } from './modelos.js'
import { renderizar } from './render.js'

const PADRAO_DO_GATILHO = { compra_aprovada: 'boas_vindas', abandono: 'abandono', pix_gerado: 'pix', recusado: 'recusado', aplicacao_nova: 'aplicacao_nova' }

// Os cinco e-mails de hoje, a partir dos dados do envio
const FUNCAO_PADRAO = {
  boas_vindas: (d) => welcomeEmail({ email: d.email, name: d.nome, hasKit: Boolean(d.kit) }),
  abandono: (d) => abandonEmail({ name: d.nome, checkoutUrl: d.link_checkout }),
  pix: (d) => pixEmail({ name: d.nome, checkoutUrl: d.link_checkout, pixCode: d.pix_codigo, expiresAt: d.expiresAt }),
  recusado: (d) => refusedEmail({ name: d.nome, checkoutUrl: d.link_checkout }),
  aplicacao_nova: (d) => aplicacaoEmail(d.registro || {}),
}

export const padraoDoCodigo = (id, dados) => (FUNCAO_PADRAO[id] ? { id, padrao: true, ...FUNCAO_PADRAO[id](dados) } : null)

const TIMEOUT_MS = 2000
const CACHE_MS = 60 * 1000
let cache = { em: 0, linhas: null }

function comTimeout(promessa, ms) {
  let t
  const limite = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`demorou mais de ${ms} ms`)), ms) })
  return Promise.race([promessa, limite]).finally(() => clearTimeout(t))
}

async function listar(supabase) {
  if (cache.linhas && Date.now() - cache.em < CACHE_MS) return cache.linhas
  const { data, error } = await comTimeout(supabase.from('emails_automaticos').select('*'), TIMEOUT_MS)
  if (error) throw new Error(error.message)
  cache = { em: Date.now(), linhas: data || [] }
  return cache.linhas
}

export const limparCacheEmails = () => { cache = { em: 0, linhas: null } }

// Devolve a lista de e-mails a enviar pro gatilho: [{ id, subject, html, text, from, replyTo, destinatarios }]
export async function emailsDoGatilho(supabase, gatilho, dados = {}) {
  const idPadrao = PADRAO_DO_GATILHO[gatilho]
  const soPadrao = () => (idPadrao ? [padraoDoCodigo(idPadrao, dados)] : [])

  let linhas
  try {
    linhas = await listar(supabase)
  } catch (e) {
    console.error(`emails (${gatilho}): usando o padrão do código:`, e?.message || e)
    return soPadrao()
  }

  const doGatilho = linhas.filter(l => l.gatilho === gatilho)
  const saida = []
  // A linha padrão sumiu da tabela (não deveria): manda o padrão do código mesmo assim
  if (idPadrao && !doGatilho.some(l => l.id === idPadrao)) saida.push(...soPadrao())

  for (const l of doGatilho) {
    if (!l.ativo) continue
    if (l.usa_padrao && FUNCAO_PADRAO[l.id]) { saida.push(padraoDoCodigo(l.id, dados)); continue }
    try {
      const m = renderizar(comPadrao(l), dados)
      if (!m.subject || !m.html) throw new Error('assunto ou corpo vazio')
      saida.push({ id: l.id, destinatarios: l.destinatarios || '', ...m })
    } catch (e) {
      console.error(`emails (${gatilho}/${l.id}): falhou ao montar, usando o padrão do código:`, e?.message || e)
      if (FUNCAO_PADRAO[l.id]) saida.push(padraoDoCodigo(l.id, dados))
    }
  }
  return saida
}
