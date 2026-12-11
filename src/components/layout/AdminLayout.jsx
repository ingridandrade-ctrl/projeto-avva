import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { PRODUCTS, PRODUCT_TABS, productPath } from '../../lib/adminProducts'
import { useAuth } from '../../hooks/useAuth'
import './AdminLayout.css'

const ICONS = {
  painel: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>,
  produtos: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>,
  anuncios: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M10 9l5 3-5 3V9z"/></svg>,
  colecoes: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>,
  kit: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>,
  mentoria: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  alunas: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  config: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>,
  chevron: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>,
  site: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>,
  sair: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
}

export default function AdminLayout() {
  const { profile, signOut } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState({}) // produtos abertos no menu (além do atual)
  // Menu do celular: guarda em qual página foi aberto, assim fecha sozinho ao trocar de página
  const [menuEm, setMenuEm] = useState(null)
  const menu = menuEm === pathname
  const setMenu = (abrir) => setMenuEm(abrir ? pathname : null)

  return (
    <div className="adm">
      <aside className={`adm-side ${menu ? 'is-open' : ''}`}>
        <div className="adm-side__brand">
          <span className="adm-side__logo">A</span>
          <div>
            <strong>AVVA Hub</strong>
            <span>Administração</span>
          </div>
          <button type="button" className="adm-side__menu" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="adm-nav">
            <span>{menu ? 'Fechar' : 'Menu'}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{menu ? <><path d="M6 6l12 12"/><path d="M18 6L6 18"/></> : <><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></>}</svg>
          </button>
        </div>

        <nav className="adm-side__nav" id="adm-nav">
          {/* Menu geral: Home, Produtos, Alunas e Configurações. O que é de um produto fica dentro dele. */}
          <div className="adm-side__group">
            <NavLink to="/admin" end className={({ isActive }) => `adm-side__link ${isActive ? 'is-active' : ''}`}>
              {ICONS.painel}
              <span>Home</span>
            </NavLink>

            <NavLink to="/admin/produtos" end className={({ isActive }) => `adm-side__link ${isActive ? 'is-active' : ''}`}>
              {ICONS.produtos}
              <span>Produtos</span>
            </NavLink>
            <div className="adm-side__sub adm-side__sub--produtos">
              {Object.values(PRODUCTS).map(product => {
                const base = productPath(product.slug)
                const inside = pathname.startsWith(base)
                const isOpen = open[product.slug] ?? inside
                return (
                  <div key={product.slug} className={`adm-side__product ${isOpen ? 'is-open' : ''}`}>
                    <div className={`adm-side__sublink adm-side__product-row ${inside ? 'is-active' : ''}`}>
                      <NavLink to={base} className="adm-side__product-link">
                        <span className="adm-side__dot" style={{ background: product.gradient }} />
                        <span>{product.title}</span>
                      </NavLink>
                      <button
                        type="button"
                        className="adm-side__chevron"
                        onClick={() => setOpen(o => ({ ...o, [product.slug]: !isOpen }))}
                        aria-expanded={isOpen}
                        aria-label={isOpen ? `Fechar ${product.title}` : `Abrir ${product.title}`}
                      >
                        {ICONS.chevron}
                      </button>
                    </div>
                    {isOpen && (
                      <div className="adm-side__sub">
                        {PRODUCT_TABS.map(t => (
                          <NavLink
                            key={t.to}
                            to={productPath(product.slug, t.to)}
                            className={({ isActive }) => `adm-side__sublink ${isActive ? 'is-active' : ''}`}
                          >
                            {t.label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <NavLink to="/admin/alunas" className={({ isActive }) => `adm-side__link ${isActive ? 'is-active' : ''}`}>
              {ICONS.alunas}
              <span>Alunas</span>
            </NavLink>

            <NavLink to="/admin/configuracoes" className={({ isActive }) => `adm-side__link ${isActive ? 'is-active' : ''}`}>
              {ICONS.config}
              <span>Configurações</span>
            </NavLink>
          </div>
        </nav>

        <div className="adm-side__footer">
          <NavLink to="/alunas" className="adm-side__link adm-side__link--muted">
            {ICONS.site}
            <span>Ver área das alunas</span>
          </NavLink>
          <div className="adm-side__user">
            <span className="adm-side__avatar">{profile?.name?.[0]?.toUpperCase() || 'A'}</span>
            <div className="adm-side__user-text">
              <strong>{profile?.name || 'Admin'}</strong>
              <span>{profile?.email}</span>
            </div>
            <button className="adm-side__signout" onClick={signOut} title="Sair" aria-label="Sair">
              {ICONS.sair}
            </button>
          </div>
        </div>
      </aside>

      <main className="adm-main">
        <div className="adm-content">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
