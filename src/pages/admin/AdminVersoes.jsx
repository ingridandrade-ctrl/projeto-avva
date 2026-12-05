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
      <ParametrosMeta versoes={versoes || []} />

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

// Monta o link com UTM pra orgânico e mostra o modelo que a Meta preenche sozinha nos anúncios.
// Convenção combinada com a equipe: source diz a rede e já marca que é orgânico (ig-organico, fb-organico),
// medium diz por onde dentro da rede, campaign é produto e etapa (vendas-acervo, captura-mentoria),
// term é o detalhe fino e opcional (qual story, qual grupo, qual e-mail). utm_content fica só pro anúncio,
// que a Meta preenche sozinha. Cada campo tem sugestões clicáveis e aceita qualquer texto.
const CAMPANHAS = ['vendas-acervo', 'captura-acervo', 'vendas-mentoria', 'captura-mentoria']
const ORIGENS = [
  { id: 'ig', rotulo: 'Instagram orgânico', source: 'ig-organico', dica: 'Link no sticker do story, na bio, no direct ou dentro do fluxo do ManyChat.',
    mediums: ['stories', 'bio', 'direct', 'manychat', 'feed', 'reels'], terms: ['bastidores', 'depoimento', 'caixinha', 'palavra-acervo'],
    explica: 'Em utm_medium diga por onde o link saiu. Em utm_term, se quiser, qual story ou qual conversa, pra separar depois.' },
  { id: 'fb', rotulo: 'Facebook orgânico', source: 'fb-organico', dica: 'Link em grupo, no feed da página ou no Messenger.',
    mediums: ['grupo', 'feed', 'stories', 'messenger'], terms: ['grupo-alunas', 'post-fixado'],
    explica: 'Em utm_medium diga por onde o link saiu. Em utm_term, se quiser, qual grupo ou qual post.' },
  { id: 'wpp', rotulo: 'WhatsApp', source: 'whatsapp', dica: 'Link mandado em grupo, lista de transmissão, status ou conversa.',
    mediums: ['grupo', 'lista', 'status', 'conversa'], terms: ['grupo-alunas', 'lista-interessadas'],
    explica: 'O WhatsApp não avisa de onde a pessoa veio, então sem UTM a visita aparece como "direto". Em utm_term, se quiser, qual grupo ou qual lista.' },
  { id: 'email', rotulo: 'E-mail', source: 'emailmkt', dica: 'Link dentro de e-mail.',
    mediums: ['email'], terms: ['email01', 'email02', 'email03', 'ultimo-dia'],
    explica: 'Em utm_term diga qual e-mail da sequência, pra ver qual trouxe mais gente.' },
  { id: 'outro', rotulo: 'Outro', source: '', dica: 'Preencha os campos à mão.', mediums: ['descricao', 'comentario', 'bio', 'link'], terms: [],
    exemplos: { source: 'youtube', medium: 'descricao', term: 'video-5-erros' }, explica: 'utm_source é o site ou app de onde vem. utm_medium é o lugar dentro dele.' },
]

// Deixa a etiqueta no formato que não dá erro: minúscula, sem acento, sem espaço (vira hífen), só letras, números, hífen e underline
const limpaUtm = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-_]/g, '')

// Botões de sugestão embaixo de um campo. Clicou, preencheu; o campo continua aceitando qualquer texto.
function Sugestoes({ itens, atual, onPick }) {
  if (!itens?.length) return null
  return (
    <div className="adm-versoes__sug">
      {itens.map(v => <button key={v} type="button" className={atual === v ? 'ativo' : ''} onClick={() => onPick(v)}>{v}</button>)}
    </div>
  )
}

function MontadorUtm({ versoes }) {
  const [origem, setOrigem] = useState('ig')
  const [f, setF] = useState({ versao: '1', utm_source: '', utm_medium: 'stories', utm_campaign: 'vendas-acervo', utm_term: '' })
  const [copiado, setCopiado] = useState('')
  const o = ORIGENS.find(x => x.id === origem) || ORIGENS[0]
  const rota = versoes.find(v => v.id === f.versao)?.rota || '/acervo-de-anuncios'
  const valores = { ...f, utm_source: o.id === 'outro' ? f.utm_source : o.source }
  const params = new URLSearchParams()
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term']) if (String(valores[k] || '').trim()) params.set(k, String(valores[k]).trim())
  const link = `${SITE}${rota}${params.toString() ? '?' + params.toString() : ''}`
  async function copiar(texto, qual) {
    try { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 1500) } catch { /* sem clipboard */ }
  }
  const set = (k) => (e) => setF(x => ({ ...x, [k]: k === 'versao' ? e.target.value : limpaUtm(e.target.value) }))
  const pick = (k) => (v) => setF(x => ({ ...x, [k]: v }))
  // Trocar a origem já deixa o medium na primeira sugestão dela e limpa o detalhe
  const trocarOrigem = (id) => {
    const n = ORIGENS.find(x => x.id === id)
    setOrigem(id)
    setF(x => ({ ...x, utm_source: n?.exemplos?.source || '', utm_medium: n?.id === 'outro' ? (n.exemplos?.medium || '') : (n?.mediums?.[0] || ''), utm_term: '' }))
  }

  return (
    <section className="adm-card adm-versoes__bloco">
      <div className="adm-card__header"><h2>Montar link orgânico</h2><span className="adm-versoes__nota">Stories, bio, direct, WhatsApp, e-mail</span></div>
      <div className="adm-card__body">
        <div className="adm-versoes__origens">
          {ORIGENS.map(x => <button key={x.id} type="button" className={`adm-btn adm-btn--sm ${origem === x.id ? 'adm-btn--primary' : 'adm-btn--secondary'}`} onClick={() => trocarOrigem(x.id)}>{x.rotulo}</button>)}
        </div>
        <p className="adm-versoes__nota">{o.dica} {o.explica} Clique numa sugestão ou escreva o que quiser: tudo vira minúscula, sem acento e sem espaço sozinho.</p>
        <div className="adm-versoes__utm">
          <label>Versão<select className="adm-input" value={f.versao} onChange={set('versao')}>{versoes.map(v => <option key={v.id} value={v.id}>Versão {v.id}{v.nome ? ` · ${v.nome}` : ''}</option>)}</select></label>
          {o.id === 'outro' && <label>utm_source <small>de onde vem</small><input className="adm-input" value={f.utm_source} onChange={set('utm_source')} placeholder={`ex.: ${o.exemplos.source}`} /></label>}
          <label>utm_medium <small>por onde o link saiu</small><input className="adm-input" value={f.utm_medium} onChange={set('utm_medium')} placeholder={`ex.: ${o.mediums[0] || ''}`} /><Sugestoes itens={o.mediums} atual={f.utm_medium} onPick={pick('utm_medium')} /></label>
          <label>utm_campaign <small>produto e etapa</small><input className="adm-input" value={f.utm_campaign} onChange={set('utm_campaign')} placeholder="ex.: vendas-acervo" /><Sugestoes itens={CAMPANHAS} atual={f.utm_campaign} onPick={pick('utm_campaign')} /></label>
          <label>utm_term <small>detalhe, opcional</small><input className="adm-input" value={f.utm_term} onChange={set('utm_term')} placeholder={o.terms[0] ? `ex.: ${o.terms[0]}` : (o.exemplos?.term ? `ex.: ${o.exemplos.term}` : 'opcional')} /><Sugestoes itens={o.terms} atual={f.utm_term} onPick={pick('utm_term')} /></label>
        </div>
        <div className="adm-versoes__link">
          <code>{link}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(link, 'link')}>{copiado === 'link' ? 'Copiado' : 'Copiar'}</button>
        </div>
      </div>
    </section>
  )
}

// Bloco fixo dos anúncios: não se monta nada, é copiar e colar no Gerenciador. A Meta troca cada chave sozinha.
const CHAVES_META = [
  ['utm_source', '{{site_source_name}}', 'ig ou fb: de qual rede veio o clique'],
  ['utm_campaign', '{{campaign.name}}|{{campaign.id}}', 'nome e número da campanha'],
  ['utm_medium', '{{adset.name}}|{{adset.id}}', 'nome e número do conjunto'],
  ['utm_content', '{{ad.name}}|{{ad.id}}', 'nome e número do anúncio'],
  ['utm_term', '{{placement}}', 'posicionamento: Instagram_Stories, Instagram_Reels, Facebook_Feed…'],
]

function ParametrosMeta({ versoes }) {
  const [versao, setVersao] = useState('1')
  const [copiado, setCopiado] = useState('')
  const rota = versoes.find(v => v.id === versao)?.rota || '/acervo-de-anuncios'
  const linkMeta = `${SITE}${rota}?${UTM_META}`
  async function copiar(texto, qual) {
    try { await navigator.clipboard.writeText(texto); setCopiado(qual); setTimeout(() => setCopiado(''), 1500) } catch { /* sem clipboard */ }
  }
  return (
    <section className="adm-card adm-versoes__bloco">
      <div className="adm-card__header"><h2>Parâmetros pros anúncios</h2><span className="adm-versoes__nota">Fixo: copie e cole na Meta</span></div>
      <div className="adm-card__body">
        <p className="adm-versoes__nota">No Gerenciador de Anúncios, dentro do anúncio, vá em <strong>Destino › Parâmetros de URL</strong> e cole o trecho abaixo. É o mesmo pra todo anúncio, de qualquer campanha. A Meta troca cada chave pelo nome e pelo número do que ela já tem, e é com isso que o painel separa campanha, conjunto, criativo e posicionamento.</p>
        <div className="adm-versoes__link">
          <code>{UTM_META}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(UTM_META, 'meta')}>{copiado === 'meta' ? 'Copiado' : 'Copiar'}</button>
        </div>
        <ul className="adm-versoes__chaves">
          {CHAVES_META.map(([k, chave, vira]) => <li key={k}><b>{k}</b><code>{chave}</code><span>{vira}</span></li>)}
        </ul>
        <p className="adm-versoes__nota">Se preferir colar o link inteiro no campo de URL do site do anúncio, escolha a versão da página:</p>
        <div className="adm-versoes__utm">
          <label>Versão<select className="adm-input" value={versao} onChange={e => setVersao(e.target.value)}>{versoes.map(v => <option key={v.id} value={v.id}>Versão {v.id}{v.nome ? ` · ${v.nome}` : ''}</option>)}</select></label>
        </div>
        <div className="adm-versoes__link">
          <code>{linkMeta}</code>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={() => copiar(linkMeta, 'linkmeta')}>{copiado === 'linkmeta' ? 'Copiado' : 'Copiar'}</button>
        </div>
      </div>
    </section>
  )
}
