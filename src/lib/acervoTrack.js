// Rastreio da página de vendas do Acervo.
//
// Cada evento vai pro nosso coletor (/api/acervo-track) e, se o Pixel da Meta
// estiver carregado, também pro Pixel com o mesmo id, pra Meta não contar em
// dobro quando o servidor repassa pela API de Conversões.

const CHAVE_VISITANTE = 'acervo_vid'
const CHAVE_SESSAO = 'acervo_sid'
const UTM_CHAVES = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']

function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

function lembrar(storage, chave) {
  try {
    const s = window[storage]
    let v = s.getItem(chave)
    if (!v) { v = uuid(); s.setItem(chave, v) }
    return v
  } catch { return uuid() }
}

export function visitanteId() { return lembrar('localStorage', CHAVE_VISITANTE) }
export function sessaoId() { return lembrar('sessionStorage', CHAVE_SESSAO) }

function cookie(nome) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + nome + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : null
}

// As UTMs da primeira visita ficam guardadas na sessão, pra chegarem no checkout mesmo
// que a pessoa navegue entre as versões antes de comprar
export function utmsAtuais() {
  const params = new URLSearchParams(window.location.search)
  const daUrl = {}
  for (const k of UTM_CHAVES) if (params.get(k)) daUrl[k] = params.get(k)
  if (params.get('fbclid')) daUrl.fbclid = params.get('fbclid')
  try {
    if (Object.keys(daUrl).length) sessionStorage.setItem('acervo_utm', JSON.stringify(daUrl))
    else return JSON.parse(sessionStorage.getItem('acervo_utm') || '{}')
  } catch { /* sem storage: usa só a URL */ }
  return daUrl
}

// fbc segue o formato que a Meta espera quando o cookie ainda não existe
export function fbIds() {
  // Se o Pixel ainda não gravou o _fbp (primeiro evento da visita), a página cria no formato
  // da Meta (fb.1.milissegundos.número) e o Pixel passa a usar o mesmo cookie
  let fbp = cookie('_fbp')
  if (!fbp) {
    fbp = `fb.1.${Date.now()}.${Math.floor(Math.random() * 1e10)}`
    try {
      const dominio = window.location.hostname.split('.').slice(-2).join('.')
      document.cookie = `_fbp=${fbp}; max-age=${90 * 86400}; path=/; domain=.${dominio}; SameSite=Lax; Secure`
    } catch { /* sem cookie: segue só com o valor em memória */ }
  }
  let fbc = cookie('_fbc')
  const { fbclid } = utmsAtuais()
  if (!fbc && fbclid) fbc = `fb.1.${Date.now()}.${fbclid}`
  return { fbp, fbc, fbclid: fbclid || null }
}

let fila = []
let timer = null
// Quem quer saber a resposta do coletor (ex.: a visita, pra decidir se carrega o Pixel)
const esperando = new Map()

function enviar() {
  if (!fila.length) return
  const lote = fila
  fila = []
  const corpo = JSON.stringify({ eventos: lote })
  const callbacks = lote.map(e => esperando.get(e.id)).filter(Boolean)
  lote.forEach(e => esperando.delete(e.id))
  try {
    // Sem ninguém esperando resposta, o beacon é mais seguro (sobrevive ao fechar da aba)
    if (!callbacks.length && navigator.sendBeacon) {
      const ok = navigator.sendBeacon('/api/acervo-track', new Blob([corpo], { type: 'application/json' }))
      if (ok) return
    }
    fetch('/api/acervo-track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo, keepalive: true })
      .then(r => r.json()).catch(() => null)
      .then(resposta => callbacks.forEach(cb => { try { cb(resposta) } catch { /* ignora */ } }))
  } catch { callbacks.forEach(cb => { try { cb(null) } catch { /* ignora */ } }) }
}

// Nome de cada evento na Meta. Eventos padrão vão com fbq('track'); os nossos, com fbq('trackCustom').
// Só duas seções vão pra Meta (as outras ficam no nosso painel). O mesmo mapa vive em lib/metaCapi.js.
const SECOES_META = { 'o-que-encontra': 'ViewContent', preco: 'SecaoPreco' }
const PADRAO_META = new Set(['PageView', 'ViewContent', 'InitiateCheckout'])
const PRODUTO = { content_name: 'Acervo de Anúncios', content_ids: ['acervo-anuncios'], content_type: 'product' }
function nomeMeta(tipo, dados) {
  if (tipo === 'page_view') return 'PageView'
  if (tipo === 'secao_vista') return SECOES_META[dados.secao] || null
  if (tipo === 'espiadinha_aberta') return 'EspiadinhaAberta'
  if (tipo === 'checkout_click') return 'InitiateCheckout'
  return null
}

// Devolve o id do evento. `aoResponder(resposta)` recebe o que o coletor respondeu (null se falhou).
export function rastrear(tipo, dados = {}, { variante = '', agora = false, aoResponder = null, id: idPronto = null, semPixel = false } = {}) {
  if (typeof window === 'undefined') return null
  const id = idPronto || uuid()
  if (aoResponder) esperando.set(id, aoResponder)
  const utm = utmsAtuais()
  const { fbp, fbc, fbclid } = fbIds()
  fila.push({
    tipo, id,
    visitante: visitanteId(), sessao: sessaoId(), variante,
    rota: window.location.pathname, url: window.location.href, referrer: document.referrer || null,
    utm: { utm_source: utm.utm_source, utm_medium: utm.utm_medium, utm_campaign: utm.utm_campaign, utm_term: utm.utm_term, utm_content: utm.utm_content },
    fbclid, fbp, fbc, dados,
  })
  // O mesmo id vai pro Pixel, pra API de Conversões deduplicar
  const nome = nomeMeta(tipo, dados)
  if (nome && !semPixel && typeof window.fbq === 'function') {
    const custom = { ...PRODUTO, acervo_variante: variante, ...dados }
    if (nome === 'InitiateCheckout' && dados.valor) { custom.value = Number(dados.valor); custom.currency = 'BRL' }
    try { window.fbq(PADRAO_META.has(nome) ? 'track' : 'trackCustom', nome, custom, { eventID: id }) } catch { /* ignora */ }
  }
  clearTimeout(timer)
  if (agora) enviar()
  else timer = setTimeout(enviar, 800)
  return id
}

// Manda pro Pixel do navegador um evento que já foi pro servidor com esse id (a Meta junta os dois)
export function pixelEvento(tipo, id, dados = {}, variante = '') {
  const nome = nomeMeta(tipo, dados)
  if (!nome || !id || typeof window === 'undefined' || typeof window.fbq !== 'function') return
  const custom = { ...PRODUTO, acervo_variante: variante, ...dados }
  try { window.fbq(PADRAO_META.has(nome) ? 'track' : 'trackCustom', nome, custom, { eventID: id }) } catch { /* ignora */ }
}

// Garante que o que ficou na fila sai quando a pessoa fecha ou troca de aba
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', enviar)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviar() })
}

// Carrega o Pixel da Meta uma vez, com o id vindo do admin
export function carregarPixel(pixelId) {
  if (!pixelId || typeof window === 'undefined' || window.fbq) return

  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s)
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js')

  window.fbq('init', pixelId)
}

// Monta o link do checkout com tudo que a Cakto devolve no webhook:
// UTMs, a variante (utm_content, se o link não trouxe uma), o fbclid (pro Pixel do checkout
// gravar o fbc) e o id do visitante no sck, que é o campo de rastreio da Cakto
export function linkCheckout(base, variante) {
  let url
  try { url = new URL(base) } catch { return base }
  const utm = utmsAtuais()
  for (const k of UTM_CHAVES) if (utm[k]) url.searchParams.set(k, utm[k])
  if (variante && !url.searchParams.has('utm_content')) url.searchParams.set('utm_content', variante)
  if (utm.fbclid) url.searchParams.set('fbclid', utm.fbclid)
  url.searchParams.set('sck', visitanteId())
  return url.toString()
}

// Carrega o Microsoft Clarity (mapa de calor e gravações) uma vez, com o id vindo do admin
export function carregarClarity(id) {
  if (!id || typeof window === 'undefined' || window.clarity) return
  window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments) }
  const t = document.createElement('script'); t.async = true; t.src = `https://www.clarity.ms/tag/${encodeURIComponent(id)}`
  document.head.appendChild(t)
  try { window.clarity('identify', visitanteId()) } catch { /* ignora */ }
}
