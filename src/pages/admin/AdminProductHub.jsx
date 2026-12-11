import { Link, Navigate, NavLink, Outlet, useParams } from 'react-router-dom'
import { PRODUCTS, PRODUCT_TABS, productPath } from '../../lib/adminProducts'
import './AdminProductHub.css'

export default function AdminProductHub() {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  if (!product) return <Navigate to="/admin/produtos" replace />

  return (
    <div className="adm-hub">
      <Link to="/admin/produtos" className="adm-hub__back">← Todos os produtos</Link>

      <header className="adm-hub__head">
        <div className="adm-hub__visual" style={{ background: product.gradient }}>
          {product.image && <img src={product.image} alt="" />}
        </div>
        <div className="adm-hub__text">
          <span className="adm-eyebrow">{product.type}</span>
          <h1>{product.title}</h1>
          <p>{product.description}</p>
        </div>
      </header>

      {/* As quatro abas, iguais em todo produto */}
      <nav className="adm-hub__tabs" aria-label="Seções do produto">
        {PRODUCT_TABS.map(t => (
          <NavLink key={t.to} to={productPath(slug, t.to)} className={({ isActive }) => `adm-hub__tab ${isActive ? 'is-active' : ''}`}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      <div className="adm-hub__body">
        <Outlet />
      </div>
    </div>
  )
}

// Entrar no produto cai em Conteúdo
export function AdminProductIndex() {
  const { slug } = useParams()
  return <Navigate to={PRODUCTS[slug] ? productPath(slug, 'conteudo') : '/admin/produtos'} replace />
}

// Conteúdo e Configurações têm telas dentro: mostra a navegação delas e a tela escolhida
export function AdminProductSection({ secao }) {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  const itens = product?.[secao] || []
  if (itens.length > 1) {
    return (
      <>
        <nav className="adm-hub__subnav" aria-label={secao === 'conteudo' ? 'Telas de conteúdo' : 'Configurações do produto'}>
          {itens.map(i => (
            <NavLink key={i.to} to={productPath(slug, secao, i.to)} className={({ isActive }) => `adm-hub__subtab ${isActive ? 'is-active' : ''}`}>
              {i.label}
            </NavLink>
          ))}
        </nav>
        <Outlet />
      </>
    )
  }
  return <Outlet />
}

// Entrar numa seção cai na primeira tela dela (ou no aviso de "em breve", se ainda não tem nenhuma)
export function AdminProductSectionIndex({ secao }) {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  const primeira = product?.[secao]?.[0]
  if (!product) return <Navigate to="/admin/produtos" replace />
  if (!primeira) return <AdminEmBreve secao={secao} />
  return <Navigate to={productPath(slug, secao, primeira.to)} replace />
}

const EM_BREVE = {
  metricas: { titulo: 'Métricas', texto: 'Visitas, vendas e conversão deste produto vão aparecer aqui, no mesmo formato do Acervo.' },
  andamento: { titulo: 'Andamento', texto: 'A lista de tarefas e o que está acontecendo com este produto. Entra na próxima etapa, junto com os lembretes da Home.' },
  configuracoes: { titulo: 'Configurações', texto: 'Este produto ainda não tem configurações próprias. As gerais (usuários, conexões, e-mails) ficam em Configurações, no menu.' },
  conteudo: { titulo: 'Conteúdo', texto: 'Este produto ainda não tem telas de conteúdo.' },
}

// Aba que ainda não tem tela: diz o que vai entrar ali, sem fingir que já existe
export function AdminEmBreve({ secao }) {
  const { slug } = useParams()
  const product = PRODUCTS[slug]
  const info = EM_BREVE[secao] || EM_BREVE.andamento
  return (
    <div className="adm-page-header">
      <div>
        <span className="adm-eyebrow">{product?.title}</span>
        <h1>{info.titulo}</h1>
        <p>{info.texto}</p>
        <span className="adm-hub__embreve">Em breve</span>
      </div>
    </div>
  )
}

// Endereço antigo dentro do produto → endereço novo, levando o resto do caminho junto
// (ex.: /admin/produtos/acervo/anuncios/12/editar → /admin/produtos/acervo/conteudo/anuncios/12/editar)
export function MoveTo({ to, slug: slugFixo }) {
  const params = useParams()
  const slug = slugFixo || params.slug
  const resto = params['*']
  return <Navigate to={productPath(slug, to) + (resto ? `/${resto}` : '')} replace />
}
