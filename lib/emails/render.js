// Transforma um e-mail editado no Hub em { subject, html, text, from, replyTo }.
//
// Dois modos:
//   texto  parágrafos separados por linha em branco, **negrito**, [texto](link),
//          {{variável}}, e blocos em colchetes: [botão: Rótulo | link], [whatsapp],
//          [pix], [destaque: Título | texto], [faixa: pequeno | Título], listas "1. ".
//          A moldura (layout) vem do código: carta, cabeçalho, aviso interno ou nenhuma.
//   html   o código é o e-mail inteiro; só as {{variáveis}} e os [se x]...[/se x] são
//          trocados. A moldura, se escolhida, embrulha o código.
//
// Sem dependências: roda no navegador (prévia) e nas funções da Vercel.

import {
  SITE, LOGIN_URL, WHATS, WHATS_URL, COR, esc, primeiroNome,
  p, b, titulo, subtitulo, botao, botaoSuporte, passo, passos, destaque, codigo,
  layout, layoutCarta, link, botaoLeve, linhaPasso,
} from './acervo.js'
import { GATILHOS } from './modelos.js'

// ---- variáveis ---------------------------------------------------------------

// Monta o mapa de variáveis a partir dos dados do envio (nome, email, links...)
export function variaveis(gatilho, dados = {}) {
  const nome = primeiroNome(dados.nome || dados.name || '')
  const v = {
    nome,
    oi: nome ? `Oiee, ${nome}!` : 'Oiee!',
    email: dados.email || '',
    site: SITE,
    whatsapp: WHATS,
    link_whatsapp: WHATS_URL,
    link_login: LOGIN_URL,
    link_checkout: dados.link_checkout || dados.checkoutUrl || `${SITE}/acervo`,
    kit: dados.kit || dados.hasKit ? 'sim' : '',
    pix_codigo: dados.pix_codigo || dados.pixCode || '',
    pix_vence: dados.pix_vence || '',
  }
  for (const k of Object.keys(dados)) if (!(k in v)) v[k] = dados[k] ?? ''
  if (gatilho === 'aplicacao_nova') v.whatsapp = dados.whatsapp || ''
  return v
}

const BRUTAS = (gatilho) => new Set(GATILHOS[gatilho]?.brutas || [])

// [se x] ... [/se x]: fica se a variável tiver valor, some se não
function condicionais(src, vars, manter) {
  return src.replace(/\[se ([a-z_]+)\]([\s\S]*?)\[\/se \1\]/g, (tudo, nome, dentro) => {
    if (manter) return tudo
    return vars[nome] ? dentro : ''
  })
}

// Troca {{var}} pelo valor (escapado pro HTML, menos as variáveis "brutas", que já são HTML)
function trocar(src, vars, { html = true, gatilho, placeholders = false } = {}) {
  const brutas = BRUTAS(gatilho)
  return src.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (tudo, nome) => {
    if (placeholders) return `{{${nome}}}`
    if (!(nome in vars)) return ''
    const val = String(vars[nome] ?? '')
    if (!html || brutas.has(nome)) return val
    return esc(val)
  })
}

// ---- modo texto ----------------------------------------------------------------

// Escape pro conteúdo (não pra atributos): aspas ficam como estão, mais legível no HTML
const escTexto = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// **negrito** e [texto](link) dentro de um parágrafo (o texto já veio escapado)
const inline = (s) => s
  .replace(/\*\*(.+?)\*\*/g, (_, t) => b(t))
  .replace(/\[([^\]]+?)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\{\{[a-z_]+\}\})\)/g, (_, t, u) => link(u, t))
  .replace(/\n/g, '<br />')

const inlineTexto = (s) => s
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/\[([^\]]+?)\]\(([^\s)]+)\)/g, '$1 ($2)')

function blocoPix(vars) {
  const validade = vars.pix_vence ? `O código vale até ${b(esc(vars.pix_vence))}.` : 'O código tem validade curta.'
  if (!vars.pix_codigo) return p(`${validade} Se vencer, é só abrir o link abaixo e gerar outro.`)
  return `${subtitulo('Pix copia e cola')}${codigo(esc(vars.pix_codigo))}${p(`Copie o código acima e cole no app do seu banco, em ${b('Pix > Pagar > Pix Copia e Cola')}. ${validade} Se vencer, é só gerar outro pelo mesmo link.`)}`
}

function blocoPixTexto(vars) {
  const validade = vars.pix_vence ? `O código vale até ${vars.pix_vence}. Se vencer, é só gerar outro pelo mesmo link.` : 'O código tem validade curta. Se vencer, é só gerar outro pelo mesmo link.'
  if (!vars.pix_codigo) return validade
  return `Pix copia e cola:\n${vars.pix_codigo}\n\nCole no app do seu banco, em Pix > Pagar > Pix Copia e Cola.\n${validade}`
}

const faixaEquipe = (pequeno, grande) => `
      <div style="padding:28px 32px;background:${COR.teal}">
        <div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#D4B99A;font-weight:600;margin-bottom:8px">${pequeno}</div>
        <div style="font-size:24px;line-height:1.2;color:${COR.fundo};font-weight:600">${grande}</div>
      </div>`

export const layoutEquipe = (conteudo, faixa = '') => `
  <div style="margin:0;padding:32px 16px;background:${COR.fundo};font-family:Inter,-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid ${COR.borda};border-radius:20px;overflow:hidden">${faixa}
      <div style="padding:24px 32px">${conteudo}
      </div>
    </div>
  </div>`

// Um parágrafo (ou bloco) do modo texto → HTML
function blocoHtml(bloco, vars, lay, gatilho, placeholders = false, { depoisDeLista = false, ultimo = false } = {}) {
  const raw = bloco.trim()
  const T = (s) => inline(trocar(escTexto(s), vars, { gatilho, placeholders }))
  let m
  // [se x] ... [/se x] inteiro num bloco (só sobra assim no modo placeholders)
  if ((m = raw.match(/^\[se ([a-z_]+)\]\s*([\s\S]*?)\s*\[\/se \1\]$/))) return `[se ${m[1]}]\n${blocoHtml(m[2], vars, lay, gatilho, placeholders)}\n[/se ${m[1]}]`
  if ((m = raw.match(/^\[botão:\s*(.+?)\s*\|\s*(\S+?)\s*\]$/i))) {
    const [, rotulo, href] = m
    const url = trocar(href, vars, { gatilho, placeholders })
    return lay === 'carta' ? botaoLeve(url, esc(rotulo)) : botao(url, esc(rotulo), depoisDeLista ? { margem: '8px 0 24px' } : {})
  }
  if (/^\[whatsapp\]$/i.test(raw)) return botaoSuporte()
  if (/^\[pix\]$/i.test(raw)) return placeholders ? `${subtitulo('Pix copia e cola')}${codigo('{{pix_codigo}}')}${p(`Copie o código acima e cole no app do seu banco, em ${b('Pix > Pagar > Pix Copia e Cola')}. O código vale até ${b('{{pix_vence}}')}. Se vencer, é só gerar outro pelo mesmo link.`)}` : blocoPix(vars)
  if ((m = raw.match(/^\[destaque:\s*(.+?)\s*\|\s*([\s\S]+?)\s*\]$/i))) {
    return destaque(T(m[1]), `<div style="white-space:pre-wrap">${T(m[2])}</div>`)
  }
  if (/^\[faixa:/i.test(raw)) return '' // a faixa vira cabeçalho do layout, tratada à parte
  if (/^#\s/.test(raw)) return titulo(T(raw.replace(/^#\s+/, '')))
  if (/^##\s/.test(raw)) return subtitulo(T(raw.replace(/^##\s+/, '')))
  if (/^\d+\.\s/.test(raw)) {
    const itens = raw.split('\n').filter(Boolean).map(l => l.replace(/^\d+\.\s+/, ''))
    if (lay === 'carta') return `<table style="border-collapse:collapse;margin-top:10px">${itens.map((t, i) => linhaPasso(i + 1, T(t))).join('')}</table>`
    return passos(itens.map((t, i) => {
      const mm = t.match(/^\*\*(.+?)\*\*\s*([\s\S]*)$/)
      return passo(i + 1, T(mm ? mm[1] : ''), T(mm ? mm[2] : t))
    }))
  }
  // Variável bruta sozinha num parágrafo (ex.: {{tabela}}) entra sem <p>
  if ((m = raw.match(/^\{\{\s*([a-z_]+)\s*\}\}$/)) && BRUTAS(gatilho).has(m[1])) return placeholders ? `{{${m[1]}}}` : String(vars[m[1]] ?? '')
  // O último parágrafo no layout com cabeçalho é a assinatura, com mais respiro embaixo
  if (ultimo && lay === 'cabecalho') return p(T(raw)).replace('margin:14px 0 0', 'margin:24px 0 28px')
  return p(T(raw))
}

function blocoTexto(bloco, vars, gatilho) {
  const raw = bloco.trim()
  let m
  const t = (s) => inlineTexto(trocar(s, vars, { html: false, gatilho }))
  if ((m = raw.match(/^\[botão:\s*(.+?)\s*\|\s*(\S+?)\s*\]$/i))) return `${m[1]}: ${trocar(m[2], vars, { html: false, gatilho })}`
  if (/^\[whatsapp\]$/i.test(raw)) return `Chamar no WhatsApp ${WHATS}: ${WHATS_URL}`
  if (/^\[pix\]$/i.test(raw)) return blocoPixTexto(vars)
  if ((m = raw.match(/^\[destaque:\s*(.+?)\s*\|\s*([\s\S]+?)\s*\]$/i))) return `${t(m[1])}\n${t(m[2])}`
  if ((m = raw.match(/^\[faixa:\s*(.+?)\s*\|\s*(.+?)\s*\]$/i))) return `${t(m[2])} (${t(m[1])})`
  if (/^#{1,2}\s/.test(raw)) return t(raw.replace(/^#{1,2}\s+/, ''))
  if ((m = raw.match(/^\{\{\s*([a-z_]+)\s*\}\}$/)) && BRUTAS(gatilho).has(m[1])) return tabelaTexto(vars)
  return t(raw)
}

// A versão em texto da tabela da aplicação (a variável bruta é HTML)
const tabelaTexto = (vars) => ['nicho', 'tempo_atuacao', 'faturamento', 'objetivo', 'preco_produto', 'momento', 'whatsapp', 'email', 'instagram']
  .filter(k => vars[k]).map(k => `${k.replace(/_/g, ' ')}: ${vars[k]}`).join('\n')

function emBlocos(src) {
  return src.replace(/\r\n/g, '\n').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean)
}

function moldura(lay, conteudo, { faixa = '' } = {}) {
  if (lay === 'carta') return layoutCarta(conteudo)
  if (lay === 'cabecalho') return layout(conteudo)
  if (lay === 'equipe') return layoutEquipe(conteudo, faixa)
  return `<div style="margin:0;padding:24px 16px;font-family:Outfit,Inter,-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:${COR.texto}"><div style="max-width:560px;margin:0 auto">${conteudo}</div></div>`
}

// ---- entrada principal ---------------------------------------------------------

// placeholders: true devolve o HTML com as {{variáveis}} e os [se] no lugar, pra virar
// ponto de partida do modo HTML
export function renderizar(email, dados = {}, { placeholders = false } = {}) {
  const gatilho = email.gatilho
  const vars = variaveis(gatilho, dados)
  const lay = email.layout || 'nenhum'
  const corpoSrc = condicionais(String(email.corpo || ''), vars, placeholders)
  const opt = placeholders ? { placeholders: true, gatilho } : { gatilho }
  const assunto = trocar(String(email.assunto || ''), vars, { html: false, gatilho, placeholders })

  let html, text
  if (email.modo === 'html') {
    const dentro = trocar(corpoSrc, vars, opt)
    html = lay === 'nenhum' ? dentro : moldura(lay, dentro)
    text = dentro.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim()
  } else {
    const blocos = emBlocos(corpoSrc)
    let faixa = ''
    const f = blocos.find(bl => /^\[faixa:/i.test(bl))?.match(/^\[faixa:\s*(.+?)\s*\|\s*(.+?)\s*\]$/i)
    if (f) faixa = faixaEquipe(inline(trocar(esc(f[1]), vars, opt)), inline(trocar(esc(f[2]), vars, opt)))
    const conteudo = blocos.map((bl, i) => blocoHtml(bl, vars, lay, gatilho, placeholders, { depoisDeLista: /^\d+\.\s/.test(blocos[i - 1] || ''), ultimo: i === blocos.length - 1 })).filter(Boolean).join('\n        ')
    html = moldura(lay, conteudo, { faixa })
    text = blocos.map(bl => blocoTexto(bl, vars, gatilho)).filter(Boolean).join('\n\n')
  }

  const from = email.remetente_email ? (email.remetente_nome ? `${email.remetente_nome} <${email.remetente_email}>` : email.remetente_email) : undefined
  const replyTo = email.responder_para || undefined
  return { subject: assunto, html, text, from, replyTo }
}

// Converte um e-mail do modo texto pro modo HTML (variáveis e [se] continuam no lugar)
export function paraHtml(email) {
  return renderizar(email, {}, { placeholders: true }).html
}
