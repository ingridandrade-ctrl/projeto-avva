import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { acervoAdmin, SITE, UTM_META } from '../../lib/acervoAdminApi'
import './AdminVersoes.css'

const STATUS = [
  { value: 'ativa', label: 'Ativa' },
  { value: 'pausada', label: 'Pausada' },
  { value: 'arquivada', label: 'Arquivada' },
]

const fmtData = (d) => (d ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(d.length === 10 ? d + 'T12:00:00' : d)).replace('.', '') : '')

const VAZIA = { id: '', codigo: '', nome: '', rota: '', status: 'ativa', preco: 'R$ 87', preco_de: 'R$ 127', preco_nota: 'Preço de lançamento', reforco: '', checkout_url: '', o_que_muda: '', inicio: '', fim: '' }

// secao: 'versoes' (versões, pixel e log), 'utm' (gerador e links salvos) ou 'tudo'
export default function AdminVersoes({ secao = 'tudo' }) {
  const mostraVersoes = secao !== 'utm'
  const mostraUtm = secao !== 'versoes'
  const { session } = useAuth()
  const [versoes, setVersoes] = useState(null)
  const [erro, setErro] = useState(null)
  const [editando, setEditando] = useState(null) // objeto da versão em edição
  const [salvando, setSalvando] = useState(false)
  const [fb, setFb] = useState(null)
  const [config, setConfig] = useState({ pixel_id: '', clarity_id: '', capi: false })
  const [pixelFb, setPixelFb] = useState(null)
  const [mudancas, setMudancas] = useState([])
  const [novaMudanca, setNovaMudanca] = useState({ versao: '', o_que_mudou: '', por_que: '' })
  const [links, setLinks] = useState([])

  async function loadLinks() {
    const l = await acervoAdmin(session, 'links.list')
    if (!l.error) setLinks(l.links || [])
  }
  async function load() {
    const [v, c, m] = await Promise.all([
      acervoAdmin(session, 'versoes.list'),
      acervoAdmin(session, 'config.get'),
      acervoAdmin(session, 'mudancas.list'),
      loadLinks(),
    ])
    if (v.error) setErro(v.error)
    else setVersoes(v.versoes || [])
    if (!c.error) {
      const valor = (chave) => (c.config || []).find(x => x.chave === chave)?.valor || ''
      setConfig({ pixel_id: valor('pixel_id'), clarity_id: valor('clarity_id'), capi: Boolean(c.capi) })
    }
    if (!m.error) setMudancas(m.mudancas || [])
  }
  useEffect(() => { if (session) Promise.resolve().then(load) }, [session]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    setFb(null)
    const out = await acervoAdmin(session, 'versoes.save', { versao: editando })
    setSalvando(false)
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    setFb({ type: 'ok', msg: 'Versão salva. A página já usa os valores novos.' })
    setEditando(null)
    load()
  }

  async function salvarPixel(e) {
    e.preventDefault()
    setPixelFb(null)
    const out = await acervoAdmin(session, 'config.save', { chave: 'pixel_id', valor: config.pixel_id.trim() })
    const out2 = out.error ? out : await acervoAdmin(session, 'config.save', { chave: 'clarity_id', valor: config.clarity_id.trim() })
    const erro = out.error || out2.error
    setPixelFb(erro ? { type: 'error', msg: erro } : { type: 'ok', msg: 'Salvo. A página passa a carregar o Pixel e o Clarity na próxima visita.' })
  }

  async function addMudanca(e) {
    e.preventDefault()
    if (!novaMudanca.o_que_mudou.trim()) return
    const out = await acervoAdmin(session, 'mudancas.add', novaMudanca)
    if (!out.error) { setNovaMudanca({ versao: '', o_que_mudou: '', por_que: '' }); load() }
  }

  const campo = (k) => ({ value: editando?.[k] ?? '', onChange: (e) => setEditando(v => ({ ...v, [k]: e.target.value })) })

  return (
    <div className="adm-versoes">
      <div className="adm-page-header">
        <div>
          <span className="adm-eyebrow">Acervo de Anúncios</span>
          <h1>{mostraVersoes ? 'Versões da página' : 'Links com UTM'}</h1>
          <p>{mostraVersoes ? 'Cada versão da página de vendas, com preço, checkout e status. O que você muda aqui vale na hora, sem publicar.' : 'Monte o link de cada post, story ou anúncio e salve na lista. É assim que as métricas sabem de onde cada visita e cada venda veio.'}</p>
        </div>
        {mostraVersoes && (
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => { setFb(null); setEditando({ ...VAZIA, id: String((versoes?.length || 0) + 1), rota: `/acervo-de-anuncios-${(versoes?.length || 0) + 1}`, codigo: `T${String(versoes?.length || 0).padStart(2, '0')}` }) }}>
            Nova versão
          </button>
        </div>
        )}
      </div>

      {erro && <div className="adm-card adm-versoes__erro">{erro}</div>}
      {fb && <div className={`adm-versoes__fb adm-versoes__fb--${fb.type}`}>{fb.msg}</div>}

      {mostraVersoes && editando && (
        <form className="adm-card adm-versoes__form" onSubmit={salvar}>
          <div className="adm-card__header"><h2>{versoes?.some(v => v.id === editando.id) ? `Editar versão ${editando.id}` : 'Nova versão'}</h2></div>
          <div className="adm-card__body adm-versoes__grid">
            <label>Número da versão <small>vai no utm_content do checkout</small><input className="adm-input" {...campo('id')} required /></label>
            <label>Código do teste <small>T00, T01…</small><input className="adm-input" {...campo('codigo')} /></label>
            <label>Nome<input className="adm-input" {...campo('nome')} /></label>
            <label>Endereço <small>a rota precisa existir no site</small><input className="adm-input" {...campo('rota')} required /></label>
            <label>Status<select className="adm-input" {...campo('status')}>{STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
            <label>Preço<input className="adm-input" {...campo('preco')} /></label>
            <label>Preço cheio riscado <small>vazio esconde</small><input className="adm-input" {...campo('preco_de')} /></label>
            <label>Etiqueta do selo<input className="adm-input" {...campo('preco_nota')} /></label>
            <label className="adm-versoes__full">Frase de reforço <small>embaixo do preço</small><input className="adm-input" {...campo('reforco')} /></label>
            <label className="adm-versoes__full">Link do checkout<input className="adm-input" {...campo('checkout_url')} required /></label>
            <label className="adm-versoes__full">O que muda nessa versão <small>uma variável por vez</small><input className="adm-input" {...campo('o_que_muda')} /></label>
            <label>Início<input className="adm-input" type="date" {...campo('inicio')} /></label>
            <label>Fim<input className="adm-input" type="date" {...campo('fim')} /></label>
          </div>
          <div className="adm-versoes__acoes">
            <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEditando(null)}>Cancelar</button>
            <button type="submit" className="adm-btn adm-btn--primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar versão'}</button>
          </div>
        </form>
      )}

      {mostraVersoes && (versoes === null ? <div className="adm-empty">Carregando…</div> : (
        <div className="adm-versoes__lista">
          {versoes.map(v => (
            <article key={v.id} className={`adm-card adm-versoes__item is-${v.status}`}>
              <div className="adm-versoes__item-head">
                <div>
                  <span className="adm-versoes__codigo">{v.codigo || `V${v.id}`}</span>
                  <h2>{v.nome || `Versão ${v.id}`}</h2>
                  <a href={`${SITE}${v.rota}`} target="_blank" rel="noopener">{SITE}{v.rota}</a>
                </div>
                <span className={`adm-versoes__status adm-versoes__status--${v.status}`}>{STATUS.find(s => s.value === v.status)?.label || v.status}</span>
              </div>
              <dl className="adm-versoes__dados">
                <div><dt>Preço</dt><dd>{v.preco_de ? <s>{v.preco_de}</s> : null} <strong>{v.preco}</strong></dd></div>
                <div><dt>Checkout</dt><dd className="adm-versoes__mono">{v.checkout_url.replace('https://', '')}</dd></div>
                <div><dt>O que muda</dt><dd>{v.o_que_muda || '—'}</dd></div>
                <div><dt>Período</dt><dd>{fmtData(v.inicio) || '—'}{v.fim ? ` até ${fmtData(v.fim)}` : ''}</dd></div>
              </dl>
              <div className="adm-versoes__item-acoes">
                <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => { setFb(null); setEditando({ ...VAZIA, ...v, inicio: v.inicio || '', fim: v.fim || '' }) }}>Editar</button>
                {v.id !== '1' && v.status === 'ativa' && (
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={async () => { await acervoAdmin(session, 'versoes.save', { versao: { id: v.id, rota: v.rota, status: 'pausada' } }); load() }}>Pausar</button>
                )}
                {v.id !== '1' && v.status !== 'ativa' && (
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={async () => { await acervoAdmin(session, 'versoes.save', { versao: { id: v.id, rota: v.rota, status: 'ativa' } }); load() }}>Reativar</button>
                )}
              </div>
            </article>
          ))}
        </div>
      ))}

      {mostraUtm && <LinksUtm versoes={versoes || []} onSalvar={async (link) => { const out = await acervoAdmin(session, 'links.add', { link }); if (!out.error) loadLinks(); return out }} />}
      {mostraUtm && <LinksSalvos links={links} onApagar={async (id) => { await acervoAdmin(session, 'links.remove', { id }); loadLinks() }} />}

      {mostraVersoes && <>
      <section className="adm-card adm-versoes__bloco">
        <div className="adm-card__header"><h2>Pixel da Meta e Clarity</h2></div>
        <form className="adm-card__body adm-versoes__pixel" onSubmit={salvarPixel}>
          <label>ID do Pixel <small>só os números, do Gerenciador de Eventos</small>
            <input className="adm-input" value={config.pixel_id} onChange={e => setConfig(c => ({ ...c, pixel_id: e.target.value }))} placeholder="Ex.: 123456789012345" />
          </label>
          <label>ID do Microsoft Clarity <small>mapa de calor e gravações; fica em clarity.microsoft.com, Configurações do projeto</small>
            <input className="adm-input" value={config.clarity_id} onChange={e => setConfig(c => ({ ...c, clarity_id: e.target.value }))} placeholder="Ex.: abcd1234ef" />
          </label>
          <button type="submit" className="adm-btn adm-btn--primary">Salvar</button>
          <p className="adm-versoes__nota">
            {config.capi ? 'API de Conversões ligada no servidor: os eventos da página saem pelo navegador e pelo servidor, deduplicados.' : 'API de Conversões ainda sem token no servidor (variável META_CAPI_TOKEN na Vercel). Por enquanto os eventos saem só pelo navegador.'}
          </p>
          {pixelFb && <div className={`adm-versoes__fb adm-versoes__fb--${pixelFb.type}`}>{pixelFb.msg}</div>}
        </form>
      </section>

      <section className="adm-card adm-versoes__bloco">
        <div className="adm-card__header"><h2>Log de mudanças</h2></div>
        <div className="adm-card__body">
          <form className="adm-versoes__mudanca" onSubmit={addMudanca}>
            <select className="adm-input" value={novaMudanca.versao} onChange={e => setNovaMudanca(m => ({ ...m, versao: e.target.value }))}>
              <option value="">Página toda</option>
              {(versoes || []).map(v => <option key={v.id} value={v.id}>Versão {v.id}</option>)}
            </select>
            <input className="adm-input" placeholder="O que mudou" value={novaMudanca.o_que_mudou} onChange={e => setNovaMudanca(m => ({ ...m, o_que_mudou: e.target.value }))} />
            <input className="adm-input" placeholder="Por quê (opcional)" value={novaMudanca.por_que} onChange={e => setNovaMudanca(m => ({ ...m, por_que: e.target.value }))} />
            <button type="submit" className="adm-btn adm-btn--secondary">Registrar</button>
          </form>
          {mudancas.length === 0 ? <p className="adm-versoes__nota">Nenhuma mudança registrada ainda. Toda alteração de página, preço ou checkout merece uma linha: é o que explica uma subida ou queda depois.</p> : (
            <ul className="adm-versoes__log">
              {mudancas.map(m => (
                <li key={m.id}>
                  <time>{fmtData(m.created_at)}</time>
                  <span className="adm-versoes__log-versao">{m.versao ? `V${m.versao}` : 'Geral'}</span>
                  <span><strong>{m.o_que_mudou}</strong>{m.por_que ? ` · ${m.por_que}` : ''}</span>
                  <small>{m.quem}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      </>}
    </div>
  )
}

// Monta o link com UTM pra orgânico e mostra o modelo que a Meta preenche sozinha nos anúncios.
// Convenção combinada com a equipe. Os quatro parâmetros, sempre na mesma ordem:
//   utm_source   de onde vem: a rede, já marcando se é orgânico (ig-organico, fb-organico, whatsapp, emailmkt, whatsapp-api)
//   utm_medium   por onde o link saiu dentro da rede (stories, bio, direct, grupo, lista, email, disparo…)
//   utm_campaign produto e etapa (vendas-acervo, captura-acervo, vendas-mentoria, captura-mentoria)
//   utm_term     detalhe fino, opcional (qual story, qual grupo, qual e-mail, qual disparo)
// utm_content fica só pro anúncio da Meta, que preenche tudo sozinha.
const CAMPANHAS = ['vendas-acervo', 'captura-acervo', 'vendas-mentoria', 'captura-mentoria']
const PARAMS = {
  source: { nome: 'utm_source', titulo: 'De onde vem', cor: 'source' },
  medium: { nome: 'utm_medium', titulo: 'Por onde o link sai', cor: 'medium' },
  campaign: { nome: 'utm_campaign', titulo: 'Produto e etapa', cor: 'campaign' },
  content: { nome: 'utm_content', titulo: 'Quem postou', cor: 'content' },
  term: { nome: 'utm_term', titulo: 'Detalhe', cor: 'term' },
}
const GRUPOS = [
  { id: 'organico', rotulo: 'Canais orgânicos', sub: 'sem mídia paga', canais: [
    { id: 'ig', rotulo: 'Instagram', source: 'ig-organico', dica: 'Link no sticker do story, na bio, no direct ou dentro do fluxo do ManyChat.',
      mediums: ['stories', 'bio', 'direct', 'manychat', 'feed', 'reels'], contents: ['ingrid', 'flora'], terms: ['bastidores', 'depoimento', 'caixinha', 'palavra-acervo'] },
    { id: 'fb', rotulo: 'Facebook', source: 'fb-organico', dica: 'Link em grupo, no feed da página ou no Messenger.',
      mediums: ['grupo', 'feed', 'stories', 'messenger'], contents: ['ingrid', 'flora'], terms: ['grupo-alunas', 'post-fixado'] },
    { id: 'wpp', rotulo: 'WhatsApp', source: 'whatsapp', dica: 'Link mandado à mão em grupo, lista de transmissão, status ou conversa. Sem UTM, a visita do WhatsApp aparece como "direto".',
      mediums: ['grupo', 'lista', 'status', 'conversa'], terms: ['grupo-alunas', 'lista-interessadas'] },
    { id: 'email', rotulo: 'E-mail', source: 'emailmkt', dica: 'Link dentro de e-mail. No detalhe, diga qual e-mail da sequência.',
      mediums: ['email'], terms: ['email01', 'email02', 'email03', 'ultimo-dia'] },
    { id: 'outro', rotulo: 'Outro', source: '', dica: 'Qualquer outro lugar orgânico: YouTube, TikTok, Pinterest, parceria.',
      mediums: ['descricao', 'comentario', 'bio', 'link'], terms: [], exemplos: { source: 'youtube', term: 'video-5-erros' } },
  ] },
  { id: 'pago', rotulo: 'Canais pagos', sub: 'anúncio e disparo', canais: [
    { id: 'meta', rotulo: 'Meta Ads', fixo: true },
    { id: 'wppapi', rotulo: 'WhatsApp API', source: 'whatsapp-api', dica: 'Disparo pela API oficial do WhatsApp, pela ferramenta de automação. No detalhe, qual disparo foi.',
      mediums: ['disparo', 'boas-vindas', 'recuperacao', 'lembrete'], terms: ['disparo-0512', 'lista-quente', 'carrinho-abandonado'] },
    { id: 'outropago', rotulo: 'Outro pago', source: '', dica: 'Google, TikTok Ads, influenciadora paga. Escreva de onde vem.',
      mediums: ['cpc', 'video', 'display', 'influencer'], terms: [], exemplos: { source: 'google', term: 'palavra-chave' } },
  ] },
]
const CANAIS = GRUPOS.flatMap(g => g.canais)

// Deixa a etiqueta no formato que não dá erro: minúscula, sem acento, sem espaço (vira hífen), só letras, números, hífen e underline
const limpaUtm = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-_]/g, '')

// Etiqueta com o nome do parâmetro, na cor dele (a mesma do link embaixo)
const Param = ({ p }) => <span className={`utm__param utm__param--${PARAMS[p].cor}`}>{PARAMS[p].nome}</span>

// Uma linha de opções: botões grandes pra escolher e um campo livre ao lado.
function Opcoes({ itens, valor, onChange, livre = 'ou escreva' }) {
  const [editando, setEditando] = useState(false)
  const custom = valor && !itens.includes(valor)
  return (
    <div className="utm__opcoes">
      {itens.map(v => <button key={v} type="button" className={`utm__opcao ${valor === v ? 'is-on' : ''}`} onClick={() => { onChange(v); setEditando(false) }}>{v}</button>)}
      {(editando || custom) ? (
        <input className="utm__livre" autoFocus value={custom ? valor : ''} onChange={e => onChange(limpaUtm(e.target.value))} onBlur={() => { if (!custom) setEditando(false) }} placeholder="escreva aqui" />
      ) : (
        <button type="button" className="utm__opcao utm__opcao--livre" onClick={() => setEditando(true)}>{livre}…</button>
      )}
    </div>
  )
}

// Quebra o link em pedaços pra colorir cada parâmetro
function LinkColorido({ base, params }) {
  const pares = [...params.entries()]
  return (
    <code className="utm__link">
      <span className="utm__base">{base}</span>
      {pares.map(([k, v], i) => <span key={k}><span className="utm__sep">{i === 0 ? '?' : '&'}</span><span className="utm__chave">{k}=</span><span className={`utm__valor utm__valor--${k.replace('utm_', '')}`}>{v}</span></span>)}
    </code>
  )
}

// Meta Ads: não se monta nada, é copiar e colar no Gerenciador. A Meta troca cada chave sozinha.
const CHAVES_META = [
  ['source', '{{site_source_name}}', 'ig ou fb, de qual rede veio o clique'],
  ['campaign', '{{campaign.name}}|{{campaign.id}}', 'nome e número da campanha'],
  ['medium', '{{adset.name}}|{{adset.id}}', 'nome e número do conjunto'],
  ['content', '{{ad.name}}|{{ad.id}}', 'nome e número do anúncio'],
  ['term', '{{placement}}', 'posicionamento: Instagram_Stories, Instagram_Reels, Facebook_Feed…'],
]

function LinksUtm({ versoes, onSalvar }) {
  const [grupo, setGrupo] = useState('organico')
  const [canal, setCanal] = useState('ig')
  const [f, setF] = useState({ versao: '1', utm_source: '', utm_medium: 'stories', utm_campaign: 'vendas-acervo', utm_content: 'ingrid', utm_term: '' })
  const [copiado, setCopiado] = useState('')
  const [nome, setNome] = useState('')
  const [salvo, setSalvo] = useState('')
  const g = GRUPOS.find(x => x.id === grupo) || GRUPOS[0]
  const c = CANAIS.find(x => x.id === canal) || CANAIS[0]
  const livre = !c.fixo && !c.source
  const [destino, setDestino] = useState('pagina')
  const versaoAtual = versoes.find(v => v.id === f.versao)
  const rota = versaoAtual?.rota || '/acervo-de-anuncios'
  // Link direto pro checkout só quando a ferramenta não deixa passar pela página (ex.: ManyChat).
  // A Cakto devolve as UTMs na venda, mas a visita não é registrada e a Meta não vê a página.
  const base = destino === 'checkout' && versaoAtual?.checkout_url ? versaoAtual.checkout_url : `${SITE}${rota}`
  const valores = { ...f, utm_source: livre ? f.utm_source : c.source }
  const params = new URLSearchParams()
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) if (String(valores[k] || '').trim()) params.set(k, String(valores[k]).trim())
  const link = `${base}${params.toString() ? '?' + params.toString() : ''}`
  const linkMeta = `${base}?${UTM_META}`

  async function copiar(texto, qual) {
    try { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 1500) } catch { /* sem clipboard */ }
  }
  const set = (k) => (v) => setF(x => ({ ...x, [k]: v }))
  // Trocar o canal já deixa o medium na primeira opção dele e limpa o detalhe
  const trocarCanal = (id) => {
    const n = CANAIS.find(x => x.id === id)
    setCanal(id)
    if (n && !n.fixo) setF(x => ({ ...x, utm_source: '', utm_medium: n.mediums[0] || '', utm_content: n.contents?.[0] || '', utm_term: '' }))
  }
  const trocarGrupo = (id) => { setGrupo(id); trocarCanal(GRUPOS.find(x => x.id === id).canais[0].id) }
  const versao = (
    <label className="utm__versao">Página
      <select className="adm-input" value={f.versao} onChange={e => set('versao')(e.target.value)}>{versoes.map(v => <option key={v.id} value={v.id}>Versão {v.id}{v.nome ? ` · ${v.nome}` : ''}</option>)}</select>
    </label>
  )
  const seletorDestino = (
    <label className="utm__versao">Leva pra
      <select className="adm-input" value={destino} onChange={e => setDestino(e.target.value)}>
        <option value="pagina">Página de vendas</option>
        <option value="checkout">Checkout direto</option>
      </select>
    </label>
  )
  const botaoCopiar = (texto, qual) => <button type="button" className="adm-btn adm-btn--primary utm__copiar" onClick={() => copiar(texto, qual)}>{copiado === qual ? 'Copiado ✓' : 'Copiar'}</button>
  // Guarda o link na lista, com nome, canal e versão, pra equipe achar depois e ver o que ele trouxe
  async function salvar(e) {
    e.preventDefault()
    const n = nome.trim()
    if (!n) { setSalvo('Dê um nome pro link, tipo "Story bastidores 05/12".'); return }
    const dados = c.fixo
      ? { nome: n, grupo: g.id, canal: c.id, versao: f.versao, rota, link: linkMeta, utm_source: '{{site_source_name}}' }
      : { nome: n, grupo: g.id, canal: c.id, versao: f.versao, rota, link, ...Object.fromEntries(params.entries()) }
    const out = await onSalvar?.(dados)
    if (out?.error) { setSalvo(out.error); return }
    setNome(''); setSalvo('Salvo na lista.'); setTimeout(() => setSalvo(''), 2500)
  }
  const formSalvar = (
    <form className="utm__salvar" onSubmit={salvar}>
      <input className="adm-input" value={nome} onChange={e => setNome(e.target.value)} placeholder={c.fixo ? 'Nome, ex.: Meta Ads · campanha fria' : 'Nome do link, ex.: Story bastidores 05/12'} />
      <button type="submit" className="adm-btn adm-btn--secondary">Salvar na lista</button>
      {salvo && <span className="utm__salvo">{salvo}</span>}
    </form>
  )

  return (
    <section className="adm-card adm-versoes__bloco utm">
      <div className="adm-card__header"><h2>Links com UTM</h2><span className="adm-versoes__nota">É assim que o painel sabe de onde cada visita e cada venda veio</span></div>

      <div className="utm__grupos" role="tablist">
        {GRUPOS.map(x => <button key={x.id} type="button" role="tab" aria-selected={grupo === x.id} className={`utm__grupo ${grupo === x.id ? 'is-on' : ''}`} onClick={() => trocarGrupo(x.id)}>{x.rotulo}<small>{x.sub}</small></button>)}
      </div>
      <div className="utm__canais" role="tablist">
        {g.canais.map(x => <button key={x.id} type="button" role="tab" aria-selected={canal === x.id} className={`utm__canal ${canal === x.id ? 'is-on' : ''}`} onClick={() => trocarCanal(x.id)}>{x.rotulo}</button>)}
      </div>

      {c.fixo ? (
        <div className="utm__painel">
          <p className="utm__dica">Aqui não se monta nada. A Meta preenche os parâmetros sozinha em cada clique, com o nome e o número da campanha, do conjunto e do anúncio.</p>
          <div className="utm__passo">
            <span className="utm__num">1</span>
            <div>
              <h3>Copie este trecho</h3>
              <p>É o mesmo pra todo anúncio, de qualquer campanha.</p>
              <div className="utm__caixa"><code className="utm__link utm__link--meta">{UTM_META}</code>{botaoCopiar(UTM_META, 'meta')}</div>
            </div>
          </div>
          <div className="utm__passo">
            <span className="utm__num">2</span>
            <div>
              <h3>Cole no Gerenciador de Anúncios</h3>
              <p>Dentro do anúncio, em <strong>Destino › Parâmetros de URL</strong>. O que cada parâmetro vira:</p>
              <ul className="utm__chaves">
                {CHAVES_META.map(([k, chave, vira]) => <li key={k}><span className={`utm__param utm__param--${k}`}>utm_{k}</span><code>{chave}</code><em>{vira}</em></li>)}
              </ul>
            </div>
          </div>
          <div className="utm__passo">
            <span className="utm__num">3</span>
            <div>
              <h3>Ou cole o link inteiro na URL do site</h3>
              <p>Se preferir não usar o campo de parâmetros, escolha a página e cole o link completo.</p>
              {versao}
              <div className="utm__caixa"><code className="utm__link utm__link--meta">{linkMeta}</code>{botaoCopiar(linkMeta, 'linkmeta')}</div>
              {formSalvar}
            </div>
          </div>
        </div>
      ) : (
        <div className="utm__painel">
          <p className="utm__dica">{c.dica}</p>
          <div className="utm__passo">
            <span className="utm__num">1</span>
            <div>
              <h3><Param p="source" />{PARAMS.source.titulo}</h3>
              {livre
                ? <input className="adm-input utm__input" value={f.utm_source} onChange={e => set('utm_source')(limpaUtm(e.target.value))} placeholder={`ex.: ${c.exemplos?.source || ''}`} />
                : <div className="utm__opcoes"><span className="utm__opcao is-on is-fixo">{c.source}</span><span className="utm__fixo-nota">preenchido pelo canal</span></div>}
            </div>
          </div>
          <div className="utm__passo">
            <span className="utm__num">2</span>
            <div><h3><Param p="medium" />{PARAMS.medium.titulo}</h3><Opcoes key={`m-${canal}`} itens={c.mediums} valor={f.utm_medium} onChange={set('utm_medium')} /></div>
          </div>
          <div className="utm__passo">
            <span className="utm__num">3</span>
            <div><h3><Param p="campaign" />{PARAMS.campaign.titulo}</h3><Opcoes itens={CAMPANHAS} valor={f.utm_campaign} onChange={set('utm_campaign')} /></div>
          </div>
          {c.contents && (
            <div className="utm__passo">
              <span className="utm__num">4</span>
              <div><h3><Param p="content" />{PARAMS.content.titulo}</h3><p>De qual perfil o link saiu. É o mesmo lugar onde, no anúncio, vai o nome do anúncio.</p><Opcoes key={`c-${canal}`} itens={c.contents} valor={f.utm_content} onChange={set('utm_content')} /></div>
            </div>
          )}
          <div className="utm__passo">
            <span className="utm__num">{c.contents ? 5 : 4}</span>
            <div><h3><Param p="term" />{PARAMS.term.titulo} <small>opcional</small></h3><p>Pra separar depois qual story, qual grupo, qual e-mail ou qual disparo trouxe mais gente.</p>
              <Opcoes key={`t-${canal}`} itens={c.terms} valor={f.utm_term} onChange={set('utm_term')} livre={c.terms.length ? 'ou escreva' : 'escrever'} />
              {f.utm_term && <button type="button" className="adm-link utm__limpar" onClick={() => set('utm_term')('')}>sem detalhe</button>}
            </div>
          </div>
          <div className="utm__resultado">
            <div className="utm__resultado-topo"><strong>Seu link</strong><span className="utm__destinos">{versao}{seletorDestino}</span></div>
            <div className="utm__caixa"><LinkColorido base={base} params={params} />{botaoCopiar(link, 'link')}</div>
            {destino === 'checkout' && <p className="utm__aviso">Checkout direto: a venda chega com as UTMs, mas a visita não é registrada e a Meta não recebe os eventos da página. Use só onde a ferramenta não deixa passar pela página, como o ManyChat.</p>}
            <p className="utm__legenda">Tudo vira minúscula, sem acento e sem espaço. Cada cor é um parâmetro: <Param p="source" /> <Param p="medium" /> <Param p="campaign" />{c.contents && <> <Param p="content" /></>} <Param p="term" /></p>
            {formSalvar}
          </div>
        </div>
      )}
    </section>
  )
}


const NOME_CANAL = Object.fromEntries(CANAIS.map(c => [c.id, c.rotulo]))
const NOME_GRUPO = { organico: 'Orgânico', pago: 'Pago' }
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataCurta = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

// Lista de todos os links salvos, com filtro por grupo e canal e o que cada um trouxe
function LinksSalvos({ links, onApagar }) {
  const [filtro, setFiltro] = useState('todos')
  const [busca, setBusca] = useState('')
  const [copiado, setCopiado] = useState(null)
  const canaisUsados = [...new Set(links.map(l => l.canal))]
  const visiveis = links.filter(l => (filtro === 'todos' || l.grupo === filtro || l.canal === filtro) && (!busca || l.nome.toLowerCase().includes(busca.toLowerCase())))
  async function copiar(l) { try { await navigator.clipboard.writeText(l.link); setCopiado(l.id); setTimeout(() => setCopiado(null), 1500) } catch { /* sem clipboard */ } }
  const tot = visiveis.reduce((a, l) => ({ visitas: a.visitas + l.visitas, vendas: a.vendas + l.vendas, receita: a.receita + l.receita }), { visitas: 0, vendas: 0, receita: 0 })
  return (
    <section className="adm-card adm-versoes__bloco utm-lista">
      <div className="adm-card__header"><h2>Links salvos</h2><span className="adm-versoes__nota">{links.length} {links.length === 1 ? 'link' : 'links'} · o que cada um trouxe até agora</span></div>
      <div className="adm-card__body">
        {links.length === 0 ? (
          <p className="adm-versoes__nota">Nenhum link salvo ainda. Monte um link acima, dê um nome e clique em "Salvar na lista".</p>
        ) : (
          <>
            <div className="utm-lista__filtros">
              <div className="utm__opcoes">
                {[['todos', 'Todos'], ['organico', 'Orgânicos'], ['pago', 'Pagos'], ...canaisUsados.map(c => [c, NOME_CANAL[c] || c])].map(([id, rotulo]) =>
                  <button key={id} type="button" className={`utm__opcao ${filtro === id ? 'is-on' : ''}`} onClick={() => setFiltro(id)}>{rotulo}</button>)}
              </div>
              <input className="adm-input utm-lista__busca" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar pelo nome" />
            </div>
            <table className="utm-lista__tabela">
              <thead><tr><th>Link</th><th>Parâmetros</th><th>Visitas</th><th>Vendas</th><th>Receita</th><th></th></tr></thead>
              <tbody>
                {visiveis.map(l => (
                  <tr key={l.id}>
                    <td className="is-cheio">
                      <strong>{l.nome}</strong>
                      <small>{NOME_GRUPO[l.grupo] || l.grupo} · {NOME_CANAL[l.canal] || l.canal}{l.versao ? ` · versão ${l.versao}` : ''} · {dataCurta(l.created_at)}{l.quem ? ` · ${l.quem.split('@')[0]}` : ''}</small>
                      <code className="utm-lista__link">{l.link}</code>
                    </td>
                    <td className="is-cheio utm-lista__params">
                      {l.utm_source && <span className="utm__valor utm__valor--source">{l.utm_source}</span>}
                      {l.utm_medium && <span className="utm__valor utm__valor--medium">{l.utm_medium}</span>}
                      {l.utm_campaign && <span className="utm__valor utm__valor--campaign">{l.utm_campaign}</span>}
                      {l.utm_content && <span className="utm__valor utm__valor--content">{l.utm_content}</span>}
                      {l.utm_term && <span className="utm__valor utm__valor--term">{l.utm_term}</span>}
                      {l.canal === 'meta' && <small>a Meta preenche em cada clique</small>}
                    </td>
                    <td data-rotulo="Visitas">{l.visitas}{l.visitantes ? <small>{l.visitantes} pessoas</small> : null}</td>
                    <td data-rotulo="Vendas">{l.vendas}</td>
                    <td data-rotulo="Receita">{brl(l.receita)}</td>
                    <td className="utm-lista__acoes">
                      <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(l)}>{copiado === l.id ? 'Copiado ✓' : 'Copiar'}</button>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => { if (window.confirm(`Apagar "${l.nome}" da lista? As visitas e vendas continuam no painel.`)) onApagar(l.id) }}>Apagar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {visiveis.length > 1 && <tfoot><tr><td className="is-cheio" colSpan={2}><strong>Total dos {visiveis.length} links</strong></td><td data-rotulo="Visitas">{tot.visitas}</td><td data-rotulo="Vendas">{tot.vendas}</td><td data-rotulo="Receita">{brl(tot.receita)}</td><td /></tr></tfoot>}
            </table>
            {visiveis.length === 0 && <p className="adm-versoes__nota">Nenhum link com esse filtro.</p>}
          </>
        )}
      </div>
    </section>
  )
}
