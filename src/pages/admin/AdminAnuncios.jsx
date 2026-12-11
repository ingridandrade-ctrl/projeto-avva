// Acervo > Métricas > bloco "Anúncios": o que a Meta diz dos anúncios e o que o Hub mediu
// de cada um (visitas e vendas com a UTM que a Meta preenche). Só leitura.
import { useEffect, useState } from 'react'
import { Area, Eixo } from './Graficos'
import { brl, inteiro, pct, fmtDia } from '../../lib/formato'

const vezes = (n) => (n == null ? '—' : `${n.toFixed(2).replace('.', ',')}x`)
const div = (a, b) => (b ? a / b : null)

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
    <section className={`mt__card mt__anim an ${carregando ? 'is-busy' : ''}`} style={{ '--i': 3 }}>
      <h2>Anúncios</h2>
      <p className="mt__sub">O que a Meta diz dos anúncios e o que o Hub mediu de cada um, no mesmo período.</p>
      {!d && <p className="mt__vazio">{carregando ? 'Perguntando pra Meta…' : ''}</p>}
      {d?.error && <p className="an__erro">{d.error}</p>}
      {d && d.configurado === false && <NaoConfigurado motivo={d.motivo} />}
      {d?.configurado && <Painel d={d} />}
    </section>
  )
}

function NaoConfigurado({ motivo }) {
  return (
    <div className="an__setup">
      <p><strong>O Hub ainda não lê a conta de anúncios.</strong> {motivo === 'sem_conta' ? 'Tem token, mas falta o número da conta de anúncios.' : 'Falta um token de leitura da Meta.'}</p>
      <p>Pra ligar, cadastre na Vercel (Settings › Environment Variables) e faça um redeploy:</p>
      <ul>
        <li><code>META_AD_ACCOUNT_ID</code>: o número da conta de anúncios, que aparece no Gerenciador de Anúncios no endereço (<code>act=…</code>) ou no seletor de contas.</li>
        <li><code>META_ADS_TOKEN</code>: um token de usuário do sistema com a permissão <code>ads_read</code>, gerado no Gerenciador de Negócios › Configurações › Usuários do sistema. Se o token do Pixel já tiver essa permissão, não precisa deste.</li>
      </ul>
      <p className="mt__nota">O Hub só lê. Nunca cria, pausa ou edita anúncio. Conexões, em Configurações, mostra se a leitura funcionou.</p>
    </div>
  )
}

function Painel({ d }) {
  const m = d.resumo.meta, h = d.resumo.hub
  const semGasto = m.gasto === 0 && d.campanhas.length === 0
  const rotulos = d.porDia.map(x => fmtDia(x.dia))

  return (
    <>
      <p className="an__conta">
        Conta <strong>{d.conta.nome || d.conta.id}</strong>{d.conta.moeda && d.conta.moeda !== 'BRL' ? ` · valores em ${d.conta.moeda}` : ''}{d.tokenDe === 'pixel' ? ' · lendo com o token do Pixel' : ''}
      </p>

      {semGasto ? <p className="mt__vazio">Nenhum anúncio rodou nesse período.</p> : (
        <>
          <div className="an__lados">
            <div className="an__lado">
              <header><span>Segundo a Meta</span><span>{inteiro(m.impressoes)} impressões</span></header>
              <ul>
                <li className="is-grande"><strong>{brl(m.gasto)}</strong><span>gasto · CPM {m.impressoes ? brl((1000 * m.gasto) / m.impressoes) : '—'}</span></li>
                <li><strong>{inteiro(m.cliques_link)}</strong><span>cliques no link · CTR {pct(m.cliques_link, m.impressoes)}</span></li>
                <li><strong>{inteiro(m.compras)}</strong><span>compras · {m.compras ? `${brl(m.gasto / m.compras)} cada` : 'nenhuma'}</span></li>
                <li><strong>{vezes(div(m.valor_compras, m.gasto))}</strong><span>retorno · {brl(m.valor_compras)}</span></li>
              </ul>
            </div>
            <div className="an__lado an__lado--hub">
              <header><span>Segundo o Hub</span><span>{m.cliques_link ? `${pct(h.visitas, m.cliques_link)} dos cliques chegaram` : ''}</span></header>
              <ul>
                <li className="is-grande"><strong>{brl(h.receita)}</strong><span>receita de quem veio de anúncio</span></li>
                <li><strong>{inteiro(h.visitas)}</strong><span>visitas · {inteiro(h.visitantes)} visitantes</span></li>
                <li><strong>{inteiro(h.vendas)}</strong><span>vendas · {h.vendas ? `${brl(m.gasto / h.vendas)} cada` : 'nenhuma'}</span></li>
                <li><strong>{vezes(div(h.receita, m.gasto))}</strong><span>retorno real</span></li>
              </ul>
            </div>
          </div>

          {d.porDia.length > 1 && (
            <div className="an__gasto">
              <div className="mt__legenda"><i style={{ background: 'var(--a-accent)' }} /> Gasto por dia</div>
              <Area valores={d.porDia.map(x => x.gasto)} rotulos={rotulos} altura={90} cor="var(--a-accent)" formato={v => brl(v)} />
              <Eixo rotulos={rotulos} />
            </div>
          )}

          <Arvore campanhas={d.campanhas} />
        </>
      )}

      <p className="mt__nota">
        Os dois lados nunca batem exatamente. A Meta conta compra de quem clicou em até 7 dias ou viu o anúncio no dia; o Hub conta a venda pela UTM da visita que comprou. Pra o Hub reconhecer o anúncio, a UTM precisa seguir o modelo do gerador (nome|número).
      </p>
    </>
  )
}

function Arvore({ campanhas }) {
  const [abertas, setAbertas] = useState(() => new Set(campanhas.slice(0, 1).map(c => c.id)))
  const alternar = (id) => setAbertas(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  if (!campanhas.length) return <p className="mt__vazio">Houve gasto, mas a Meta não devolveu campanhas no detalhe.</p>
  return (
    <div className="mt__rolagem">
      <table className="mt__tabela an__tabela">
        <thead>
          <tr>
            <th>Campanha, conjunto e anúncio</th>
            <th className="num">Gasto</th><th className="num">Cliques</th><th className="num">Compras <small>Meta</small></th>
            <th className="num is-hub">Visitas</th><th className="num is-hub">Vendas</th><th className="num is-hub">Receita</th><th className="num is-hub">Custo por venda</th><th className="num is-hub">Retorno</th>
          </tr>
        </thead>
        <tbody>
          {campanhas.map(c => <Linhas key={c.id} no={c} nivel={0} abertas={abertas} alternar={alternar} />)}
        </tbody>
      </table>
    </div>
  )
}

function Linhas({ no, nivel, abertas, alternar }) {
  const filhos = no.conjuntos || no.anuncios || []
  const temFilhos = filhos.length > 0
  const aberta = abertas.has(no.id)
  const sumiu = no.meta.gasto > 0 && no.hub.visitas === 0 && nivel === 2
  return (
    <>
      <tr className={`an__n${nivel}`}>
        <td className="an__nome" style={{ paddingLeft: 10 + nivel * 22 }}>
          {temFilhos ? <button type="button" className="an__toggle" onClick={() => alternar(no.id)} aria-expanded={aberta} aria-label={aberta ? 'Fechar' : 'Abrir'}>▸</button> : <span className="an__toggle" />}
          <span>{no.nome || no.id}{sumiu && <small title="Gastou e o Hub não viu nenhuma visita. Confira a UTM desse anúncio."> · sem visita no Hub</small>}</span>
        </td>
        <td className="num" data-rotulo="Gasto">{brl(no.meta.gasto)}</td>
        <td className="num" data-rotulo="Cliques">{inteiro(no.meta.cliques_link)}</td>
        <td className="num" data-rotulo="Compras (Meta)">{inteiro(no.meta.compras)}{no.meta.compras ? <small>{brl(no.meta.gasto / no.meta.compras)} cada</small> : null}</td>
        <td className="num is-hub" data-rotulo="Visitas (Hub)">{inteiro(no.hub.visitas)}</td>
        <td className="num is-hub" data-rotulo="Vendas (Hub)"><strong>{inteiro(no.hub.vendas)}</strong></td>
        <td className="num is-hub" data-rotulo="Receita (Hub)">{brl(no.hub.receita)}</td>
        <td className="num is-hub" data-rotulo="Custo por venda (Hub)">{no.hub.vendas ? brl(no.meta.gasto / no.hub.vendas) : '—'}</td>
        <td className="num is-hub" data-rotulo="Retorno (Hub)">{no.meta.gasto ? vezes(no.hub.receita / no.meta.gasto) : '—'}</td>
      </tr>
      {aberta && filhos.map(f => <Linhas key={f.id} no={f} nivel={nivel + 1} abertas={abertas} alternar={alternar} />)}
    </>
  )
}
