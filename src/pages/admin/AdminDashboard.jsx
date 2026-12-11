import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { adminApi, EVENT_LABELS } from '../../lib/adminApi'
import { PRODUTO_LABEL, RESPONSAVEL_LABEL, TIPO_MUDANCA, hojeISO, fimDaSemana, fmtDia, fmtDataHora, prazoDe, ordenarTarefas } from '../../lib/andamento'
import './AdminDashboard.css'

const TZ = 'America/Sao_Paulo'

function saudacaoBrasilia() {
  const hora = Number(
    new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date())
  )
  if (hora >= 5 && hora < 12) return 'Bom dia'
  if (hora >= 12 && hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

function dataBrasilia() {
  const txt = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ,
  }).format(new Date())
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

export default function AdminDashboard() {
  const { profile, session } = useAuth()
  const [novas, setNovas] = useState(null)
  const [sugestoes, setSugestoes] = useState(null)
  const [alunas, setAlunas] = useState(null)
  const [lembretes, setLembretes] = useState(null)
  const [alteracoes, setAlteracoes] = useState(null)
  const hoje = hojeISO()

  useEffect(() => {
    async function load() {
      const fim = fimDaSemana(hoje)
      const [nov, sug, tar, mud] = await Promise.all([
        supabase.from('aplicacoes').select('id', { count: 'exact', head: true }).eq('status', 'nova'),
        supabase.from('sugestoes').select('id', { count: 'exact', head: true }).eq('lida', false),
        // Lembretes: tarefas abertas com entrega até o fim desta semana (as atrasadas entram também)
        supabase.from('tarefas').select('id, produto, titulo, responsavel, status, prioridade, entrega').neq('status', 'feito').not('entrega', 'is', null).lte('entrega', fim).order('entrega').limit(40),
        supabase.from('acervo_mudancas').select('id, produto, tipo, o_que_mudou, origem, quem, created_at').order('created_at', { ascending: false }).limit(6),
      ])
      setNovas(nov.count || 0)
      setSugestoes(sug.error ? 0 : sug.count || 0)
      // Sem a migração do Andamento, os blocos ficam vazios em vez de quebrar a Home
      setLembretes(tar.error ? [] : ordenarTarefas(tar.data || []))
      setAlteracoes(mud.error ? [] : (mud.data || []))
    }
    load()
  }, [hoje])

  // Números das alunas vêm do servidor (o navegador não enxerga outras contas)
  useEffect(() => {
    if (!session) return
    Promise.resolve().then(() => adminApi(session, 'list')).then(out => {
      if (out.error) return
      // Mesma conta da tela Alunas: só alunas, sem as administradoras
      const users = out.users.filter(u => !u.is_admin)
      const agora = Date.now()
      const desde = (n) => users.filter(u => new Date(u.created_at).getTime() >= agora - n * 864e5).length
      setAlunas({ ...out, stats: { hoje: desde(1), semana: desde(7), mes: desde(30), total: users.length, bloqueadas: users.filter(u => u.access_blocked).length, comKit: users.filter(u => u.has_order_bump).length } })
    })
  }, [session])

  const nome = profile?.name?.split(' ')[0] || 'Admin'
  const email = profile?.email || session?.user?.email || ''
  const n = v => (v === null ? '…' : v)

  // Avisos: o que chegou e ainda não foi visto
  const avisos = []
  if (novas > 0) avisos.push({ to: '/admin/produtos/mentoria/conteudo/aplicacoes', tom: 'mentoria', texto: `${novas} ${novas === 1 ? 'aplicação nova' : 'aplicações novas'} na Mentoria`, acao: 'Ler' })
  if (sugestoes > 0) avisos.push({ to: '/admin/produtos/acervo/conteudo/sugestoes', tom: 'acervo', texto: `${sugestoes} ${sugestoes === 1 ? 'sugestão nova' : 'sugestões novas'} na caixinha do Acervo`, acao: 'Ver' })
  if (alunas?.stats.bloqueadas > 0) avisos.push({ to: '/admin/alunas?filtro=bloqueadas', tom: 'alerta', texto: `${alunas.stats.bloqueadas} ${alunas.stats.bloqueadas === 1 ? 'aluna bloqueada' : 'alunas bloqueadas'}`, acao: 'Ver' })
  const carregandoAvisos = novas === null || sugestoes === null

  // Lembretes em três blocos: atrasadas, hoje, resto da semana
  const grupos = lembretes ? [
    { id: 'atrasada', titulo: 'Atrasadas', itens: lembretes.filter(t => prazoDe(t, hoje) === 'atrasada') },
    { id: 'hoje', titulo: 'Hoje', itens: lembretes.filter(t => prazoDe(t, hoje) === 'hoje') },
    { id: 'semana', titulo: 'Esta semana', itens: lembretes.filter(t => prazoDe(t, hoje) === 'semana') },
  ].filter(g => g.itens.length) : []

  return (
    <div className="admin-dash">
      <header className="admin-dash__hello">
        <span className="admin-dash__date">{dataBrasilia()}</span>
        <h1>{saudacaoBrasilia()}, {nome} ✦</h1>
        <p>
          Logada como <strong>{email}</strong>. Por onde você quer começar?
        </p>
      </header>

      {/* Cards de área: as três portas do admin, em cima de tudo */}
      <div className="admin-dash__areas">
        <Link to="/admin/produtos" className="area-card area-card--produtos">
          <div className="area-card__top">
            <span className="area-card__icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>
            </span>
            {novas > 0 && <span className="area-card__badge area-card__badge--alert">{novas} {novas === 1 ? 'aplicação nova' : 'aplicações novas'}</span>}
          </div>
          <h2>Produtos</h2>
          <p>Acervo de Anúncios, Kit de Execução e Mentoria. Cada um com conteúdo, métricas, andamento e configurações.</p>
          <span className="area-card__cta">Abrir produtos →</span>
        </Link>

        <Link to="/admin/alunas" className="area-card area-card--alunas">
          <div className="area-card__top">
            <span className="area-card__icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </span>
            {alunas?.stats.bloqueadas > 0 && <span className="area-card__badge area-card__badge--alert">{alunas.stats.bloqueadas} {alunas.stats.bloqueadas === 1 ? 'bloqueada' : 'bloqueadas'}</span>}
          </div>
          <h2>Alunas</h2>
          <p>Quem comprou, o que cada uma tem, bloqueios, reenvio do e-mail de acesso e liberação na mão.</p>
          <div className="area-card__stats">
            <span><strong>{n(alunas?.stats.total)}</strong> com acesso</span>
            <span><strong>{n(alunas?.stats.comKit)}</strong> com o Kit</span>
          </div>
          <span className="area-card__cta">Ver alunas →</span>
        </Link>

        <Link to="/admin/configuracoes" className="area-card area-card--config">
          <div className="area-card__top">
            <span className="area-card__icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </span>
            <span className="area-card__badge">Geral</span>
          </div>
          <h2>Configurações</h2>
          <p>Quem administra o Hub, as conexões e os e-mails automáticos.</p>
          <span className="area-card__cta">Abrir configurações →</span>
        </Link>
      </div>

      <section className="adm-card admin-dash__avisos" aria-labelledby="avisos-titulo">
        <div className="admin-dash__avisos-head">
          <h2 id="avisos-titulo">Avisos</h2>
          <span>{carregandoAvisos ? '…' : avisos.length ? `${avisos.length} ${avisos.length === 1 ? 'pendente' : 'pendentes'}` : 'Nada pendente'}</span>
        </div>
        {!carregandoAvisos && avisos.length === 0 && <p className="admin-dash__avisos-vazio">Tudo em dia: nenhuma aplicação nem sugestão esperando leitura.</p>}
        {avisos.length > 0 && (
          <ul>
            {avisos.map(a => (
              <li key={a.to}>
                <span className={`admin-dash__aviso-dot admin-dash__aviso-dot--${a.tom}`} />
                <span className="admin-dash__aviso-texto">{a.texto}</span>
                <Link to={a.to} className="admin-btn-sm">{a.acao} →</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-dash__numbers">
        <Link to="/admin/alunas" className="admin-dash__num">
          <strong>{n(alunas?.stats.hoje)}</strong>
          <span>alunas hoje</span>
        </Link>
        <Link to="/admin/alunas" className="admin-dash__num">
          <strong>{n(alunas?.stats.semana)}</strong>
          <span>nos últimos 7 dias</span>
        </Link>
        <Link to="/admin/alunas" className="admin-dash__num">
          <strong>{n(alunas?.stats.mes)}</strong>
          <span>nos últimos 30 dias</span>
        </Link>
        <Link to="/admin/alunas" className="admin-dash__num">
          <strong>{n(alunas?.stats.total)}</strong>
          <span>alunas no total</span>
        </Link>
      </section>

      <div className="admin-dash__atalhos">
        <Link to="/admin/produtos/acervo/configuracoes/utm" className="adm-card admin-dash__atalho">
          <span className="admin-dash__atalho-icone"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>
          <div>
            <h3>Gerar link com UTM</h3>
            <p>Monte o link do post, story ou anúncio e salve na lista.</p>
          </div>
          <span className="admin-dash__atalho-cta">Abrir →</span>
        </Link>
        <Link to="/admin/produtos/acervo/andamento/tarefas" className="adm-card admin-dash__atalho">
          <span className="admin-dash__atalho-icone admin-dash__atalho-icone--teal"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></span>
          <div>
            <h3>Tarefas</h3>
            <p>A lista completa de cada produto, em Andamento.</p>
          </div>
          <span className="admin-dash__atalho-cta">Abrir →</span>
        </Link>
      </div>

      <div className="admin-dash__duas">
        <section className="adm-card admin-dash__lembretes" aria-labelledby="lembretes-titulo">
          <div className="admin-dash__avisos-head">
            <h2 id="lembretes-titulo">Lembretes</h2>
            <span>{lembretes === null ? '…' : lembretes.length ? `${lembretes.length} ${lembretes.length === 1 ? 'tarefa' : 'tarefas'} até domingo` : 'Semana livre'}</span>
          </div>
          {lembretes !== null && lembretes.length === 0 && <p className="admin-dash__avisos-vazio">Nenhuma tarefa com prazo até o fim da semana. As tarefas de cada produto ficam em Andamento.</p>}
          {grupos.map(g => (
            <div key={g.id} className={`admin-dash__lemb-grupo admin-dash__lemb-grupo--${g.id}`}>
              <h3>{g.titulo}</h3>
              <ul>
                {g.itens.slice(0, 6).map(t => (
                  <li key={t.id}>
                    <Link to={`/admin/produtos/${t.produto}/andamento/tarefas?tarefa=${t.id}`} className="admin-dash__lemb">
                      <span className={`admin-dash__produto admin-dash__produto--${t.produto}`}>{PRODUTO_LABEL[t.produto] || t.produto}</span>
                      <span className="admin-dash__lemb-titulo">{t.titulo}</span>
                      <span className="admin-dash__lemb-meta">{t.responsavel ? `${RESPONSAVEL_LABEL[t.responsavel]} · ` : ''}{g.id === 'hoje' ? 'hoje' : fmtDia(t.entrega)}</span>
                    </Link>
                  </li>
                ))}
                {g.itens.length > 6 && <li className="admin-dash__lemb-mais">e mais {g.itens.length - 6}</li>}
              </ul>
            </div>
          ))}
        </section>

        <section className="adm-card admin-dash__alteracoes" aria-labelledby="alteracoes-titulo">
          <div className="admin-dash__avisos-head">
            <h2 id="alteracoes-titulo">Últimas alterações</h2>
            <Link to="/admin/produtos/acervo/andamento/alteracoes">Ver tudo →</Link>
          </div>
          {alteracoes !== null && alteracoes.length === 0 && <p className="admin-dash__avisos-vazio">Nada registrado ainda. Vendas, anúncios novos e mudanças de preço entram aqui sozinhos.</p>}
          {alteracoes?.length > 0 && (
            <ul>
              {alteracoes.map(m => (
                <li key={m.id}>
                  <Link to={`/admin/produtos/${m.produto || 'acervo'}/andamento/alteracoes`} className="admin-dash__alt">
                    <span className={`admin-dash__produto admin-dash__produto--${m.produto || 'acervo'}`}>{PRODUTO_LABEL[m.produto] || 'Acervo'}</span>
                    <span className="admin-dash__alt-texto"><small>{TIPO_MUDANCA[m.tipo || ''] || m.tipo}</small>{m.o_que_mudou}</span>
                    <time>{fmtDataHora(m.created_at)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {alunas?.events?.length > 0 && (
        <section className="adm-card admin-dash__events">
          <div className="admin-dash__events-head">
            <h2>Últimos eventos da Cakto</h2>
            <Link to="/admin/alunas">Ver alunas →</Link>
          </div>
          <ul>
            {alunas.events.slice(0, 8).map(e => (
              <li key={`${e.event}:${e.ref}:${e.at}`}>
                <span className="admin-dash__ev-hora">{new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(e.at))}</span>
                <span className={`admin-dash__ev admin-dash__ev--${e.event}`}>{EVENT_LABELS[e.event] || e.event}</span>
                <span className="admin-dash__ev-ref">{e.ref}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
