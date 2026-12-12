import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { adminApi } from '../../lib/adminApi'
import './AdminConfiguracoes.css'

const fmtData = (iso) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).replace('.', '')
const fmtHora = (iso) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date(iso))

const STATUS = {
  ok: 'Funcionando',
  atencao: 'Atenção',
  erro: 'Com erro',
  nao_configurado: 'Não configurado',
}

// Pergunta ao servidor como está cada serviço. Só leitura: a função não grava nada
// e nunca devolve o valor de uma chave, só se ela existe.
async function checarConexoes(session) {
  const token = session?.access_token
  if (!token) return { error: 'Sessão expirada. Entre de novo.' }
  try {
    const r = await fetch('/api/conexoes', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) return { error: body.error || `Erro ${r.status}` }
    return body
  } catch {
    return { error: 'Sem conexão com o servidor.' }
  }
}

// Configurações gerais do Hub: quem administra, conexões e e-mails.
// Nesta etapa só a lista de usuários existe; o resto entra nas próximas.
export default function AdminConfiguracoes() {
  const { session } = useAuth()
  const [admins, setAdmins] = useState(null)
  const [erro, setErro] = useState(null)
  const [conexoes, setConexoes] = useState(null)
  const [conexoesErro, setConexoesErro] = useState(null)
  const [checando, setChecando] = useState(false)
  const [aberta, setAberta] = useState(null)

  async function checar() {
    setChecando(true)
    setConexoesErro(null)
    const out = await checarConexoes(session)
    setChecando(false)
    if (out.error) setConexoesErro(out.error)
    else setConexoes(out)
  }

  useEffect(() => {
    if (!session) return
    Promise.resolve().then(() => adminApi(session, 'list')).then(out => {
      if (out.error) setErro(out.error)
      else setAdmins(out.users.filter(u => u.is_admin))
    })
    Promise.resolve().then(checar)
  }, [session]) // eslint-disable-line react-hooks/exhaustive-deps

  const resumo = conexoes ? conexoes.conexoes.reduce((a, c) => ({ ...a, [c.status]: (a[c.status] || 0) + 1 }), {}) : null

  return (
    <div className="adm-config">
      <div className="adm-page-header">
        <div>
          <span className="adm-eyebrow">Geral</span>
          <h1>Configurações</h1>
          <p>O que vale pro Hub inteiro, fora dos produtos: quem administra, as conexões e os e-mails.</p>
        </div>
      </div>

      <section className="adm-card adm-config__bloco">
        <div className="adm-card__header">
          <h2>Usuários</h2>
          <span className="adm-config__nota">Quem entra no admin. Pra mudar, é no Supabase, na tabela de usuários.</span>
        </div>
        {erro && <p className="adm-config__erro">{erro}</p>}
        {!admins && !erro ? (
          <p className="adm-empty">Carregando…</p>
        ) : admins?.length === 0 ? (
          <p className="adm-empty">Nenhuma administradora encontrada.</p>
        ) : admins && (
          <ul className="adm-config__users">
            {admins.map(u => (
              <li key={u.id}>
                <span className="adm-config__avatar">{(u.name || u.email)[0].toUpperCase()}</span>
                <div className="adm-config__who">
                  <strong>{u.name || <span className="admin-table__muted">Sem nome</span>}</strong>
                  <span>{u.email}</span>
                </div>
                <span className="adm-config__tag">Admin</span>
                <span className="adm-config__desde">desde {fmtData(u.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="adm-card adm-config__bloco adm-config__conexoes">
        <div className="adm-card__header">
          <div>
            <h2>Conexões</h2>
            <span className="adm-config__nota">
              {conexoes
                ? <>Checado às {fmtHora(conexoes.checadoEm)} · {resumo.ok || 0} ok{resumo.atencao ? ` · ${resumo.atencao} com atenção` : ''}{resumo.erro ? ` · ${resumo.erro} com erro` : ''}{resumo.nao_configurado ? ` · ${resumo.nao_configurado} sem configurar` : ''}</>
                : 'Se cada serviço está configurado e respondendo. Só leitura: nada é gravado e nenhuma chave aparece aqui.'}
            </span>
          </div>
          <button type="button" className="adm-btn adm-btn--secondary adm-btn--sm" onClick={checar} disabled={checando}>
            {checando ? 'Checando…' : 'Checar de novo'}
          </button>
        </div>
        {conexoesErro && <p className="adm-config__erro">{conexoesErro}</p>}
        {!conexoes && !conexoesErro ? (
          <p className="adm-empty">Checando cada serviço…</p>
        ) : conexoes && (
          <ul className="adm-config__lista">
            {conexoes.conexoes.map(c => (
              <li key={c.id} className={`adm-config__conexao is-${c.status} ${aberta === c.id ? 'is-open' : ''}`}>
                <button type="button" className="adm-config__conexao-linha" onClick={() => setAberta(a => a === c.id ? null : c.id)} aria-expanded={aberta === c.id}>
                  <span className={`adm-config__dot adm-config__dot--${c.status}`} aria-hidden="true" />
                  <span className="adm-config__conexao-nome">{c.nome}</span>
                  <span className="adm-config__conexao-resumo">{c.resumo}</span>
                  <span className={`adm-config__status adm-config__status--${c.status}`}>{STATUS[c.status] || c.status}</span>
                </button>
                {aberta === c.id && c.detalhes?.length > 0 && (
                  <ul className="adm-config__detalhes">
                    {c.detalhes.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="adm-config__proximas">
        <section className="adm-card adm-config__bloco adm-config__bloco--breve">
          <div className="adm-card__header"><h2>E-mails</h2><span className="adm-config__breve">Em breve</span></div>
          <p>Os textos dos e-mails automáticos (boas-vindas, acesso, aplicação) editáveis por aqui, com envio de teste antes de valer.</p>
        </section>
      </div>
    </div>
  )
}
