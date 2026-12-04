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

export default function AdminVersoes() {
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

  async function load() {
    const [v, c, m] = await Promise.all([
      acervoAdmin(session, 'versoes.list'),
      acervoAdmin(session, 'config.get'),
      acervoAdmin(session, 'mudancas.list'),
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
          <h1>Versões da página</h1>
          <p>Cada versão da página de vendas, com preço, checkout e status. O que você muda aqui vale na hora, sem publicar.</p>
        </div>
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => { setFb(null); setEditando({ ...VAZIA, id: String((versoes?.length || 0) + 1), rota: `/acervo-de-anuncios-${(versoes?.length || 0) + 1}`, codigo: `T${String(versoes?.length || 0).padStart(2, '0')}` }) }}>
            Nova versão
          </button>
        </div>
      </div>

      {erro && <div className="adm-card adm-versoes__erro">{erro}</div>}
      {fb && <div className={`adm-versoes__fb adm-versoes__fb--${fb.type}`}>{fb.msg}</div>}

      {editando && (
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

      {versoes === null ? <div className="adm-empty">Carregando…</div> : (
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
      )}

      <MontadorUtm versoes={versoes || []} />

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
    </div>
  )
}

// Monta o link com UTM pra bio, Stories, ManyChat e anúncios, no padrão oficial da Cakto
function MontadorUtm({ versoes }) {
  const [f, setF] = useState({ versao: '1', utm_source: 'instagram', utm_medium: 'bio', utm_campaign: 'acervo', utm_content: '', utm_term: '' })
  const [copiado, setCopiado] = useState('')
  const rota = versoes.find(v => v.id === f.versao)?.rota || '/acervo-de-anuncios'
  const params = new URLSearchParams()
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) if (f[k].trim()) params.set(k, f[k].trim())
  const link = `${SITE}${rota}${params.toString() ? '?' + params.toString() : ''}`
  const linkMeta = `${SITE}${rota}?${UTM_META}`

  async function copiar(texto, qual) {
    try { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 1500) } catch { /* sem clipboard */ }
  }
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }))

  return (
    <section className="adm-card adm-versoes__bloco">
      <div className="adm-card__header"><h2>Montar link com UTM</h2></div>
      <div className="adm-card__body">
        <div className="adm-versoes__utm">
          <label>Versão<select className="adm-input" value={f.versao} onChange={set('versao')}>{versoes.map(v => <option key={v.id} value={v.id}>Versão {v.id}{v.nome ? ` · ${v.nome}` : ''}</option>)}</select></label>
          <label>utm_source <small>de onde vem</small><input className="adm-input" value={f.utm_source} onChange={set('utm_source')} placeholder="instagram" /></label>
          <label>utm_medium <small>por onde</small><input className="adm-input" value={f.utm_medium} onChange={set('utm_medium')} placeholder="bio, stories, manychat" /></label>
          <label>utm_campaign <small>campanha</small><input className="adm-input" value={f.utm_campaign} onChange={set('utm_campaign')} placeholder="acervo" /></label>
          <label>utm_content <small>criativo</small><input className="adm-input" value={f.utm_content} onChange={set('utm_content')} placeholder="stories-1" /></label>
          <label>utm_term <small>posicionamento</small><input className="adm-input" value={f.utm_term} onChange={set('utm_term')} placeholder="opcional" /></label>
        </div>
        <div className="adm-versoes__link">
          <code>{link}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(link, 'link')}>{copiado === 'link' ? 'Copiado' : 'Copiar'}</button>
        </div>
        <h3 className="adm-versoes__sub">Pra anúncios na Meta</h3>
        <p className="adm-versoes__nota">No Gerenciador de Anúncios, cole só o trecho depois do ? em Destino › Parâmetros de URL. A Meta troca cada {'{{…}}'} pelo nome e pelo número da campanha, do conjunto e do anúncio, e a Cakto casa o gasto com a venda.</p>
        <div className="adm-versoes__link">
          <code>{UTM_META}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(UTM_META, 'meta')}>{copiado === 'meta' ? 'Copiado' : 'Copiar'}</button>
        </div>
        <div className="adm-versoes__link">
          <code>{linkMeta}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(linkMeta, 'linkmeta')}>{copiado === 'linkmeta' ? 'Copiado' : 'Copiar'}</button>
        </div>
      </div>
    </section>
  )
}
