import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { AdminEmBreve } from './AdminProductHub'
import { acervoAdmin } from '../../lib/acervoAdminApi'
import AdminAnuncios from './AdminAnuncios'
import './AdminMetricas.css'

const brl = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0)
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')}%` : '—')
const fmtHora = (iso) => (iso ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '')
const diaISO = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const SECOES = { hero: 'Topo', 'o-que-encontra': 'O que você vai encontrar', 'como-funciona': 'Como funciona', espiadinha: 'Espiadinha', preco: 'Preço', 'pra-quem': 'Pra quem é', '30-dias': 'Daqui a 30 dias', 'quem-faz': 'Quem faz', faq: 'FAQ' }
const STATUS = { paid: 'Paga', waiting_payment: 'Pix pendente', refused: 'Recusada', refunded: 'Reembolsada', chargedback: 'Chargeback', refund_requested: 'Pedido de reembolso', canceled: 'Cancelada' }

const DIMENSOES = { canal: 'Canal', origem: 'Origem', campanha: 'Campanha', conjunto: 'Meio ou conjunto', anuncio: 'Anúncio ou perfil', posicionamento: 'Detalhe ou posicionamento' }

const PERIODOS = [
  { label: 'Hoje', dias: 0 },
  { label: '7 dias', dias: 7 },
  { label: '30 dias', dias: 30 },
  { label: '90 dias', dias: 90 },
]

export default function AdminMetricas() {
  const { session } = useAuth()
  const [dias, setDias] = useState(30)
  const [intervalo, setIntervalo] = useState({ de: '', ate: '' })
  const [dimensao, setDimensao] = useState('canal')
  const [m, setM] = useState(null)
  const [erro, setErro] = useState(null)
  const [carregando, setCarregando] = useState(false)

  const periodo = useMemo(() => {
    if (dias === 'custom') {
      if (!intervalo.de || !intervalo.ate) return null
      return { de: intervalo.de, ate: intervalo.ate }
    }
    const ate = new Date()
    const de = new Date(ate.getTime() - dias * 864e5)
    return { de: diaISO(de), ate: diaISO(ate) }
  }, [dias, intervalo])

  useEffect(() => {
    if (!session || !periodo) return
    let vivo = true
    Promise.resolve().then(() => { if (vivo) setCarregando(true) })
    acervoAdmin(session, 'metricas', periodo).then(out => {
      if (!vivo) return
      setCarregando(false)
      if (out.error) setErro(out.error)
      else { setErro(null); setM(out) }
    })
    return () => { vivo = false }
  }, [session, periodo])

  const r = m?.resumo
  const maxLeitura = Math.max(1, ...(m?.leitura || []).map(l => l.visitantes))

  return (
    <div className="adm-metricas">
      <div className="adm-page-header">
        <div>
          <span className="adm-eyebrow">Acervo de Anúncios</span>
          <h1>Métricas da página</h1>
          <p>Visitas, cliques e vendas por versão e por origem. As vendas vêm da Cakto; o resto, da própria página.</p>
        </div>
        <div className="adm-metricas__periodos">
          {PERIODOS.map(p => <button key={p.dias} type="button" className={`adm-btn adm-btn--sm ${dias === p.dias ? 'adm-btn--primary' : 'adm-btn--secondary'}`} onClick={() => setDias(p.dias)}>{p.label}</button>)}
          <button type="button" className={`adm-btn adm-btn--sm ${dias === 'custom' ? 'adm-btn--primary' : 'adm-btn--secondary'}`} onClick={() => setDias('custom')}>Personalizado</button>
          {dias === 'custom' && (
            <span className="adm-metricas__datas">
              <input type="date" className="adm-input" value={intervalo.de} max={intervalo.ate || undefined} onChange={e => setIntervalo(i => ({ ...i, de: e.target.value }))} aria-label="De" />
              <span>até</span>
              <input type="date" className="adm-input" value={intervalo.ate} min={intervalo.de || undefined} onChange={e => setIntervalo(i => ({ ...i, ate: e.target.value }))} aria-label="Até" />
            </span>
          )}
        </div>
      </div>

      {erro && <div className="adm-card adm-metricas__erro">{erro}</div>}
      {!m && !erro && <div className="adm-empty">{carregando ? 'Carregando…' : ''}</div>}

      {m && (
        <>
          <div className={`adm-metricas__cards ${carregando ? 'is-busy' : ''}`}>
            <Card n={r.visitantes} rotulo="Visitantes" sub={`${r.visitas} visitas`} />
            <Card n={r.chegaram_no_preco} rotulo="Chegaram no preço" sub={pct(r.chegaram_no_preco, r.visitantes) + ' dos visitantes'} />
            <Card n={r.clicaram_comprar} rotulo="Clicaram em comprar" sub={pct(r.clicaram_comprar, r.visitantes) + ' dos visitantes'} />
            <Card n={r.abriram_checkout ?? 0} rotulo="Abriram o checkout" sub={r.clicaram_comprar ? pct(r.abriram_checkout || 0, r.clicaram_comprar) + ' dos cliques' : 'segundo a Cakto'} />
            <Card n={r.vendas} rotulo="Vendas aprovadas" sub={pct(r.vendas, r.visitantes) + ' de conversão'} destaque />
            <Card n={brl(r.receita)} rotulo="Receita" sub={r.vendas ? `${brl(r.receita / r.vendas)} por venda · ${r.com_bump || 0} levaram o order bump` : ''} />
            <Card n={r.pendentes} rotulo="Pix pendentes" sub={`${r.abandonos} abandonos de checkout`} />
          </div>

          <section className="adm-card adm-metricas__bloco">
            <div className="adm-card__header"><h2>Funil por versão</h2><span className="adm-metricas__dica">Teste A/B: compare a conversão. Diferença pequena com poucas vendas ainda é inconclusiva.</span></div>
            <div className="adm-card__body adm-metricas__scroll">
              {m.porVersao.length === 0 ? <p className="adm-metricas__vazio">Sem eventos no período. Assim que a página receber visitas, o funil aparece aqui.</p> : (
                <table className="adm-metricas__tabela">
                  <thead><tr><th>Versão</th><th>Visitantes</th><th>Chegaram no preço</th><th>Clicaram em comprar</th><th>Abriram o checkout</th><th>Vendas</th><th>Conversão</th><th>Receita</th></tr></thead>
                  <tbody>
                    {m.porVersao.map(v => (
                      <tr key={v.variante}>
                        <td className="is-cheio"><strong>Versão {v.variante}</strong></td>
                        <td data-rotulo="Visitantes">{v.visitantes}</td>
                        <td data-rotulo="Chegaram no preço">{v.chegaram_no_preco} <small>{pct(v.chegaram_no_preco, v.visitantes)}</small></td>
                        <td data-rotulo="Clicaram em comprar">{v.clicaram_comprar} <small>{pct(v.clicaram_comprar, v.visitantes)}</small></td>
                        <td data-rotulo="Abriram o checkout">{v.abriram_checkout ?? 0} <small>{pct(v.abriram_checkout || 0, v.clicaram_comprar)}</small></td>
                        <td data-rotulo="Vendas">{v.vendas}</td>
                        <td data-rotulo="Conversão"><strong>{pct(v.vendas, v.visitantes)}</strong></td>
                        <td data-rotulo="Receita">{brl(v.receita)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <AdminAnuncios session={session} periodo={periodo} />

          <div className="adm-metricas__duas">
            <section className="adm-card adm-metricas__bloco">
              <div className="adm-card__header"><h2>Até onde as pessoas leem</h2></div>
              <div className="adm-card__body">
                <ul className="adm-metricas__leitura">
                  {m.leitura.map(l => (
                    <li key={l.secao}>
                      <span>{SECOES[l.secao] || l.secao}</span>
                      <i style={{ width: `${(100 * l.visitantes) / maxLeitura}%` }} />
                      <b>{l.visitantes}</b>
                    </li>
                  ))}
                </ul>
                <p className="adm-metricas__vazio">Visitantes únicos que viram cada seção. {r.espiadinhas} aberturas da espiadinha no período.</p>
              </div>
            </section>

            <section className="adm-card adm-metricas__bloco">
              <div className="adm-card__header"><h2>Dispositivo</h2></div>
              <div className="adm-card__body">
                <ul className="adm-metricas__leitura">
                  {Object.entries(m.porDispositivo).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                    <li key={k}><span>{k}</span><i style={{ width: `${(100 * n) / Math.max(1, r.visitas)}%` }} /><b>{n}</b></li>
                  ))}
                </ul>
                {!Object.keys(m.porDispositivo).length && <p className="adm-metricas__vazio">Sem visitas no período.</p>}
              </div>
            </section>
          </div>

          <section className="adm-card adm-metricas__bloco">
            <div className="adm-card__header">
              <h2>Por {DIMENSOES[dimensao].toLowerCase()}</h2>
              <div className="adm-metricas__dims">
                {Object.entries(DIMENSOES).map(([k, rotulo]) => <button key={k} type="button" className={`adm-btn adm-btn--sm ${dimensao === k ? 'adm-btn--primary' : 'adm-btn--secondary'}`} onClick={() => setDimensao(k)}>{rotulo}</button>)}
              </div>
            </div>
            <div className="adm-card__body adm-metricas__scroll">
              {(() => {
                const linhas = (m.porDimensao && m.porDimensao[dimensao]) || m.porOrigem
                return linhas.length === 0 ? <p className="adm-metricas__vazio">Nada ainda nessa visão.</p> : (
                  <table className="adm-metricas__tabela">
                    <thead><tr><th>{DIMENSOES[dimensao]}</th><th>Visitas</th><th>Visitantes</th><th>Vendas</th><th>Conversão</th><th>Receita</th></tr></thead>
                    <tbody>
                      {linhas.map(o => (
                        <tr key={o.origem}><td className="is-cheio">{o.origem}</td><td data-rotulo="Visitas">{o.visitas}</td><td data-rotulo="Visitantes">{o.visitantes ?? '—'}</td><td data-rotulo="Vendas">{o.vendas}</td><td data-rotulo="Conversão">{pct(o.vendas, o.visitantes || o.visitas)}</td><td data-rotulo="Receita">{brl(o.receita)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )
              })()}
              <p className="adm-metricas__dica">Canal: anúncio da Meta, orgânico ou link com UTM própria. Meio ou conjunto: no orgânico é onde o link saiu (stories, bio, direct); no anúncio é o conjunto. Criativo ou anúncio: a peça. Posicionamento só a Meta preenche. Conversão = vendas sobre visitantes.</p>
            </div>
          </section>

          <section className="adm-card adm-metricas__bloco">
            <div className="adm-card__header"><h2>Vendas e pedidos</h2><span className="adm-metricas__dica">Tudo que a Cakto mandou no período, com a jornada de quem passou pela página.</span></div>
            <div className="adm-card__body adm-metricas__scroll">
              {m.vendas.length === 0 ? <p className="adm-metricas__vazio">Nenhum pedido no período. Eles entram aqui assim que a Cakto avisar pelo webhook.</p> : (
                <table className="adm-metricas__tabela adm-metricas__vendas">
                  <thead><tr><th>Quando</th><th>Status</th><th>Valor</th><th>Quem</th><th>Versão</th><th>Origem</th><th>Jornada</th><th>Meta</th></tr></thead>
                  <tbody>
                    {m.vendas.map(v => (
                      <tr key={v.pedido_id} className={`is-${v.status}`}>
                        <td data-rotulo="Quando">{fmtHora(v.criado_em)}</td>
                        <td data-rotulo="Status"><span className={`adm-metricas__st adm-metricas__st--${v.status}`}>{STATUS[v.status] || v.status}</span></td>
                        <td data-rotulo="Valor">{brl(v.valor)}<small>{v.metodo}</small></td>
                        <td data-rotulo="Quem" className="is-cheio">{v.nome || '—'}<small>{v.cidade ? `${v.cidade}/${v.estado}` : v.email}</small></td>
                        <td data-rotulo="Versão">{v.variante || '—'}</td>
                        <td data-rotulo="Origem" className="is-cheio">{v.utm_source || '—'}<small>{[v.utm_campaign, v.utm_content].filter(Boolean).join(' · ')}</small></td>
                        <td data-rotulo="Jornada">{v.jornada ? <>{v.jornada.visitas} visita{v.jornada.visitas === 1 ? '' : 's'}<small>primeira em {fmtHora(v.jornada.primeira_visita)}</small></> : <small>sem visita ligada</small>}</td>
                        <td data-rotulo="Meta"><small>{v.fbc ? 'fbc' : ''} {v.fbp ? 'fbp' : ''}{!v.fbc && !v.fbp ? '—' : ''}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function Card({ n, rotulo, sub, destaque }) {
  return (
    <div className={`adm-metricas__card ${destaque ? 'is-destaque' : ''}`}>
      <strong>{n}</strong>
      <span>{rotulo}</span>
      {sub && <small>{sub}</small>}
    </div>
  )
}

// Aba Métricas do produto: por enquanto só o Acervo tem números; os outros avisam que vem
export function AdminProductMetricas() {
  const { slug } = useParams()
  return slug === 'acervo' ? <AdminMetricas /> : <AdminEmBreve secao="metricas" />
}
