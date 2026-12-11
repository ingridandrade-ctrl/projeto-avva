// Acervo > Métricas > bloco "Anúncios": o que a Meta diz dos anúncios e o que o Hub mediu
// de cada um (visitas e vendas com a UTM que a Meta preenche). Só leitura.
import { useEffect, useState } from 'react'

const brl = (n) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0)
const inteiro = (n) => new Intl.NumberFormat('pt-BR').format(Math.round(Number(n) || 0))
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')}%` : '—')
const div = (a, b) => (b ? a / b : null)
const fmtDia = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

async function buscar(session, periodo) {
  const token = session?.access_token
  if (!token) return { error: 'Sessão expirada. Entre de novo.' }
  try {
    const r = await fetch('/api/meta-ads', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(periodo) })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return { error: body.error || `Erro ${r.status}` }
    return body
  } catch {
    return { error: 'Sem conexão com o servidor.' }
  }
}

export default function AdminAnuncios({ session, periodo }) {
  const [d, setD] = useState(null)
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!session || !periodo) return
    let vivo = true
    Promise.resolve().then(() => { if (vivo) setCarregando(true) })
    buscar(session, periodo).then(out => { if (!vivo) return; setCarregando(false); setD(out) })
    return () => { vivo = false }
  }, [session, periodo])

  return (
    <section className={`adm-card adm-metricas__bloco adm-anuncios ${carregando ? 'is-busy' : ''}`}>
      <div className="adm-card__header">
        <h2>Anúncios</h2>
        <span className="adm-metricas__dica">O que a Meta diz dos anúncios e o que o Hub mediu de cada um, no mesmo período.</span>
      </div>
      <div className="adm-card__body">
        {!d && <p className="adm-metricas__vazio">{carregando ? 'Perguntando pra Meta…' : ''}</p>}
        {d?.error && <p className="adm-anuncios__erro">{d.error}</p>}
        {d && d.configurado === false && <NaoConfigurado motivo={d.motivo} />}
        {d?.configurado && <Painel d={d} />}
      </div>
    </section>
  )
}

function NaoConfigurado({ motivo }) {
  return (
    <div className="adm-anuncios__setup">
      <p><strong>O Hub ainda não lê a conta de anúncios.</strong> {motivo === 'sem_conta' ? 'Tem token, mas falta o número da conta de anúncios.' : 'Falta um token de leitura da Meta.'}</p>
      <p>Pra ligar, cadastre na Vercel (Settings › Environment Variables) e faça um redeploy:</p>
      <ul>
        <li><code>META_AD_ACCOUNT_ID</code>: o número da conta de anúncios, que aparece no Gerenciador de Anúncios no endereço (<code>act=…</code>) ou no seletor de contas.</li>
        <li><code>META_ADS_TOKEN</code>: um token de usuário do sistema com a permissão <code>ads_read</code>, gerado no Gerenciador de Negócios › Configurações › Usuários do sistema. Se o token do Pixel já tiver essa permissão, não precisa deste.</li>
      </ul>
      <p className="adm-metricas__dica">O Hub só lê. Nunca cria, pausa ou edita anúncio. Conexões, em Configurações, mostra se a leitura funcionou.</p>
    </div>
  )
}

function Painel({ d }) {
  const m = d.resumo.meta, h = d.resumo.hub
  const cpa = div(m.gasto, m.compras), cpaHub = div(m.gasto, h.vendas)
  const roas = div(m.valor_compras, m.gasto), roasHub = div(h.receita, m.gasto)
  const maxDia = Math.max(1, ...d.porDia.map(x => x.gasto))
  const semGasto = m.gasto === 0 && d.campanhas.length === 0

  return (
    <>
      <p className="adm-anuncios__conta">
        Conta <strong>{d.conta.nome || d.conta.id}</strong>{d.conta.moeda && d.conta.moeda !== 'BRL' ? ` · valores em ${d.conta.moeda}` : ''}{d.cache ? ' · lido há poucos minutos' : ''}
        {d.tokenDe === 'pixel' && <small> · lendo com o token do Pixel</small>}
      </p>

      {semGasto ? <p className="adm-metricas__vazio">Nenhum anúncio rodou nesse período.</p> : (
        <>
          <div className="adm-metricas__cards adm-anuncios__cards">
            <Card n={brl(m.gasto)} rotulo="Gasto" sub={m.impressoes ? `${inteiro(m.impressoes)} impressões · CPM ${brl((1000 * m.gasto) / m.impressoes)}` : ''} />
            <Card n={inteiro(m.cliques_link)} rotulo="Cliques no link" sub={`CTR ${pct(m.cliques_link, m.impressoes)} · CPC ${cpcTxt(m)}`} />
            <Card n={inteiro(h.visitas)} rotulo="Visitas no Hub" sub={m.cliques_link ? `${pct(h.visitas, m.cliques_link)} dos cliques chegaram` : 'vindas de anúncio'} />
            <Card n={inteiro(m.compras)} rotulo="Compras segundo a Meta" sub={`${cpa != null ? `custo ${brl(cpa)}` : 'sem compra'} · retorno ${roas != null ? `${roas.toFixed(2).replace('.', ',')}x` : '—'}`} />
            <Card n={inteiro(h.vendas)} rotulo="Vendas segundo o Hub" sub={`${cpaHub != null ? `custo ${brl(cpaHub)}` : 'sem venda'} · retorno ${roasHub != null ? `${roasHub.toFixed(2).replace('.', ',')}x` : '—'}`} destaque />
            <Card n={brl(h.receita)} rotulo="Receita pelo Hub" sub={m.valor_compras ? `a Meta atribui ${brl(m.valor_compras)}` : ''} />
          </div>

          {d.porDia.length > 1 && (
            <div className="adm-anuncios__dias" aria-label="Gasto por dia">
              {d.porDia.map(x => (
                <div key={x.dia} className="adm-anuncios__dia" title={`${fmtDia(x.dia)}: ${brl(x.gasto)} · ${inteiro(x.cliques_link)} cliques · ${inteiro(x.compras)} compras (Meta)`}>
                  <i style={{ height: `${Math.max(2, (100 * x.gasto) / maxDia)}%` }} />
                  <span>{fmtDia(x.dia)}</span>
                </div>
              ))}
            </div>
          )}

          <Arvore campanhas={d.campanhas} />
        </>
      )}

      <p className="adm-metricas__dica adm-anuncios__nota">
        Os dois lados nunca batem exatamente. A Meta conta compra de quem clicou em até 7 dias ou viu o anúncio no dia; o Hub conta a venda pela UTM da visita que comprou. Pra o Hub reconhecer o anúncio, a UTM do anúncio precisa seguir o modelo do gerador (nome|número).
      </p>
    </>
  )
}

const cpcTxt = (m) => (m.cliques_link ? brl(m.gasto / m.cliques_link) : '—')

function Arvore({ campanhas }) {
  const [abertas, setAbertas] = useState(() => new Set(campanhas.slice(0, 1).map(c => c.id)))
  const alternar = (id) => setAbertas(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  if (!campanhas.length) return <p className="adm-metricas__vazio">Houve gasto, mas a Meta não devolveu campanhas no detalhe.</p>
  return (
    <div className="adm-metricas__scroll">
      <table className="adm-metricas__tabela adm-anuncios__tabela">
        <thead>
          <tr>
            <th>Campanha / conjunto / anúncio</th>
            <th>Gasto</th><th>Cliques</th><th>Compras <small>Meta</small></th>
            <th className="is-hub">Visitas <small>Hub</small></th><th className="is-hub">Vendas <small>Hub</small></th><th className="is-hub">Receita <small>Hub</small></th><th className="is-hub">Custo <small>Hub</small></th><th className="is-hub">Retorno <small>Hub</small></th>
          </tr>
        </thead>
        <tbody>
          {campanhas.map(c => (
            <Linhas key={c.id} no={c} nivel={0} aberta={abertas.has(c.id)} alternar={alternar} abertas={abertas} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Linhas({ no, nivel, aberta, alternar, abertas }) {
  const filhos = no.conjuntos || no.anuncios || []
  const temFilhos = filhos.length > 0
  const sumiu = no.meta.gasto > 0 && no.hub.visitas === 0 && nivel === 2
  return (
    <>
      <tr className={`adm-anuncios__n${nivel} ${sumiu ? 'is-sumiu' : ''}`}>
        <td className="is-cheio adm-anuncios__nome" style={{ paddingLeft: 10 + nivel * 22 }}>
          {temFilhos ? <button type="button" className="adm-anuncios__toggle" onClick={() => alternar(no.id)} aria-expanded={aberta}>{aberta ? '▾' : '▸'}</button> : <span className="adm-anuncios__toggle" />}
          <span>{no.nome || no.id}{sumiu && <small title="Gastou e o Hub não viu nenhuma visita. Confira a UTM desse anúncio."> · sem visita no Hub</small>}</span>
        </td>
        <td data-rotulo="Gasto">{brl(no.meta.gasto)}</td>
        <td data-rotulo="Cliques">{inteiro(no.meta.cliques_link)}</td>
        <td data-rotulo="Compras (Meta)">{inteiro(no.meta.compras)}{no.meta.compras ? <small>{brl(no.meta.gasto / no.meta.compras)} cada</small> : null}</td>
        <td data-rotulo="Visitas (Hub)" className="is-hub">{inteiro(no.hub.visitas)}</td>
        <td data-rotulo="Vendas (Hub)" className="is-hub"><strong>{inteiro(no.hub.vendas)}</strong></td>
        <td data-rotulo="Receita (Hub)" className="is-hub">{brl(no.hub.receita)}</td>
        <td data-rotulo="Custo (Hub)" className="is-hub">{no.hub.vendas ? brl(no.meta.gasto / no.hub.vendas) : '—'}</td>
        <td data-rotulo="Retorno (Hub)" className="is-hub">{no.meta.gasto ? `${(no.hub.receita / no.meta.gasto).toFixed(2).replace('.', ',')}x` : '—'}</td>
      </tr>
      {aberta && filhos.map(f => (
        <Linhas key={f.id} no={f} nivel={nivel + 1} aberta={abertas.has(f.id)} alternar={alternar} abertas={abertas} />
      ))}
    </>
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
