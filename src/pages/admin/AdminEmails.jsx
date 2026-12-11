// Admin > Produto > Configurações > E-mails: os e-mails automáticos, editáveis.
//
// Lista por fase, e um editor com dois modos (Texto e HTML), prévia ao vivo com dados
// de exemplo, teste pro próprio e-mail, criar, duplicar, desligar, excluir e restaurar.
// Toda a renderização da prévia roda aqui no navegador, com o mesmo código que o
// servidor usa na hora de enviar (lib/emails/render.js).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { acervoAdmin } from '../../lib/acervoAdminApi'
import { PRODUCTS } from '../../lib/adminProducts'
import { FASES, GATILHOS, GATILHOS_DO_PRODUTO, LAYOUTS, PADROES, comPadrao, faltando } from '../../../lib/emails/modelos.js'
import { renderizar, paraHtml } from '../../../lib/emails/render.js'
import './AdminEmails.css'

const fmtData = (d) => (d ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(d)).replace('.', '') : '')
const primeiroNome = (s) => String(s || '').split('@')[0].split('.')[0]

const BLOCOS = [
  { rotulo: 'Botão', insere: '[botão: Rótulo do botão | {{link_login}}]', dica: 'Um botão grande. Troque o rótulo e o link.' },
  { rotulo: 'WhatsApp', insere: '[whatsapp]', dica: 'O botão verde "Chamar no WhatsApp".', soCom: 'link_whatsapp' },
  { rotulo: 'Pix', insere: '[pix]', dica: 'O código Pix copia e cola, com a validade.', soCom: 'pix_codigo' },
  { rotulo: 'Destaque', insere: '[destaque: Título do destaque | O texto que vai dentro da caixinha.]', dica: 'Uma caixa de destaque com título.' },
  { rotulo: 'Só com Kit', insere: '[se kit]\nEste parágrafo só aparece pra quem comprou o Kit junto.\n[/se kit]', dica: 'Um trecho que só entra quando a pessoa comprou o Kit junto.', soCom: 'kit' },
]

const NOVO = (produto) => ({
  id: '', produto, fase: produto === 'mentoria' ? 'equipe' : 'alunas', gatilho: produto === 'mentoria' ? 'aplicacao_nova' : 'avulso',
  nome: '', ativo: true, padrao: false, usa_padrao: false, modo: 'texto', layout: produto === 'mentoria' ? 'equipe' : 'carta',
  assunto: '', remetente_nome: produto === 'mentoria' ? 'Mentoria Avva' : 'Acervo de Anúncios', remetente_email: produto === 'mentoria' ? '' : 'suporte@metodoavva.com', responder_para: produto === 'mentoria' ? '' : 'suporte@metodoavva.com',
  destinatarios: '', historico: [],
  corpo: produto === 'mentoria' ? '[faixa: Mentoria Avva | Nova aplicação de {{nome}}]\n\n{{tabela}}\n\n[botão: Abrir no dashboard → | {{link_dashboard}}]' : '# {{oi}}\n\nEscreva aqui o seu e-mail. Negrito fica entre **asteriscos**, e as variáveis entre chaves duplas, como {{nome}}.\n\n[botão: Entrar no acervo | {{link_login}}]\n\nUm abraço,\n**Equipe Acervo de Anúncios · Método AVVA**',
})

export default function AdminEmails() {
  const { slug } = useParams()
  const produto = PRODUCTS[slug] ? slug : 'acervo'
  const { session } = useAuth()
  const [emails, setEmails] = useState(null)
  const [erro, setErro] = useState(null)
  const [editando, setEditando] = useState(null)
  const [fb, setFb] = useState(null)

  async function load() {
    const out = await acervoAdmin(session, 'emails.list')
    if (out.error) { setErro(out.error); return }
    setErro(null)
    setEmails((out.emails || []).map(comPadrao).filter(e => e.produto === produto))
  }
  useEffect(() => { if (session) Promise.resolve().then(load) }, [session, produto]) // eslint-disable-line react-hooks/exhaustive-deps

  async function ligar(e, ativo) {
    if (!ativo && !window.confirm(`Desligar "${e.nome}"? Ele deixa de sair até você ligar de novo.`)) return
    const out = await acervoAdmin(session, 'emails.ligar', { id: e.id, ativo })
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    setFb({ type: 'ok', msg: ativo ? `"${e.nome}" ligado.` : `"${e.nome}" desligado. Nada sai por esse gatilho até ligar de novo.` })
    load()
  }

  if (editando) {
    return (
      <Editor
        inicial={editando}
        produto={produto}
        session={session}
        onVoltar={() => { setEditando(null); load() }}
        onLigar={ligar}
      />
    )
  }

  const titulo = PRODUCTS[produto].title
  return (
    <div className="em">
      <div className="adm-page-header">
        <div>
          <span className="adm-eyebrow">{titulo}</span>
          <h1>E-mails automáticos</h1>
          <p>Os e-mails que saem sozinhos. Edite o texto ou o HTML, mande um teste pra você e veja a prévia antes de salvar. Enquanto um e-mail estiver no padrão, sai exatamente como hoje.</p>
        </div>
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => { setFb(null); setEditando(NOVO(produto)) }}>Novo e-mail</button>
        </div>
      </div>

      {erro && <div className="adm-card em__erro">{erro}</div>}
      {fb && <div className={`em__fb em__fb--${fb.type}`}>{fb.msg}</div>}

      {emails === null && !erro && <div className="em__vazio">Carregando…</div>}
      {emails && !emails.length && <div className="adm-card em__vazio">Nenhum e-mail ainda. Crie o primeiro.</div>}

      {emails && FASES.map(f => {
        const lista = emails.filter(e => e.fase === f.id)
        if (!lista.length) return null
        return (
          <section key={f.id} className="em__fase">
            <header className="em__fase-head"><h2>{f.nome}</h2><p>{f.descricao}</p></header>
            <div className="em__grade">
              {lista.map(e => <Cartao key={e.id} e={e} onAbrir={() => { setFb(null); setEditando(e) }} onLigar={ligar} onDuplicar={() => { setFb(null); setEditando(duplicar(e)) }} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}

const duplicar = (e) => ({ ...e, id: '', nome: `${e.nome} (cópia)`, padrao: false, usa_padrao: false, historico: [], updated_at: null, atualizado_por: '' })

function Estado({ e }) {
  return (
    <div className="em__estado">
      <span className={`em__pill ${e.ativo ? 'em__pill--ok' : 'em__pill--off'}`}>{e.ativo ? 'Ligado' : 'Desligado'}</span>
      {e.padrao && <span className={`em__pill ${e.usa_padrao ? 'em__pill--neutro' : 'em__pill--editado'}`}>{e.usa_padrao ? 'Padrão' : `Editado ${fmtData(e.updated_at)}${e.atualizado_por ? ` · ${primeiroNome(e.atualizado_por)}` : ''}`}</span>}
      {!e.padrao && e.updated_at && <span className="em__pill em__pill--neutro">{fmtData(e.updated_at)}{e.atualizado_por ? ` · ${primeiroNome(e.atualizado_por)}` : ''}</span>}
      <span className="em__pill em__pill--neutro">{e.modo === 'html' ? 'HTML' : 'Texto'}</span>
    </div>
  )
}

function Cartao({ e, onAbrir, onLigar, onDuplicar }) {
  const g = GATILHOS[e.gatilho]
  return (
    <article className={`adm-card em__cartao ${e.ativo ? '' : 'is-off'}`}>
      <button type="button" className="em__cartao-abrir" onClick={onAbrir}>
        <span className="em__gatilho">{g?.nome || e.gatilho}</span>
        <h3>{e.nome}</h3>
        <p>{e.assunto || <i>sem assunto</i>}</p>
      </button>
      <Estado e={e} />
      <div className="em__cartao-acoes">
        <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={onAbrir}>Editar</button>
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={onDuplicar}>Duplicar</button>
        <button type="button" className={`adm-btn adm-btn--sm ${e.ativo ? 'adm-btn--danger' : 'adm-btn--secondary'}`} onClick={() => onLigar(e, !e.ativo)}>{e.ativo ? 'Desligar' : 'Ligar'}</button>
      </div>
    </article>
  )
}

// ---- Editor --------------------------------------------------------------------

function Editor({ inicial, produto, session, onVoltar, onLigar }) {
  const [e, setE] = useState(inicial)
  const [salvando, setSalvando] = useState(false)
  const [fb, setFb] = useState(null)
  const [aba, setAba] = useState('html') // prévia: html | texto
  const [mostraHistorico, setMostraHistorico] = useState(false)
  const corpoRef = useRef(null)
  const g = GATILHOS[e.gatilho]
  const campo = (k) => ({ value: e[k] ?? '', onChange: (ev) => setE(x => ({ ...x, [k]: ev.target.value })) })
  const sujo = JSON.stringify(e) !== JSON.stringify(inicial)

  const previa = useMemo(() => {
    try { return renderizar(e, g?.exemplo || {}) } catch (err) { return { erro: err?.message || String(err) } }
  }, [e, g])
  const faltam = faltando(e)

  function inserir(txt) {
    const ta = corpoRef.current
    const corpo = e.corpo || ''
    if (!ta) { setE(x => ({ ...x, corpo: `${corpo}\n\n${txt}` })); return }
    const ini = ta.selectionStart ?? corpo.length, fim = ta.selectionEnd ?? corpo.length
    const novo = corpo.slice(0, ini) + txt + corpo.slice(fim)
    setE(x => ({ ...x, corpo: novo }))
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(ini + txt.length, ini + txt.length) })
  }

  function trocarModo(modo) {
    if (modo === e.modo) return
    if (modo === 'html') {
      setE(x => ({ ...x, modo: 'html', corpo: paraHtml(x), layout: 'nenhum' }))
      setFb({ type: 'ok', msg: 'Virou HTML: o código abaixo é o e-mail inteiro, com as variáveis no lugar. Pode editar à vontade.' })
      return
    }
    if (!window.confirm('Voltar pro modo Texto descarta o HTML que você editou. O texto volta pro padrão (ou fica em branco). Continuar?')) return
    const p = PADROES[e.id]
    setE(x => ({ ...x, modo: 'texto', corpo: p?.corpo || '', layout: p?.layout || (produto === 'mentoria' ? 'equipe' : 'carta') }))
  }

  async function salvar(ev) {
    ev?.preventDefault()
    setSalvando(true); setFb(null)
    const out = await acervoAdmin(session, 'emails.save', { email: e })
    setSalvando(false)
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    setE(out.email)
    setFb({ type: 'ok', msg: 'Salvo. A partir de agora esse e-mail sai assim.' })
  }

  async function testar() {
    setSalvando(true); setFb(null)
    const out = await acervoAdmin(session, 'emails.teste', { email: e })
    setSalvando(false)
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    setFb({ type: 'ok', msg: `Teste enviado pra ${out.para}, com dados de exemplo e "[TESTE]" no assunto. ${sujo ? 'O que está na tela ainda não foi salvo.' : ''}` })
  }

  async function restaurar() {
    if (!window.confirm('Restaurar o padrão? O texto volta a ser o do código, igual ao de hoje. A versão editada fica no histórico.')) return
    setSalvando(true); setFb(null)
    const out = await acervoAdmin(session, 'emails.restaurar', { id: e.id })
    setSalvando(false)
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    setE(out.email)
    setFb({ type: 'ok', msg: 'De volta ao padrão.' })
  }

  async function excluir() {
    if (!window.confirm(`Excluir "${e.nome}"? Não dá pra desfazer.`)) return
    const out = await acervoAdmin(session, 'emails.remove', { id: e.id })
    if (out.error) { setFb({ type: 'error', msg: out.error }); return }
    onVoltar()
  }

  const titulo = PRODUCTS[produto].title
  const gatilhos = GATILHOS_DO_PRODUTO(produto)
  return (
    <form className="em em__editor" onSubmit={salvar}>
      <div className="em__topo">
        <button type="button" className="em__voltar" onClick={() => { if (!sujo || window.confirm('Sair sem salvar? As mudanças se perdem.')) onVoltar() }}>← E-mails</button>
        <span className="adm-eyebrow">{titulo} · {e.id ? (e.padrao ? 'E-mail original' : 'E-mail criado no Hub') : 'Novo e-mail'}</span>
        <input className="em__nome" placeholder="Nome do e-mail (só você vê)" {...campo('nome')} required />
        {e.id ? <Estado e={e} /> : null}
      </div>

      {fb && <div className={`em__fb em__fb--${fb.type}`}>{fb.msg}</div>}

      <div className="em__colunas">
        <div className="em__form">
          <section className="adm-card em__bloco">
            <div className="em__linha2">
              <label>Gatilho <small>quando sai</small>
                <select className="adm-input" value={e.gatilho} disabled={Boolean(e.padrao)} onChange={(ev) => setE(x => ({ ...x, gatilho: ev.target.value }))}>
                  {gatilhos.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select>
              </label>
              <label>Fase <small>onde fica na lista</small>
                <select className="adm-input" value={e.fase} onChange={(ev) => setE(x => ({ ...x, fase: ev.target.value }))}>
                  {FASES.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </label>
            </div>
            {g && <p className="em__quando">{g.quando}</p>}
            <label>Assunto<input className="adm-input" {...campo('assunto')} required /></label>
            <div className="em__linha2">
              <label>Nome do remetente<input className="adm-input" {...campo('remetente_nome')} placeholder="Acervo de Anúncios" /></label>
              <label>E-mail do remetente <small>precisa ser de um domínio verificado no Resend</small><input className="adm-input" type="email" {...campo('remetente_email')} placeholder="suporte@metodoavva.com" /></label>
            </div>
            <div className="em__linha2">
              {e.gatilho === 'aplicacao_nova'
                ? <label>Responder para <small>a resposta vai direto pra candidata, automaticamente</small><input className="adm-input" value="e-mail da candidata" disabled /></label>
                : <label>Responder para <small>quem recebe a resposta</small><input className="adm-input" type="email" {...campo('responder_para')} placeholder="suporte@metodoavva.com" /></label>}
              {g?.destinatarios
                ? <label>Destinatários <small>separados por vírgula</small><input className="adm-input" {...campo('destinatarios')} placeholder="ingrid@…, flora@…" required /></label>
                : <label>Moldura <small>{LAYOUTS.find(l => l.id === e.layout)?.texto}</small>
                  <select className="adm-input" value={e.layout} onChange={(ev) => setE(x => ({ ...x, layout: ev.target.value }))}>
                    {LAYOUTS.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
                  </select>
                </label>}
            </div>
            {g?.destinatarios && (
              <label>Moldura <small>{LAYOUTS.find(l => l.id === e.layout)?.texto}</small>
                <select className="adm-input" value={e.layout} onChange={(ev) => setE(x => ({ ...x, layout: ev.target.value }))}>
                  {LAYOUTS.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
                </select>
              </label>
            )}
          </section>

          <section className="adm-card em__bloco">
            <div className="em__corpo-head">
              <div className="em__seg" style={{ '--n': 2, '--i': e.modo === 'html' ? 1 : 0 }}>
                <i className="em__seg-fundo" />
                <button type="button" className={e.modo === 'texto' ? 'is-on' : ''} onClick={() => trocarModo('texto')}>Texto</button>
                <button type="button" className={e.modo === 'html' ? 'is-on' : ''} onClick={() => trocarModo('html')}>HTML</button>
              </div>
              <p className="em__ajuda">
                {e.modo === 'html'
                  ? 'Cole ou escreva o HTML do e-mail inteiro. As variáveis entre chaves duplas são trocadas na hora do envio.'
                  : 'Um parágrafo por bloco, separados por linha em branco. Negrito entre **asteriscos**, título começando com #, link assim: [texto](https://…).'}
              </p>
            </div>
            <div className="em__chips">
              <span className="em__chips-rotulo">Variáveis</span>
              {(g?.variaveis || []).map(v => <button key={v.id} type="button" className="em__chip" title={v.texto} onClick={() => inserir(`{{${v.id}}}`)}>{`{{${v.id}}}`}</button>)}
            </div>
            {e.modo === 'texto' && (
              <div className="em__chips">
                <span className="em__chips-rotulo">Blocos</span>
                {BLOCOS.filter(bl => !bl.soCom || g?.variaveis.some(v => v.id === bl.soCom)).map(bl => <button key={bl.rotulo} type="button" className="em__chip em__chip--bloco" title={bl.dica} onClick={() => inserir(bl.insere)}>{bl.rotulo}</button>)}
              </div>
            )}
            <textarea ref={corpoRef} className={`em__corpo ${e.modo === 'html' ? 'is-html' : ''}`} rows={e.modo === 'html' ? 24 : 18} spellCheck={e.modo !== 'html'} {...campo('corpo')} />
            {faltam.length > 0 && <p className="em__falta">Esse e-mail precisa ter {faltam.map(v => <code key={v}>{`{{${v}}}`}</code>)} no corpo, senão a pessoa fica sem o link. Não dá pra salvar assim.</p>}
          </section>

          {e.id && e.historico?.length > 0 && (
            <section className="adm-card em__bloco em__historico">
              <button type="button" className="em__historico-toggle" onClick={() => setMostraHistorico(v => !v)}>{mostraHistorico ? 'Esconder' : 'Ver'} versões anteriores ({e.historico.length})</button>
              {mostraHistorico && (
                <ul>
                  {e.historico.map((h, i) => (
                    <li key={i}>
                      <span>{fmtData(h.em)}{h.por ? ` · ${primeiroNome(h.por)}` : ''}{h.usa_padrao ? ' · padrão' : ''}</span>
                      <em>{h.assunto}</em>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => { setE(x => ({ ...x, assunto: h.assunto, corpo: h.corpo, modo: h.modo || 'texto', layout: h.layout || x.layout, remetente_nome: h.remetente_nome ?? x.remetente_nome, remetente_email: h.remetente_email ?? x.remetente_email, responder_para: h.responder_para ?? x.responder_para, destinatarios: h.destinatarios ?? x.destinatarios })); setFb({ type: 'ok', msg: 'Versão recuperada na tela. Salve pra valer.' }) }}>Recuperar</button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <div className="em__acoes">
            <div className="em__acoes-esq">
              {e.id && <button type="button" className={`adm-btn ${e.ativo ? 'adm-btn--danger' : 'adm-btn--secondary'}`} onClick={async () => { await onLigar(e, !e.ativo); setE(x => ({ ...x, ativo: !x.ativo })) }}>{e.ativo ? 'Desligar' : 'Ligar'}</button>}
              {e.id && !e.padrao && <button type="button" className="adm-btn adm-btn--danger" onClick={excluir}>Excluir</button>}
              {e.padrao && <button type="button" className="adm-btn adm-btn--ghost" disabled={e.usa_padrao || salvando} onClick={restaurar}>Restaurar padrão</button>}
            </div>
            <div className="em__acoes-dir">
              <button type="button" className="adm-btn adm-btn--secondary" disabled={salvando} onClick={testar}>Enviar teste pra mim</button>
              <button type="submit" className="adm-btn adm-btn--primary" disabled={salvando || faltam.length > 0}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </div>
        </div>

        <aside className="em__previa">
          <div className="adm-card em__previa-card">
            <header className="em__previa-head">
              <div>
                <span className="em__previa-rotulo">Prévia com dados de exemplo</span>
                <strong className="em__previa-assunto">{previa.subject || <i>sem assunto</i>}</strong>
                <small className="em__previa-de">De: {previa.from || (produto === 'mentoria' ? 'Mentoria Avva (padrão da Vercel)' : 'Acervo de Anúncios <suporte@metodoavva.com>')}{previa.replyTo ? ` · Responder para: ${previa.replyTo}` : ''}</small>
              </div>
              <div className="em__seg em__seg--mini" style={{ '--n': 2, '--i': aba === 'texto' ? 1 : 0 }}>
                <i className="em__seg-fundo" />
                <button type="button" className={aba === 'html' ? 'is-on' : ''} onClick={() => setAba('html')}>Visual</button>
                <button type="button" className={aba === 'texto' ? 'is-on' : ''} onClick={() => setAba('texto')}>Só texto</button>
              </div>
            </header>
            {previa.erro
              ? <div className="em__previa-erro">Não consegui montar a prévia: {previa.erro}</div>
              : aba === 'html'
                ? <iframe title="Prévia do e-mail" className="em__iframe" sandbox="" srcDoc={`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0}</style></head><body>${previa.html}</body></html>`} />
                : <pre className="em__previa-texto">{previa.text}</pre>}
          </div>
        </aside>
      </div>
    </form>
  )
}
