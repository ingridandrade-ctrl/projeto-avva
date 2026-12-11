import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { PRODUCTS } from '../../lib/adminProducts'
import {
  STATUS, PRIORIDADES, PRIORIDADE_LABEL, RESPONSAVEIS, RESPONSAVEL_LABEL, REPETICOES, REPETICAO_LABEL,
  hojeISO, addMeses, proximaData, fmtDia, fmtDiaSemana, fmtDataHora, prazoDe, ordenarTarefas, semMigracao, AVISO_MIGRACAO, nomeDe,
} from '../../lib/andamento'
import './AdminAndamento.css'

const VISOES = [
  { id: 'lista', label: 'Lista' },
  { id: 'quadro', label: 'Quadro' },
  { id: 'calendario', label: 'Calendário' },
]
const PRAZOS = [
  { id: '', label: 'Qualquer data' },
  { id: 'atrasadas', label: 'Atrasadas' },
  { id: 'hoje', label: 'Pra hoje' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'sem_data', label: 'Sem data' },
]
const PRAZO_TEXTO = { atrasada: 'Atrasada', hoje: 'Hoje', semana: '' }

const lembrarVisao = (slug) => { try { return localStorage.getItem(`adm-tarefas-visao-${slug}`) || '' } catch { return '' } }
const guardarVisao = (slug, v) => { try { localStorage.setItem(`adm-tarefas-visao-${slug}`, v) } catch { /* sem storage */ } }

// Tarefas de um produto: lista, quadro por status e calendário, com o editor completo.
// Tudo grava direto no Supabase, com a permissão de admin (tabela tarefas).
export default function AdminTarefas() {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  const { profile, session } = useAuth()
  const [params, setParams] = useSearchParams()
  const hoje = hojeISO()

  const visao = params.get('visao') || lembrarVisao(slug) || 'lista'
  const abertaId = params.get('tarefa')

  const [tarefas, setTarefas] = useState(null)
  const [erro, setErro] = useState(null)
  const [filtros, setFiltros] = useState({ resp: '', status: 'abertas', prazo: '', busca: '' })
  const [novo, setNovo] = useState('')
  const [salvandoNovo, setSalvandoNovo] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const [novaPrefill, setNovaPrefill] = useState(null)

  const quem = nomeDe(profile, session)

  const load = useCallback(async () => {
    setTarefas(null)
    const { data, error } = await supabase.from('tarefas').select('*').eq('produto', slug).order('ordem').order('created_at')
    if (error) { setErro(semMigracao(error) ? AVISO_MIGRACAO : error.message); setTarefas([]); return }
    setErro(null)
    setTarefas(data || [])
  }, [slug])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  function setVisao(v) {
    guardarVisao(slug, v)
    const p = new URLSearchParams(params); p.set('visao', v); setParams(p, { replace: true })
  }
  function abrir(id) {
    const p = new URLSearchParams(params)
    if (id) p.set('tarefa', id); else p.delete('tarefa')
    setParams(p, { replace: true })
    if (!id) setNovaPrefill(null)
  }

  function avisar(type, msg) { setFeedback({ type, msg }); setTimeout(() => setFeedback(null), 3500) }

  // ── Escritas ──
  async function criar(campos) {
    const row = { produto: slug, titulo: String(campos.titulo || '').trim(), status: 'a_fazer', prioridade: 'normal', criada_por: quem, ...campos }
    if (!row.titulo) return { error: { message: 'Dê um título pra tarefa.' } }
    const { data, error } = await supabase.from('tarefas').insert(row).select().single()
    if (error) { avisar('error', error.message); return { error } }
    setTarefas(t => [...(t || []), data])
    return { data }
  }
  async function atualizar(id, patch) {
    const linha = { ...patch, updated_at: new Date().toISOString() }
    const { data, error } = await supabase.from('tarefas').update(linha).eq('id', id).select().single()
    if (error) { avisar('error', error.message); return { error } }
    setTarefas(t => (t || []).map(x => (x.id === id ? data : x)))
    return { data }
  }
  async function apagar(id) {
    const { error } = await supabase.from('tarefas').delete().eq('id', id)
    if (error) { avisar('error', error.message); return { error } }
    // Subtarefas somem junto (on delete cascade)
    setTarefas(t => (t || []).filter(x => x.id !== id && x.tarefa_mae !== id))
    abrir(null)
    return {}
  }
  // Marcar feita (ou desmarcar). Tarefa que se repete ganha a próxima ocorrência na hora.
  async function mudarStatus(t, status) {
    const patch = { status, concluida_em: status === 'feito' ? new Date().toISOString() : null }
    const out = await atualizar(t.id, patch)
    if (out.error) return
    if (status === 'feito' && t.repeticao && (t.entrega || t.inicio)) {
      const base = t.entrega || t.inicio
      const prox = proximaData(base, t.repeticao)
      const desloca = (d) => (d ? proximaData(d, t.repeticao) : null)
      const r = await criar({
        titulo: t.titulo, descricao: t.descricao, responsavel: t.responsavel, prioridade: t.prioridade, etiquetas: t.etiquetas || [],
        checklist: (t.checklist || []).map(i => ({ ...i, feito: false })), links: t.links || [], repeticao: t.repeticao, depende_de: null, tarefa_mae: t.tarefa_mae || null,
        inicio: desloca(t.inicio), entrega: t.entrega ? prox : null,
      })
      if (!r.error) avisar('success', `Feita. A próxima já está marcada pra ${fmtDia(prox)}.`)
    }
  }
  async function criarRapida(e) {
    e.preventDefault()
    const titulo = novo.trim()
    if (!titulo) return
    setSalvandoNovo(true)
    const r = await criar({ titulo })
    setSalvandoNovo(false)
    if (!r.error) setNovo('')
  }

  // ── Filtros ──
  const passaResp = (t) => !filtros.resp || t.responsavel === filtros.resp || t.responsavel === 'ambas'
  const passaStatus = (t) => filtros.status === 'todas' ? true : filtros.status === 'abertas' ? t.status !== 'feito' : t.status === filtros.status
  const passaPrazo = (t) => {
    if (!filtros.prazo) return true
    if (filtros.prazo === 'sem_data') return !t.entrega
    const p = prazoDe(t, hoje)
    if (filtros.prazo === 'atrasadas') return p === 'atrasada'
    if (filtros.prazo === 'hoje') return p === 'hoje' || p === 'atrasada'
    if (filtros.prazo === 'semana') return p === 'semana' || p === 'hoje' || p === 'atrasada'
    return true
  }
  const passaBusca = (t) => {
    const q = filtros.busca.trim().toLowerCase()
    if (!q) return true
    return [t.titulo, t.descricao, ...(t.etiquetas || [])].join(' ').toLowerCase().includes(q)
  }
  const todas = useMemo(() => tarefas || [], [tarefas])
  const visiveis = useMemo(() => todas.filter(t => passaResp(t) && passaPrazo(t) && passaBusca(t)), [todas, filtros, hoje]) // eslint-disable-line react-hooks/exhaustive-deps
  const abertas = todas.filter(t => t.status !== 'feito')
  const atrasadas = abertas.filter(t => prazoDe(t, hoje) === 'atrasada')
  const porId = useMemo(() => Object.fromEntries(todas.map(t => [t.id, t])), [todas])
  const filhosDe = (id) => ordenarTarefas(todas.filter(t => t.tarefa_mae === id))

  const aberta = abertaId === 'nova' ? null : porId[abertaId]
  const editorAberto = abertaId === 'nova' || Boolean(aberta)

  if (!product) return null

  return (
    <div className="and">
      <div className="adm-page-header and__head">
        <div>
          <span className="adm-eyebrow">{product.title}</span>
          <h1>Tarefas</h1>
          <p>
            {tarefas === null ? 'Carregando…' : erro ? 'Não deu pra carregar as tarefas.' : abertas.length === 0 ? 'Nenhuma tarefa aberta. Boa.' : `${abertas.length} ${abertas.length === 1 ? 'aberta' : 'abertas'}${atrasadas.length ? ` · ${atrasadas.length} ${atrasadas.length === 1 ? 'atrasada' : 'atrasadas'}` : ''}`}
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => { setNovaPrefill(null); abrir('nova') }}>+ Nova tarefa</button>
        </div>
      </div>

      {erro && <div className="and__erro">{erro}</div>}
      {feedback && <div className={`and__fb and__fb--${feedback.type}`}>{feedback.msg}</div>}

      <form className="and__rapida" onSubmit={criarRapida}>
        <input className="adm-input" value={novo} onChange={e => setNovo(e.target.value)} placeholder="Escreva uma tarefa e aperte Enter…" disabled={Boolean(erro)} />
        <button type="submit" className="adm-btn adm-btn--secondary" disabled={salvandoNovo || !novo.trim()}>Adicionar</button>
      </form>

      <div className="and__barra">
        <div className="and__visoes" role="tablist" aria-label="Forma de ver">
          {VISOES.map(v => (
            <button key={v.id} type="button" role="tab" aria-selected={visao === v.id} className={`and__visao ${visao === v.id ? 'is-active' : ''}`} onClick={() => setVisao(v.id)}>{v.label}</button>
          ))}
        </div>
        <div className="and__filtros">
          <select className="adm-input" value={filtros.resp} onChange={e => setFiltros(f => ({ ...f, resp: e.target.value }))} aria-label="Responsável">
            <option value="">Todas as responsáveis</option>
            {RESPONSAVEIS.filter(r => r.id !== 'ambas').map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          {visao === 'lista' && (
            <select className="adm-input" value={filtros.status} onChange={e => setFiltros(f => ({ ...f, status: e.target.value }))} aria-label="Status">
              <option value="abertas">Abertas</option>
              <option value="todas">Todas</option>
              {STATUS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
          {visao !== 'calendario' && (
            <select className="adm-input" value={filtros.prazo} onChange={e => setFiltros(f => ({ ...f, prazo: e.target.value }))} aria-label="Data">
              {PRAZOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          )}
          <input className="adm-input and__busca" value={filtros.busca} onChange={e => setFiltros(f => ({ ...f, busca: e.target.value }))} placeholder="Buscar…" aria-label="Buscar tarefa" />
        </div>
      </div>

      {tarefas === null ? (
        <div className="adm-empty">Carregando…</div>
      ) : visao === 'lista' ? (
        <Lista tarefas={visiveis.filter(passaStatus)} filhosDe={(id) => filhosDe(id).filter(passaStatus)} porId={porId} hoje={hoje} onAbrir={abrir} onStatus={mudarStatus} filtrandoStatus={filtros.status !== 'abertas' && filtros.status !== 'todas'} />
      ) : visao === 'quadro' ? (
        <Quadro tarefas={visiveis} porId={porId} hoje={hoje} onAbrir={abrir} onStatus={mudarStatus} />
      ) : (
        <Calendario tarefas={visiveis} mes={mes} setMes={setMes} hoje={hoje} onAbrir={abrir} onNovaNoDia={(dia) => { setNovaPrefill({ entrega: dia }); abrir('nova') }} />
      )}

      {editorAberto && (
        <TarefaEditor
          key={abertaId}
          tarefa={aberta}
          prefill={novaPrefill}
          todas={todas}
          filhos={aberta ? filhosDe(aberta.id) : []}
          porId={porId}
          quem={quem}
          onFechar={() => abrir(null)}
          onCriar={criar}
          onAtualizar={atualizar}
          onApagar={apagar}
          onStatus={mudarStatus}
          onAbrir={abrir}
        />
      )}
    </div>
  )
}

// ── Pedacinhos que as três visões compartilham ──
function Chips({ t, porId, hoje, compacto = false }) {
  const prazo = prazoDe(t, hoje)
  const dep = t.depende_de ? porId[t.depende_de] : null
  const check = t.checklist || []
  const feitosCheck = check.filter(i => i.feito).length
  return (
    <span className="and__chips">
      {t.responsavel && <span className={`and__chip and__chip--resp and__chip--resp-${t.responsavel}`}>{RESPONSAVEL_LABEL[t.responsavel]}</span>}
      {t.prioridade && t.prioridade !== 'normal' && <span className={`and__chip and__chip--prio-${t.prioridade}`}>{PRIORIDADE_LABEL[t.prioridade]}</span>}
      {t.entrega && <span className={`and__chip and__chip--data ${prazo ? `is-${prazo}` : ''}`}>{PRAZO_TEXTO[prazo] || fmtDia(t.entrega)}{prazo === 'atrasada' ? ` · ${fmtDia(t.entrega)}` : ''}</span>}
      {!compacto && (t.etiquetas || []).map(e => <span key={e} className="and__chip and__chip--tag">{e}</span>)}
      {check.length > 0 && <span className="and__chip and__chip--muted" title="Checklist">☑ {feitosCheck}/{check.length}</span>}
      {t.repeticao && <span className="and__chip and__chip--muted" title={REPETICAO_LABEL[t.repeticao]}>↻</span>}
      {dep && dep.status !== 'feito' && <span className="and__chip and__chip--espera" title={`Depende de: ${dep.titulo}`}>espera: {dep.titulo.length > 22 ? `${dep.titulo.slice(0, 22)}…` : dep.titulo}</span>}
    </span>
  )
}

function Check({ t, onStatus }) {
  const feita = t.status === 'feito'
  return (
    <button type="button" className={`and__check ${feita ? 'is-feita' : ''}`} aria-label={feita ? 'Marcar como não feita' : 'Marcar como feita'} aria-pressed={feita} onClick={(e) => { e.stopPropagation(); onStatus(t, feita ? 'a_fazer' : 'feito') }}>
      {feita && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
    </button>
  )
}

// ── Lista: agrupada por status, subtarefas por baixo da mãe ──
function Lista({ tarefas, filhosDe, porId, hoje, onAbrir, onStatus, filtrandoStatus }) {
  const principais = ordenarTarefas(tarefas.filter(t => !t.tarefa_mae || !porId[t.tarefa_mae]))
  const grupos = STATUS.map(s => ({ ...s, itens: principais.filter(t => t.status === s.id) })).filter(g => g.itens.length || (!filtrandoStatus && g.id !== 'feito'))
  if (tarefas.length === 0) return <div className="adm-empty">Nenhuma tarefa aqui. Escreva uma ali em cima pra começar.</div>

  const Linha = ({ t, sub = false }) => (
    <li className={`and__item ${sub ? 'and__item--sub' : ''} ${t.status === 'feito' ? 'is-feita' : ''}`}>
      <Check t={t} onStatus={onStatus} />
      <button type="button" className="and__item-main" onClick={() => onAbrir(t.id)}>
        <span className="and__item-titulo">{t.titulo}</span>
        <Chips t={t} porId={porId} hoje={hoje} />
      </button>
    </li>
  )

  return (
    <div className="and__lista">
      {grupos.map(g => (
        <section key={g.id} className="adm-card and__grupo">
          <header className="and__grupo-head"><h2>{g.label}</h2><span>{g.itens.length}</span></header>
          {g.itens.length === 0 ? <p className="and__grupo-vazio">Nada aqui.</p> : (
            <ul>
              {g.itens.map(t => (
                <FragmentoComFilhos key={t.id} t={t} filhos={filhosDe(t.id)} Linha={Linha} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
function FragmentoComFilhos({ t, filhos, Linha }) {
  return (
    <>
      <Linha t={t} />
      {filhos.map(f => <Linha key={f.id} t={f} sub />)}
    </>
  )
}

// ── Quadro: uma coluna por status, arrasta pra mudar ──
function Quadro({ tarefas, porId, hoje, onAbrir, onStatus }) {
  const [arrastando, setArrastando] = useState(null)
  const [sobre, setSobre] = useState(null)
  return (
    <div className="and__quadro">
      {STATUS.map(s => {
        const itens = ordenarTarefas(tarefas.filter(t => t.status === s.id))
        return (
          <section
            key={s.id}
            className={`and__coluna ${sobre === s.id ? 'is-sobre' : ''}`}
            onDragOver={(e) => { e.preventDefault(); if (sobre !== s.id) setSobre(s.id) }}
            onDragLeave={() => setSobre(null)}
            onDrop={(e) => { e.preventDefault(); setSobre(null); const t = porId[arrastando]; if (t && t.status !== s.id) onStatus(t, s.id); setArrastando(null) }}
          >
            <header className="and__coluna-head"><h2>{s.label}</h2><span>{itens.length}</span></header>
            <div className="and__coluna-body">
              {itens.length === 0 && <p className="and__coluna-vazia">Solte aqui</p>}
              {itens.map(t => (
                <article
                  key={t.id}
                  className={`and__card ${arrastando === t.id ? 'is-arrastando' : ''}`}
                  draggable
                  onDragStart={() => setArrastando(t.id)}
                  onDragEnd={() => { setArrastando(null); setSobre(null) }}
                  onClick={() => onAbrir(t.id)}
                >
                  {t.tarefa_mae && porId[t.tarefa_mae] && <span className="and__card-mae">↳ {porId[t.tarefa_mae].titulo}</span>}
                  <div className="and__card-top">
                    <Check t={t} onStatus={onStatus} />
                    <span className="and__card-titulo">{t.titulo}</span>
                  </div>
                  <Chips t={t} porId={porId} hoje={hoje} />
                </article>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

// ── Calendário do mês, pela data de entrega ──
function Calendario({ tarefas, mes, setMes, hoje, onAbrir, onNovaNoDia }) {
  const [ano, m] = mes.split('-').map(Number)
  const primeiro = `${mes}-01`
  const diasNoMes = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const dow = new Date(`${primeiro}T12:00:00Z`).getUTCDay() // 0 domingo
  const offset = (dow + 6) % 7 // semana começa na segunda
  const celulas = []
  for (let i = 0; i < offset; i++) celulas.push(null)
  for (let d = 1; d <= diasNoMes; d++) celulas.push(`${mes}-${String(d).padStart(2, '0')}`)
  while (celulas.length % 7) celulas.push(null)

  const porDia = {}
  for (const t of tarefas) if (t.entrega) (porDia[t.entrega] = porDia[t.entrega] || []).push(t)
  const semData = ordenarTarefas(tarefas.filter(t => !t.entrega && t.status !== 'feito'))
  const titulo = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${primeiro}T12:00:00Z`))
  const muda = (n) => setMes(addMeses(primeiro, n).slice(0, 7))

  return (
    <div className="and__cal">
      <div className="and__cal-head">
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => muda(-1)} aria-label="Mês anterior">‹</button>
        <h2>{titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h2>
        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => muda(1)} aria-label="Próximo mês">›</button>
        {mes !== hoje.slice(0, 7) && <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setMes(hoje.slice(0, 7))}>Hoje</button>}
      </div>
      <div className="and__cal-grade">
        {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => <div key={d} className="and__cal-dow">{d}</div>)}
        {celulas.map((dia, i) => (
          <div key={i} className={`and__cal-dia ${!dia ? 'is-vazio' : ''} ${dia === hoje ? 'is-hoje' : ''} ${dia && dia < hoje ? 'is-passado' : ''}`}>
            {dia && (
              <>
                <div className="and__cal-num">
                  <span>{Number(dia.slice(8))}</span>
                  <button type="button" className="and__cal-mais" onClick={() => onNovaNoDia(dia)} aria-label={`Nova tarefa em ${fmtDia(dia)}`}>+</button>
                </div>
                <div className="and__cal-itens">
                  {ordenarTarefas(porDia[dia] || []).map(t => (
                    <button key={t.id} type="button" className={`and__cal-item ${t.status === 'feito' ? 'is-feita' : ''} and__cal-item--${t.responsavel || 'sem'} ${t.status !== 'feito' && dia < hoje ? 'is-atrasada' : ''}`} onClick={() => onAbrir(t.id)} title={t.titulo}>
                      {t.titulo}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      {semData.length > 0 && (
        <section className="adm-card and__grupo and__cal-semdata">
          <header className="and__grupo-head"><h2>Sem data de entrega</h2><span>{semData.length}</span></header>
          <ul>
            {semData.map(t => (
              <li key={t.id} className="and__item">
                <span className="and__check and__check--fake" />
                <button type="button" className="and__item-main" onClick={() => onAbrir(t.id)}>
                  <span className="and__item-titulo">{t.titulo}</span>
                  <span className="and__chips">{t.responsavel && <span className={`and__chip and__chip--resp and__chip--resp-${t.responsavel}`}>{RESPONSAVEL_LABEL[t.responsavel]}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// ── Editor: a tarefa inteira, numa gaveta à direita ──
const VAZIA = { titulo: '', descricao: '', responsavel: '', status: 'a_fazer', prioridade: 'normal', inicio: '', entrega: '', etiquetas: [], checklist: [], links: [], tarefa_mae: null, depende_de: null, repeticao: '' }

function TarefaEditor({ tarefa, prefill, todas, filhos, porId, quem, onFechar, onCriar, onAtualizar, onApagar, onStatus, onAbrir }) {
  const nova = !tarefa
  const [f, setF] = useState(() => ({ ...VAZIA, ...(tarefa || {}), ...(prefill || {}), inicio: tarefa?.inicio || prefill?.inicio || '', entrega: tarefa?.entrega || prefill?.entrega || '' }))
  const [salvando, setSalvando] = useState(false)
  const [etiqueta, setEtiqueta] = useState('')
  const [novoItem, setNovoItem] = useState('')
  const [novoLink, setNovoLink] = useState({ rotulo: '', url: '' })
  const [novaSub, setNovaSub] = useState('')
  const [comentarios, setComentarios] = useState(nova ? [] : null)
  const [comentario, setComentario] = useState('')
  const [confirmaApagar, setConfirmaApagar] = useState(false)
  const [erro, setErro] = useState(null)

  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const mudou = useMemo(() => {
    if (nova) return true
    const chaves = Object.keys(VAZIA)
    return chaves.some(k => JSON.stringify(f[k] ?? (k === 'inicio' || k === 'entrega' ? '' : null)) !== JSON.stringify(tarefa[k] ?? (k === 'inicio' || k === 'entrega' ? '' : null)))
  }, [f, tarefa, nova])

  useEffect(() => {
    if (nova) return
    supabase.from('tarefa_comentarios').select('*').eq('tarefa_id', tarefa.id).order('created_at').then(({ data }) => setComentarios(data || []))
  }, [tarefa?.id, nova])

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onFechar])

  async function salvar(e) {
    e?.preventDefault()
    setErro(null)
    const titulo = f.titulo.trim()
    if (!titulo) { setErro('Dê um título pra tarefa.'); return }
    setSalvando(true)
    const campos = {
      titulo, descricao: f.descricao || '', responsavel: f.responsavel || '', status: f.status, prioridade: f.prioridade,
      inicio: f.inicio || null, entrega: f.entrega || null, etiquetas: f.etiquetas || [], checklist: f.checklist || [], links: f.links || [],
      tarefa_mae: f.tarefa_mae || null, depende_de: f.depende_de || null, repeticao: f.repeticao || '',
    }
    if (!nova && f.status === 'feito' && tarefa.status !== 'feito') campos.concluida_em = new Date().toISOString()
    if (!nova && f.status !== 'feito' && tarefa.status === 'feito') campos.concluida_em = null
    const out = nova ? await onCriar(campos) : await onAtualizar(tarefa.id, campos)
    setSalvando(false)
    if (out.error) { setErro(out.error.message); return }
    if (nova) onAbrir(out.data.id)
  }

  function addEtiqueta() {
    const e = etiqueta.trim().replace(/,$/, '')
    if (!e) return
    if (!(f.etiquetas || []).includes(e)) set('etiquetas', [...(f.etiquetas || []), e])
    setEtiqueta('')
  }
  function addItem() {
    const t = novoItem.trim(); if (!t) return
    set('checklist', [...(f.checklist || []), { texto: t, feito: false }]); setNovoItem('')
  }
  function addLink() {
    const url = novoLink.url.trim(); if (!url) return
    set('links', [...(f.links || []), { rotulo: novoLink.rotulo.trim() || url.replace(/^https?:\/\//, '').slice(0, 40), url: /^https?:\/\//.test(url) ? url : `https://${url}` }])
    setNovoLink({ rotulo: '', url: '' })
  }
  async function addSub(e) {
    e.preventDefault()
    const t = novaSub.trim(); if (!t || nova) return
    const r = await onCriar({ titulo: t, tarefa_mae: tarefa.id, responsavel: f.responsavel || '', entrega: f.entrega || null })
    if (!r.error) setNovaSub('')
  }
  async function addComentario(e) {
    e.preventDefault()
    const texto = comentario.trim(); if (!texto || nova) return
    const { data, error } = await supabase.from('tarefa_comentarios').insert({ tarefa_id: tarefa.id, texto, autor: quem }).select().single()
    if (error) { setErro(error.message); return }
    setComentarios(c => [...(c || []), data]); setComentario('')
  }
  async function apagarComentario(id) {
    const { error } = await supabase.from('tarefa_comentarios').delete().eq('id', id)
    if (!error) setComentarios(c => c.filter(x => x.id !== id))
  }

  const outras = todas.filter(t => t.id !== tarefa?.id && !t.tarefa_mae)
  const mae = f.tarefa_mae ? porId[f.tarefa_mae] : null

  return (
    <div className="and__overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar() }}>
      <aside className="and__drawer" role="dialog" aria-label={nova ? 'Nova tarefa' : 'Tarefa'}>
        <form onSubmit={salvar} className="and__drawer-form">
          <header className="and__drawer-head">
            <span className="adm-eyebrow">{nova ? 'Nova tarefa' : mae ? <>Subtarefa de <button type="button" className="and__link" onClick={() => onAbrir(mae.id)}>{mae.titulo}</button></> : 'Tarefa'}</span>
            <button type="button" className="and__fechar" onClick={onFechar} aria-label="Fechar">×</button>
          </header>

          <input className="adm-input and__titulo-input" value={f.titulo} onChange={e => set('titulo', e.target.value)} placeholder="O que precisa ser feito?" autoFocus={nova} />

          <div className="and__grid">
            <label>Status
              <select className="adm-input" value={f.status} onChange={e => set('status', e.target.value)}>
                {STATUS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label>Responsável
              <select className="adm-input" value={f.responsavel} onChange={e => set('responsavel', e.target.value)}>
                <option value="">Sem responsável</option>
                {RESPONSAVEIS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <label>Prioridade
              <select className="adm-input" value={f.prioridade} onChange={e => set('prioridade', e.target.value)}>
                {PRIORIDADES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </label>
            <label>Repete
              <select className="adm-input" value={f.repeticao} onChange={e => set('repeticao', e.target.value)}>
                {REPETICOES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <label>Começa em
              <input type="date" className="adm-input" value={f.inicio} onChange={e => set('inicio', e.target.value)} />
            </label>
            <label>Entrega
              <input type="date" className="adm-input" value={f.entrega} onChange={e => set('entrega', e.target.value)} />
            </label>
          </div>
          {f.repeticao && !f.entrega && !f.inicio && <p className="and__dica">Pra repetir, a tarefa precisa de uma data de entrega (ou de início).</p>}

          <label className="and__campo">Descrição
            <textarea className="adm-input" rows={3} value={f.descricao} onChange={e => set('descricao', e.target.value)} placeholder="Contexto, o que precisa sair, o que já foi combinado…" />
          </label>

          <div className="and__grid and__grid--2">
            <label>Depende de
              <select className="adm-input" value={f.depende_de || ''} onChange={e => set('depende_de', e.target.value || null)}>
                <option value="">Nenhuma tarefa</option>
                {outras.map(t => <option key={t.id} value={t.id}>{t.titulo}{t.status === 'feito' ? ' (feita)' : ''}</option>)}
              </select>
            </label>
            <label>Subtarefa de
              <select className="adm-input" value={f.tarefa_mae || ''} onChange={e => set('tarefa_mae', e.target.value || null)} disabled={filhos.length > 0}>
                <option value="">Nenhuma (tarefa principal)</option>
                {outras.map(t => <option key={t.id} value={t.id}>{t.titulo}</option>)}
              </select>
            </label>
          </div>

          <div className="and__campo">
            <span className="and__rotulo">Etiquetas</span>
            <div className="and__tags">
              {(f.etiquetas || []).map(e => <span key={e} className="and__chip and__chip--tag">{e}<button type="button" onClick={() => set('etiquetas', f.etiquetas.filter(x => x !== e))} aria-label={`Tirar ${e}`}>×</button></span>)}
              <input className="adm-input and__tag-input" value={etiqueta} onChange={e => setEtiqueta(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addEtiqueta() } }} onBlur={addEtiqueta} placeholder="+ etiqueta" />
            </div>
          </div>

          <div className="and__campo">
            <span className="and__rotulo">Checklist {f.checklist?.length ? <small>{f.checklist.filter(i => i.feito).length}/{f.checklist.length}</small> : null}</span>
            <ul className="and__checklist">
              {(f.checklist || []).map((i, idx) => (
                <li key={idx} className={i.feito ? 'is-feito' : ''}>
                  <input type="checkbox" checked={Boolean(i.feito)} onChange={e => set('checklist', f.checklist.map((x, j) => (j === idx ? { ...x, feito: e.target.checked } : x)))} />
                  <input className="and__checklist-texto" value={i.texto} onChange={e => set('checklist', f.checklist.map((x, j) => (j === idx ? { ...x, texto: e.target.value } : x)))} />
                  <button type="button" onClick={() => set('checklist', f.checklist.filter((_, j) => j !== idx))} aria-label="Tirar item">×</button>
                </li>
              ))}
              <li className="and__checklist-novo">
                <input className="adm-input" value={novoItem} onChange={e => setNovoItem(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addItem() } }} placeholder="+ item" />
              </li>
            </ul>
          </div>

          <div className="and__campo">
            <span className="and__rotulo">Links <small>Drive, anúncio, página, qualquer coisa</small></span>
            <ul className="and__links">
              {(f.links || []).map((l, idx) => (
                <li key={idx}><a href={l.url} target="_blank" rel="noreferrer">{l.rotulo || l.url}</a><button type="button" onClick={() => set('links', f.links.filter((_, j) => j !== idx))} aria-label="Tirar link">×</button></li>
              ))}
            </ul>
            <div className="and__link-novo">
              <input className="adm-input" value={novoLink.rotulo} onChange={e => setNovoLink(l => ({ ...l, rotulo: e.target.value }))} placeholder="Nome" />
              <input className="adm-input" value={novoLink.url} onChange={e => setNovoLink(l => ({ ...l, url: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLink() } }} placeholder="https://…" />
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={addLink}>Juntar</button>
            </div>
          </div>

          <div className="and__drawer-acoes">
            <button type="submit" className="adm-btn adm-btn--primary" disabled={salvando || !mudou}>{salvando ? 'Salvando…' : nova ? 'Criar tarefa' : 'Salvar'}</button>
            {!nova && f.status !== 'feito' && <button type="button" className="adm-btn adm-btn--secondary" onClick={() => { onStatus(tarefa, 'feito'); onFechar() }}>Marcar feita</button>}
            {!nova && (confirmaApagar
              ? <span className="and__confirma">Apagar de vez{filhos.length ? ' (e as subtarefas)' : ''}? <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => onApagar(tarefa.id)}>Sim, apagar</button> <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setConfirmaApagar(false)}>Não</button></span>
              : <button type="button" className="adm-btn adm-btn--ghost and__apagar" onClick={() => setConfirmaApagar(true)}>Apagar</button>)}
          </div>
          {erro && <p className="and__erro and__erro--inline">{erro}</p>}
        </form>

        {!nova && (
          <>
            {!mae && (
              <section className="and__drawer-sec">
                <h3>Subtarefas {filhos.length ? <small>{filhos.filter(x => x.status === 'feito').length}/{filhos.length}</small> : null}</h3>
                <ul className="and__subs">
                  {filhos.map(s => (
                    <li key={s.id} className={s.status === 'feito' ? 'is-feita' : ''}>
                      <Check t={s} onStatus={onStatus} />
                      <button type="button" className="and__link and__sub-titulo" onClick={() => onAbrir(s.id)}>{s.titulo}</button>
                      {s.entrega && <span className="and__chip and__chip--data">{fmtDia(s.entrega)}</span>}
                    </li>
                  ))}
                </ul>
                <form onSubmit={addSub} className="and__sub-nova">
                  <input className="adm-input" value={novaSub} onChange={e => setNovaSub(e.target.value)} placeholder="+ subtarefa" />
                </form>
              </section>
            )}

            <section className="and__drawer-sec">
              <h3>Comentários</h3>
              {comentarios === null ? <p className="and__dica">Carregando…</p> : comentarios.length === 0 ? <p className="and__dica">Nenhum comentário ainda.</p> : (
                <ul className="and__comentarios">
                  {comentarios.map(c => (
                    <li key={c.id}>
                      <div className="and__comentario-head"><strong>{c.autor || 'Alguém'}</strong><time>{fmtDataHora(c.created_at)}</time><button type="button" onClick={() => apagarComentario(c.id)} aria-label="Apagar comentário">×</button></div>
                      <p>{c.texto}</p>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={addComentario} className="and__comentario-novo">
                <textarea className="adm-input" rows={2} value={comentario} onChange={e => setComentario(e.target.value)} placeholder="Escreva um comentário…" onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addComentario(e) }} />
                <button type="submit" className="adm-btn adm-btn--secondary adm-btn--sm" disabled={!comentario.trim()}>Comentar</button>
              </form>
            </section>

            <footer className="and__drawer-foot">
              Criada {tarefa.criada_por ? `por ${tarefa.criada_por} ` : ''}em {fmtDiaSemana(tarefa.created_at.slice(0, 10))}{tarefa.concluida_em ? ` · feita em ${fmtDataHora(tarefa.concluida_em)}` : ''}
            </footer>
          </>
        )}
      </aside>
    </div>
  )
}
