import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { PRODUCTS } from '../../lib/adminProducts'
import { TIPO_MUDANCA, TIPOS_MANUAIS, diaDe, rotuloDoDia, fmtHora, hojeISO, semMigracao, AVISO_MIGRACAO, nomeDe } from '../../lib/andamento'
import './AdminAndamento.css'

const ORIGENS = [
  { id: '', label: 'Tudo' },
  { id: 'automatico', label: 'Só o automático' },
  { id: 'manual', label: 'Só o registrado na mão' },
]

// Alterações: a linha do tempo do produto. O que entra sozinho (venda, anúncio novo, preço,
// checkout, status de versão) e o que a equipe registra com um clique (campanha, decisão, observação).
export default function AdminAlteracoes() {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  const { profile, session } = useAuth()
  const hoje = hojeISO()

  const [itens, setItens] = useState(null)
  const [erro, setErro] = useState(null)
  const [filtro, setFiltro] = useState({ origem: '', tipo: '' })
  const [nova, setNova] = useState({ tipo: 'campanha', o_que_mudou: '', por_que: '' })
  const [salvando, setSalvando] = useState(false)
  const [fb, setFb] = useState(null)

  const load = useCallback(async () => {
    setItens(null)
    const { data, error } = await supabase.from('acervo_mudancas').select('*').eq('produto', slug).order('created_at', { ascending: false }).limit(400)
    if (error) { setErro(semMigracao(error) ? AVISO_MIGRACAO : error.message); setItens([]); return }
    setErro(null)
    setItens(data || [])
  }, [slug])
  useEffect(() => { Promise.resolve().then(load) }, [load])

  async function registrar(e) {
    e.preventDefault()
    const texto = nova.o_que_mudou.trim()
    if (!texto) return
    setSalvando(true)
    const { data, error } = await supabase.from('acervo_mudancas').insert({ produto: slug, origem: 'manual', tipo: nova.tipo, o_que_mudou: texto, por_que: nova.por_que.trim(), quem: nomeDe(profile, session) }).select().single()
    setSalvando(false)
    if (error) { setFb({ type: 'error', msg: error.message }); return }
    setItens(l => [data, ...(l || [])])
    setNova(n => ({ ...n, o_que_mudou: '', por_que: '' }))
    setFb({ type: 'success', msg: 'Registrado.' }); setTimeout(() => setFb(null), 2500)
  }
  async function apagar(m) {
    if (!window.confirm('Apagar este registro?')) return
    const { error } = await supabase.from('acervo_mudancas').delete().eq('id', m.id)
    if (error) { setFb({ type: 'error', msg: error.message }); return }
    setItens(l => l.filter(x => x.id !== m.id))
  }

  const tiposPresentes = useMemo(() => [...new Set((itens || []).map(m => m.tipo || ''))], [itens])
  const visiveis = (itens || []).filter(m => (!filtro.origem || (m.origem || 'manual') === filtro.origem) && (filtro.tipo === '' || (m.tipo || '') === filtro.tipo))
  const porDia = useMemo(() => {
    const g = []
    for (const m of visiveis) {
      const d = diaDe(m.created_at)
      if (!g.length || g[g.length - 1].dia !== d) g.push({ dia: d, itens: [] })
      g[g.length - 1].itens.push(m)
    }
    return g
  }, [visiveis])

  if (!product) return null
  const automaticas = (itens || []).filter(m => m.origem === 'automatico').length

  return (
    <div className="and">
      <div className="adm-page-header">
        <div>
          <span className="adm-eyebrow">{product.title}</span>
          <h1>Alterações</h1>
          <p>O que mudou e quando. Venda, anúncio novo, preço, checkout e status de versão entram sozinhos; campanha, decisão e observação você registra aqui com um clique. Quando as vendas subirem ou caírem, é aqui que você olha o que foi mexido naquela semana.</p>
        </div>
      </div>

      {erro && <div className="and__erro">{erro}</div>}

      <section className="adm-card and__registrar">
        <form onSubmit={registrar}>
          <select className="adm-input" value={nova.tipo} onChange={e => setNova(n => ({ ...n, tipo: e.target.value }))} aria-label="Tipo">
            {TIPOS_MANUAIS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <input className="adm-input" value={nova.o_que_mudou} onChange={e => setNova(n => ({ ...n, o_que_mudou: e.target.value }))} placeholder={nova.tipo === 'campanha' ? 'Ex.: Subiu a campanha de dezembro com 3 criativos' : nova.tipo === 'decisao' ? 'Ex.: Decidimos manter a versão 2 até o fim do mês' : 'O que aconteceu'} disabled={Boolean(erro)} />
          <input className="adm-input" value={nova.por_que} onChange={e => setNova(n => ({ ...n, por_que: e.target.value }))} placeholder="Por quê (opcional)" disabled={Boolean(erro)} />
          <button type="submit" className="adm-btn adm-btn--primary" disabled={salvando || !nova.o_que_mudou.trim()}>Registrar</button>
        </form>
        {fb && <p className={`and__fb and__fb--${fb.type}`}>{fb.msg}</p>}
      </section>

      <div className="and__barra">
        <div className="and__visoes" role="tablist" aria-label="Origem">
          {ORIGENS.map(o => <button key={o.id} type="button" role="tab" aria-selected={filtro.origem === o.id} className={`and__visao ${filtro.origem === o.id ? 'is-active' : ''}`} onClick={() => setFiltro(f => ({ ...f, origem: o.id }))}>{o.label}</button>)}
        </div>
        <div className="and__filtros">
          <select className="adm-input" value={filtro.tipo} onChange={e => setFiltro(f => ({ ...f, tipo: e.target.value }))} aria-label="Tipo de alteração">
            <option value="">Todos os tipos</option>
            {tiposPresentes.filter(t => t !== '').map(t => <option key={t} value={t}>{TIPO_MUDANCA[t] || t}</option>)}
          </select>
          <span className="and__contagem">{itens === null ? '…' : `${itens.length} ${itens.length === 1 ? 'registro' : 'registros'} · ${automaticas} ${automaticas === 1 ? 'automático' : 'automáticos'}`}</span>
        </div>
      </div>

      {itens === null ? <div className="adm-empty">Carregando…</div> : visiveis.length === 0 ? (
        <div className="adm-empty">{itens.length === 0 ? 'Nada registrado ainda. A primeira venda, o próximo anúncio cadastrado ou uma mudança de preço aparecem aqui sozinhos.' : 'Nada com esse filtro.'}</div>
      ) : (
        <div className="and__timeline">
          {porDia.map(g => (
            <section key={g.dia} className="and__dia">
              <h2 className="and__dia-rotulo">{rotuloDoDia(g.dia, hoje)}</h2>
              <ul>
                {g.itens.map(m => (
                  <li key={m.id} className={`and__mud and__mud--${m.origem || 'manual'}`}>
                    <time>{fmtHora(m.created_at)}</time>
                    <span className={`and__tipo and__tipo--${m.tipo || 'outro'}`}>{TIPO_MUDANCA[m.tipo || ''] || m.tipo}</span>
                    <div className="and__mud-texto">
                      <strong>{m.o_que_mudou}</strong>
                      {(m.antes || m.depois) && m.tipo !== 'venda' && m.tipo !== 'reembolso' && <span className="and__antes-depois"><s>{m.antes || 'vazio'}</s> → <b>{m.depois || 'vazio'}</b></span>}
                      {m.por_que && <span className="and__porque">{m.por_que}</span>}
                      <small>{m.origem === 'automatico' ? 'automático' : 'na mão'}{m.quem ? ` · ${m.quem}` : ''}{m.versao ? ` · versão ${m.versao}` : ''}</small>
                    </div>
                    {m.origem !== 'automatico' && <button type="button" className="and__mud-apagar" onClick={() => apagar(m)} aria-label="Apagar registro">×</button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
