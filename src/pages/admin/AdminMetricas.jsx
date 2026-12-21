import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { AdminEmBreve } from './AdminProductHub'
import { acervoAdmin } from '../../lib/acervoAdminApi'
import AdminAnuncios from './AdminAnuncios'
import { Area, Barras, Eixo, Rosca, Delta, Segmentado } from './Graficos'
import { caminho } from '../../lib/curva'
import './AdminMetricas.css'

import { brl, inteiro, pct, fmtDia } from '../../lib/formato'

const fmtHora = (iso) => (iso ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '')
const diaISO = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const SECOES = { hero: 'Topo', 'o-que-encontra': 'O que você vai encontrar', 'como-funciona': 'Como funciona', espiadinha: 'Espiadinha', preco: 'Preço', 'pra-quem': 'Pra quem é', '30-dias': 'Daqui a 30 dias', 'quem-faz': 'Quem faz', faq: 'FAQ' }
const STATUS = { paid: 'Paga', waiting_payment: 'Pix pendente', refused: 'Recusada', refunded: 'Reembolsada', chargedback: 'Chargeback', refund_requested: 'Pedido de reembolso', canceled: 'Cancelada' }
const DIMENSOES = [
  { valor: 'canal', rotulo: 'Canal' }, { valor: 'origem', rotulo: 'Origem' }, { valor: 'campanha', rotulo: 'Campanha' },
  { valor: 'conjunto', rotulo: 'Conjunto' }, { valor: 'anuncio', rotulo: 'Anúncio' }, { valor: 'posicionamento', rotulo: 'Posicionamento' },
]
const PERIODOS = [{ valor: 0, rotulo: 'Hoje' }, { valor: 7, rotulo: '7 dias' }, { valor: 30, rotulo: '30 dias' }, { valor: 90, rotulo: '90 dias' }, { valor: 'custom', rotulo: 'Datas' }]
const DISPOSITIVO_COR = { celular: 'var(--a-teal)', computador: 'var(--a-accent)', tablet: '#8A7A6E' }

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

  const r = m?.resumo, a = m?.anterior
  const porDia = m?.porDia || []
  const rotulosDia = porDia.map(d => fmtDia(d.dia))
  const rotuloPeriodo = dias === 0 ? 'hoje' : dias === 'custom' ? 'no período' : `nos últimos ${dias} dias`

  return (
    <div className={`mt ${carregando ? 'is-busy' : ''}`}>
      <header className="mt__topo">
        <div>
          <span className="adm-eyebrow">Acervo de Anúncios</span>
          <h1>Métricas</h1>
          <p>Como a página de vendas está indo. As vendas vêm da Cakto; o resto, da própria página.</p>
        </div>
        <div className="mt__periodo">
          <Segmentado opcoes={PERIODOS} valor={dias} onChange={setDias} />
          {dias === 'custom' && (
            <span className="mt__datas">
              <input type="date" className="adm-input" value={intervalo.de} max={intervalo.ate || undefined} onChange={e => setIntervalo(i => ({ ...i, de: e.target.value }))} aria-label="De" />
              <span>até</span>
              <input type="date" className="adm-input" value={intervalo.ate} min={intervalo.de || undefined} onChange={e => setIntervalo(i => ({ ...i, ate: e.target.value }))} aria-label="Até" />
            </span>
          )}
        </div>
      </header>

      {erro && <div className="mt__card mt__erro">{erro}</div>}
      {!m && !erro && <div className="mt__esqueleto" aria-hidden="true"><i /><i /><i /></div>}

      {m && (
        <>
          {/* Resumo: o número grande e a curva do período */}
          <section className="mt__card mt__hero mt__anim" style={{ '--i': 0 }}>
            <div className="mt__hero-topo">
              <div className="mt__hero-numero">
                <span className="mt__rotulo">Receita {rotuloPeriodo}</span>
                <strong>{brl(r.receita)}</strong>
                <div className="mt__hero-sub">
                  <Delta atual={r.receita} anterior={a?.receita} />
                  <span>{inteiro(r.vendas)} venda{r.vendas === 1 ? '' : 's'}{r.vendas ? ` · ${brl(r.receita / r.vendas)} por venda` : ''}{r.com_bump ? ` · ${r.com_bump} com o Kit` : ''}</span>
                </div>
              </div>
              <ul className="mt__kpis">
                <Kpi n={inteiro(r.visitantes)} rotulo="Visitantes" delta={<Delta atual={r.visitantes} anterior={a?.visitantes} sufixo="" />} sub={`${inteiro(r.visitas)} visitas`} />
                <Kpi n={inteiro(r.clicaram_comprar)} rotulo="Clicaram em comprar" delta={<Delta atual={r.clicaram_comprar} anterior={a?.clicaram_comprar} sufixo="" />} sub={`${pct(r.clicaram_comprar, r.visitantes)} dos visitantes`} />
                <Kpi n={inteiro(r.vendas)} rotulo="Vendas" delta={<Delta atual={r.vendas} anterior={a?.vendas} sufixo="" />} sub={`${r.pendentes} Pix pendente${r.pendentes === 1 ? '' : 's'}`} destaque />
                <Kpi n={pct(r.vendas, r.visitantes)} rotulo="Conversão" sub={a?.visitantes ? `antes ${pct(a.vendas, a.visitantes)}` : 'vendas sobre visitantes'} />
              </ul>
            </div>
            {porDia.length > 1 && (
              <div className="mt__hero-grafico">
                <div className="mt__legenda"><i style={{ background: 'var(--a-teal)' }} /> Visitas por dia <i style={{ background: 'var(--a-accent)', marginLeft: 14 }} /> Vendas por dia</div>
                <Area valores={porDia.map(d => d.visitas)} rotulos={rotulosDia} altura={150} formato={v => `${inteiro(v)} visitas`} />
                <Barras valores={porDia.map(d => d.vendas)} rotulos={rotulosDia} altura={34} formato={v => `${inteiro(v)} venda${v === 1 ? '' : 's'}`} />
                <Eixo rotulos={rotulosDia} />
              </div>
            )}
          </section>

          <div className="mt__duas">
            {/* Funil visual */}
            <section className="mt__card mt__anim" style={{ '--i': 1 }}>
              <h2>Funil</h2>
              <p className="mt__sub">De quem chegou a quem comprou, com a referência de mercado de cada passo.</p>
              <Funil r={r} />
            </section>

            {/* Versões lado a lado */}
            <section className="mt__card mt__anim" style={{ '--i': 2 }}>
              <h2>Versões da página</h2>
              <p className="mt__sub">Teste A/B pela conversão. Diferença pequena com poucas vendas ainda é inconclusiva.</p>
              {m.porVersao.length === 0 ? <p className="mt__vazio">Sem visitas no período.</p> : (
                <ul className="mt__versoes">
                  {m.porVersao.map(v => {
                    const melhor = Math.max(...m.porVersao.map(x => (x.visitantes ? x.vendas / x.visitantes : 0)))
                    const taxa = v.visitantes ? v.vendas / v.visitantes : 0
                    return (
                      <li key={v.variante} className={taxa && taxa === melhor && m.porVersao.length > 1 ? 'is-melhor' : ''}>
                        <header><span>Versão {v.variante}</span>{taxa && taxa === melhor && m.porVersao.length > 1 ? <em>melhor conversão</em> : null}</header>
                        <strong>{pct(v.vendas, v.visitantes)}</strong>
                        <small>{inteiro(v.vendas)} venda{v.vendas === 1 ? '' : 's'} de {inteiro(v.visitantes)} visitantes</small>
                        <div className="mt__mini-funil" aria-hidden="true">
                          {[v.visitantes, v.chegaram_no_preco, v.clicaram_comprar, v.preencheram_checkout, v.vendas].map((n, i) => <i key={i} style={{ height: `${Math.max(6, (100 * n) / Math.max(1, v.visitantes))}%` }} />)}
                        </div>
                        <dl>
                          <div><dt>Chegaram no preço</dt><dd>{pct(v.chegaram_no_preco, v.visitantes)}</dd></div>
                          <div><dt>Clicaram em comprar</dt><dd>{pct(v.clicaram_comprar, v.visitantes)}</dd></div>
                          <div><dt>Receita</dt><dd>{brl(v.receita)}</dd></div>
                        </dl>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </div>

          <AdminAnuncios session={session} periodo={periodo} />

          <div className="mt__duas">
            <section className="mt__card mt__anim" style={{ '--i': 4 }}>
              <h2>Até onde as pessoas leem</h2>
              <p className="mt__sub">Visitantes únicos que chegaram em cada parte da página. {inteiro(r.espiadinhas)} aberturas da espiadinha.</p>
              <ul className="mt__leitura">
                {m.leitura.map((l, i) => {
                  const base = Math.max(1, m.leitura[0]?.visitantes || r.visitantes)
                  return (
                    <li key={l.secao} style={{ '--i': i }}>
                      <span>{SECOES[l.secao] || l.secao}</span>
                      <div><i style={{ width: `${(100 * l.visitantes) / base}%` }} /></div>
                      <b>{pct(l.visitantes, base).replace(',0', '')}</b>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section className="mt__card mt__anim" style={{ '--i': 5 }}>
              <h2>Dispositivo e sinais</h2>
              <p className="mt__sub">De onde as pessoas veem a página, e o que merece atenção.</p>
              <div className="mt__disp">
                <Rosca
                  fatias={Object.entries(m.porDispositivo).sort((x, y) => y[1] - x[1]).map(([k, n]) => ({ rotulo: k, valor: n, cor: DISPOSITIVO_COR[k] || 'var(--a-line)' }))}
                  centro={<><strong>{inteiro(r.visitas)}</strong><span>visitas</span></>}
                />
                <ul className="mt__sinais">
                  <li><b>{inteiro(r.abandonos)}</b><span>abandonos de checkout</span></li>
                  <li><b>{inteiro(r.pendentes)}</b><span>Pix pendentes</span></li>
                  <li><b>{inteiro(r.reembolsos)}</b><span>reembolsos ou chargebacks</span></li>
                  <li><b>{inteiro(r.preencheram_checkout)}</b><span>preencheram o checkout</span></li>
                  <li><b>{inteiro(r.sairam_sem_preencher)}</b><span>clicaram em comprar e saíram do checkout sem preencher</span></li>
                </ul>
              </div>
            </section>
          </div>

          {/* Por canal */}
          <section className="mt__card mt__anim" style={{ '--i': 6 }}>
            <div className="mt__cabeca">
              <div><h2>De onde vêm</h2><p className="mt__sub">Visitas e vendas por {DIMENSOES.find(d => d.valor === dimensao)?.rotulo.toLowerCase()}. A barra é a fatia das visitas.</p></div>
              <Segmentado opcoes={DIMENSOES} valor={dimensao} onChange={setDimensao} className="gf-seg--mini" />
            </div>
            {(() => {
              const linhas = (m.porDimensao && m.porDimensao[dimensao]) || m.porOrigem
              const maxV = Math.max(1, ...linhas.map(o => o.visitas))
              return linhas.length === 0 ? <p className="mt__vazio">Nada ainda nessa visão.</p> : (
                <div className="mt__rolagem">
                  <table className="mt__tabela mt__origens">
                    <thead><tr><th>{DIMENSOES.find(d => d.valor === dimensao)?.rotulo}</th><th className="num">Visitas</th><th className="num">Visitantes</th><th className="num">Vendas</th><th className="num">Conversão</th><th className="num">Receita</th></tr></thead>
                    <tbody>
                      {linhas.map(o => (
                        <tr key={o.origem}>
                          <td className="mt__origem"><span>{o.origem}</span><i style={{ width: `${(100 * o.visitas) / maxV}%` }} /></td>
                          <td className="num" data-rotulo="Visitas">{inteiro(o.visitas)}</td>
                          <td className="num" data-rotulo="Visitantes">{o.visitantes != null ? inteiro(o.visitantes) : '—'}</td>
                          <td className="num" data-rotulo="Vendas"><strong>{inteiro(o.vendas)}</strong></td>
                          <td className="num" data-rotulo="Conversão">{pct(o.vendas, o.visitantes || o.visitas)}</td>
                          <td className="num" data-rotulo="Receita">{brl(o.receita)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })()}
            <p className="mt__nota">Canal: anúncio da Meta, orgânico ou link com UTM própria. Conjunto: no orgânico é onde o link saiu (stories, bio, direct); no anúncio é o conjunto. Posicionamento só a Meta preenche.</p>
          </section>

          {/* Vendas */}
          <section className="mt__card mt__anim" style={{ '--i': 7 }}>
            <div className="mt__cabeca">
              <div><h2>Vendas e pedidos</h2><p className="mt__sub">Tudo que a Cakto mandou no período, com a jornada de quem passou pela página.</p></div>
            </div>
            {m.vendas.length === 0 ? <p className="mt__vazio">Nenhum pedido no período. Eles entram aqui assim que a Cakto avisar pelo webhook.</p> : (
              <ul className="mt__pedidos">
                {m.vendas.map(v => (
                  <li key={v.pedido_id} className={`is-${v.status}`}>
                    <i className="mt__avatar">{(v.nome || v.email || '?').trim().slice(0, 1).toUpperCase()}</i>
                    <div className="mt__pedido-quem">
                      <strong>{v.nome || v.email || 'Sem nome'}</strong>
                      <small>{v.cidade ? `${v.cidade}/${v.estado}` : v.email || ''}{v.variante ? ` · versão ${v.variante}` : ''}</small>
                    </div>
                    <div className="mt__pedido-origem">
                      <span>{v.utm_source || (v.fbc ? 'Meta' : 'sem origem')}</span>
                      <small>{[v.utm_campaign, v.utm_content].filter(Boolean).map(x => String(x).split('|')[0]).join(' · ')}</small>
                    </div>
                    <div className="mt__pedido-jornada">
                      {v.jornada ? <><span>{v.jornada.visitas} visita{v.jornada.visitas === 1 ? '' : 's'}</span><small>primeira em {fmtHora(v.jornada.primeira_visita)}</small></> : <small>sem visita ligada</small>}
                    </div>
                    <span className={`mt__status mt__status--${v.status}`}>{STATUS[v.status] || v.status}</span>
                    <div className="mt__pedido-valor"><strong>{brl(v.valor)}</strong><small>{v.metodo || ''} · {fmtHora(v.criado_em)}</small></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function Kpi({ n, rotulo, sub, delta, destaque }) {
  return (
    <li className={`mt__kpi ${destaque ? 'is-destaque' : ''}`}>
      <span className="mt__rotulo">{rotulo}</span>
      <strong>{n}</strong>
      <small>{delta}{delta && sub ? ' · ' : ''}{sub}</small>
    </li>
  )
}

// Referências de mercado por passo, pra produto low ticket vendido em página de vendas
// direta com tráfego frio (o caso do Acervo). São faixas típicas, não meta: a maioria
// vem de estudos de e-commerce e landing page em geral, com pouca pesquisa primária pra
// infoproduto no Brasil. Conferido em dez/2026. Fontes: Unbounce Conversion Benchmark
// Report 2024 (mediana 6,6% em landing pages, 4,2% em e-commerce); Shopify 2026 (item
// até US$ 150: 3 a 5%); AcceleROI 2026 (curso até US$ 500: 3 a 5%; tráfego frio 1 a 2%);
// VT Group e Trafius (infoproduto no Brasil com Meta Ads: 1,5 a 3%, 5% é excelente);
// Baymard Institute 2025 (abandono médio de carrinho 70%; infoproduto com checkout
// enxuto tende a menos, HeroSpark); Leadpages 2026 (clique no CTA: 2 a 5% comum, 10%+
// é ótimo); Swetrix e Personizely (40 a 60% chegam à metade de uma landing page).
const REFERENCIAS = {
  preco: { min: 40, max: 60, texto: 'mercado 40 a 60%', dica: 'Quantos chegam na metade de uma página de vendas' },
  clique: { min: 5, max: 10, texto: 'mercado 5 a 10%', dica: 'Quantos visitantes clicam no botão de comprar (sobre todos os visitantes)' },
  checkout: null, // preencheram nome e e-mail no checkout; quem abre e sai sem digitar fica entre o clique e aqui
  compra: { min: 30, max: 50, texto: 'mercado 30 a 50%', dica: 'Quantos concluem o checkout; o abandono médio no e-commerce é de 70%' },
  geral: { min: 2, max: 4, texto: 'low ticket em tráfego frio: 2 a 4% · acima de 5% é excelente', dica: 'Página de vendas direta de produto até uns R$ 300, com tráfego de anúncio' },
}
const situacao = (valor, ref) => (!ref || valor == null ? null : valor > ref.max ? 'acima' : valor < ref.min ? 'abaixo' : 'faixa')

function Funil({ r }) {
  const base = Math.max(1, r.visitantes)
  const passos = [
    { rotulo: 'Visitantes', n: r.visitantes, ref: null },
    { rotulo: 'Chegaram no preço', n: r.chegaram_no_preco, ref: REFERENCIAS.preco },
    { rotulo: 'Clicaram em comprar', n: r.clicaram_comprar, ref: REFERENCIAS.clique, sobreBase: true },
    { rotulo: 'Preencheram o checkout', n: r.preencheram_checkout || 0, ref: REFERENCIAS.checkout },
    { rotulo: 'Compraram', n: r.vendas, ref: REFERENCIAS.compra },
  ]
  // Largura de cada camada: escala suave (raiz quadrada) pra ponta não sumir quando
  // a conversão é de poucos por cento. A proporção exata está nos números ao lado.
  const larg = passos.map(p => Math.max(22, 100 * Math.sqrt(p.n / base)))
  const geral = r.visitantes ? (100 * r.vendas) / r.visitantes : null
  const sitGeral = situacao(geral, REFERENCIAS.geral)

  // Uma forma só, afunilando: o viewBox tem 100 de largura e H por passo de altura, e o
  // svg estica pra ocupar a lista (preserveAspectRatio none). Os cantos usam raios
  // diferentes em x e y porque a escala horizontal e a vertical não são iguais.
  const H = 60, n = passos.length, alt = n * H, rx = 6, ry = 12
  const dir = passos.map((_, i) => [50 + larg[i] / 2, i * H + H / 2])
  const esq = passos.map((_, i) => [50 - larg[i] / 2, i * H + H / 2])
  const topo = larg[0] / 2, pe = (larg[n - 1] * 0.9) / 2
  const descida = caminho([[50 + topo, ry], ...dir, [50 + pe, alt - ry]]).replace(/^M [^C]*/, '')
  const subida = caminho([[50 - pe, alt - ry], ...[...esq].reverse(), [50 - topo, ry]]).replace(/^M [^C]*/, '')
  const forma = [
    `M ${50 - topo} ${ry} Q ${50 - topo} 0 ${50 - topo + rx} 0 L ${50 + topo - rx} 0 Q ${50 + topo} 0 ${50 + topo} ${ry}`,
    descida,
    `Q ${50 + pe} ${alt} ${50 + pe - rx} ${alt} L ${50 - pe + rx} ${alt} Q ${50 - pe} ${alt} ${50 - pe} ${alt - ry}`,
    subida,
    'Z',
  ].join(' ')

  return (
    <div className="mt__funil">
      <div className="mt__funil-corpo">
      <svg className="mt__funil-forma" viewBox={`0 0 100 ${alt}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="mtFunilGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1A6868" />
            <stop offset="0.55" stopColor="#3F9A93" />
            <stop offset="0.8" stopColor="#6E9A8E" />
            <stop offset="1" stopColor="#B07A5C" />
          </linearGradient>
          <clipPath id="mtFunilClip"><path d={forma} /></clipPath>
        </defs>
        <path d={forma} fill="url(#mtFunilGrad)" />
        <g clipPath="url(#mtFunilClip)" stroke="rgba(255,255,255,0.45)" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {passos.slice(1).map((p, i) => <line key={p.rotulo} x1="0" x2="100" y1={(i + 1) * H} y2={(i + 1) * H} />)}
        </g>
      </svg>
      <ol className="mt__funil-passos">
        {passos.map((p, i) => {
          const anterior = i === 0 ? null : passos[i - 1].n
          const taxaPasso = i === 0 ? 100 : anterior ? (100 * p.n) / anterior : null
          // O clique no botão é comparado com o mercado sobre os visitantes, não sobre quem chegou no preço
          const taxaRef = p.sobreBase ? (r.visitantes ? (100 * p.n) / r.visitantes : null) : taxaPasso
          const sit = situacao(taxaRef, p.ref)
          return (
            <li key={p.rotulo} style={{ '--i': i }}>
              <div className="mt__funil-esq"><span>{p.rotulo}</span><strong>{inteiro(p.n)}</strong></div>
              <div className="mt__funil-dir">
                {i > 0 ? <b>{taxaPasso == null ? '—' : pct(p.n, anterior)}<small> do anterior</small></b> : <b>100%<small> a base</small></b>}
                {p.ref ? <small className={`mt__ref mt__ref--${sit || 'sem'}`} title={p.ref.dica}><i />{p.ref.texto}</small> : i > 0 ? <small className="mt__ref mt__ref--sem">sem referência</small> : null}
              </div>
            </li>
          )
        })}
      </ol>
      </div>
      <footer className="mt__funil-geral">
        <div><span>Conversão geral</span><strong>{geral == null ? '—' : pct(r.vendas, r.visitantes)}</strong></div>
        <small className={`mt__ref mt__ref--${sitGeral || 'sem'}`}><i />{REFERENCIAS.geral.texto}</small>
      </footer>
      <p className="mt__nota">Faixas típicas de mercado pra low ticket em página de vendas direta, conferidas em 2026 (Unbounce, Shopify, Baymard, Leadpages, HeroSpark). Servem de régua, não de meta: o seu histórico vale mais.</p>
    </div>
  )
}

// Aba Métricas do produto: por enquanto só o Acervo tem números; os outros avisam que vem
export function AdminProductMetricas() {
  const { slug } = useParams()
  return slug === 'acervo' ? <AdminMetricas /> : <AdminEmBreve secao="metricas" />
}
