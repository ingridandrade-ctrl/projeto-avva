import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { adminApi } from '../../lib/adminApi'
import './AdminConfiguracoes.css'

const fmtData = (iso) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)).replace('.', '')

// Configurações gerais do Hub: quem administra, conexões e e-mails.
// Nesta etapa só a lista de usuários existe; o resto entra nas próximas.
export default function AdminConfiguracoes() {
  const { session } = useAuth()
  const [admins, setAdmins] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    if (!session) return
    Promise.resolve().then(() => adminApi(session, 'list')).then(out => {
      if (out.error) setErro(out.error)
      else setAdmins(out.users.filter(u => u.is_admin))
    })
  }, [session])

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

      <div className="adm-config__proximas">
        <section className="adm-card adm-config__bloco adm-config__bloco--breve">
          <div className="adm-card__header"><h2>Conexões</h2><span className="adm-config__breve">Em breve</span></div>
          <p>Status de cada serviço ligado ao Hub: pagamentos, e-mail, banco e pixel. Só mostra se está funcionando, sem guardar chave nenhuma aqui.</p>
        </section>
        <section className="adm-card adm-config__bloco adm-config__bloco--breve">
          <div className="adm-card__header"><h2>E-mails</h2><span className="adm-config__breve">Em breve</span></div>
          <p>Os textos dos e-mails automáticos (boas-vindas, acesso, aplicação) editáveis por aqui, com envio de teste antes de valer.</p>
        </section>
      </div>
    </div>
  )
}
