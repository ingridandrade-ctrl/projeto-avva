import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'
import AppLayout from './components/layout/AppLayout'
import LoginPage from './pages/login/LoginPage'
import MemberDashboard from './pages/dashboard/MemberDashboard'
import FormFlora from './pages/FormFlora'




// Code-splitting: cada área baixa seu código só quando acessada
const AdminLayout = lazy(() => import('./components/layout/AdminLayout'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts'))
const AdminAlunas = lazy(() => import('./pages/admin/AdminAlunas'))
const AdminProductHub = lazy(() => import('./pages/admin/AdminProductHub'))
const AdminProductIndex = lazy(() => import('./pages/admin/AdminProductHub').then(m => ({ default: m.AdminProductIndex })))
const AdminProductSection = lazy(() => import('./pages/admin/AdminProductHub').then(m => ({ default: m.AdminProductSection })))
const AdminProductSectionIndex = lazy(() => import('./pages/admin/AdminProductHub').then(m => ({ default: m.AdminProductSectionIndex })))
const MoveTo = lazy(() => import('./pages/admin/AdminProductHub').then(m => ({ default: m.MoveTo })))
const AdminAlunasAntigo = lazy(() => import('./pages/admin/AdminAlunas').then(m => ({ default: m.AdminAlunasAntigo })))
const AdminProductMetricas = lazy(() => import('./pages/admin/AdminMetricas').then(m => ({ default: m.AdminProductMetricas })))
const AdminConfiguracoes = lazy(() => import('./pages/admin/AdminConfiguracoes'))
const AdminTarefas = lazy(() => import('./pages/admin/AdminTarefas'))
const AdminAlteracoes = lazy(() => import('./pages/admin/AdminAlteracoes'))
const AdminAdsList = lazy(() => import('./pages/admin/AdminAdsList'))
const AdminAdForm = lazy(() => import('./pages/admin/AdminAdForm'))
const AdminAdImport = lazy(() => import('./pages/admin/AdminAdImport'))
const AdminKit = lazy(() => import('./pages/admin/AdminKit'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const AdminSenha = lazy(() => import('./pages/AdminSenha'))
const ProductPage = lazy(() => import('./pages/product/ProductPage'))
const CollectionPage = lazy(() => import('./pages/collections/CollectionPage'))
const KitPage = lazy(() => import('./pages/kit/KitPage'))
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'))
const SearchPage = lazy(() => import('./pages/search/SearchPage'))
const FavoritesPage = lazy(() => import('./pages/favorites/FavoritesPage'))
const AdminCollections = lazy(() => import('./pages/admin/AdminCollections'))
const AdminSugestoes = lazy(() => import('./pages/admin/AdminSugestoes'))
const AdminVersoes = lazy(() => import('./pages/admin/AdminVersoes'))
const AdminEmails = lazy(() => import('./pages/admin/AdminEmails'))
const FormIngrid = lazy(() => import('./pages/FormIngrid'))
const Confirmacao = lazy(() => import('./pages/Confirmacao'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const AcervoPage = lazy(() => import('./pages/acervo/AcervoPage'))
const Privacidade = lazy(() => import('./pages/acervo/Privacidade'))
const HubPage = lazy(() => import('./pages/hub/HubPage'))

function PageLoader() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '40vh',
      color: 'var(--teal-medio)',
      fontFamily: 'var(--font-corpo)',
      fontSize: '0.9rem',
    }}>
      Carregando...
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* ── Mentoria (formulários de aplicação) ── */}
            <Route path="/mentoria" element={<FormFlora />} />
            <Route path="/mentoria/flora" element={<FormFlora />} />
            <Route path="/mentoria/ingrid" element={<FormIngrid />} />
            <Route path="/mentoria/confirmacao" element={<Confirmacao />} />

            {/* Endereços antigos continuam funcionando */}
            <Route path="/aplicacao" element={<Navigate to="/mentoria" replace />} />
            <Route path="/aplicacao/flora" element={<Navigate to="/mentoria/flora" replace />} />
            <Route path="/aplicacao/ingrid" element={<Navigate to="/mentoria/ingrid" replace />} />
            <Route path="/aplicacao/confirmacao" element={<Navigate to="/mentoria/confirmacao" replace />} />
            <Route path="/aplicacao/login" element={<Navigate to="/admin/login" replace />} />
            <Route path="/aplicacao/dashboard" element={<Navigate to="/admin/mentoria" replace />} />

            {/* ── Página de vendas do Acervo de Anúncios (pública) ── */}
            {/* Teste A/B: versão 1 (oficial) e versão 2 (anúncios). Preço, checkout e status vêm do admin (tabela acervo_versoes) */}
            <Route path="/acervo-de-anuncios" element={<AcervoPage variante="1" />} />
            <Route path="/acervo-de-anuncios-2" element={<AcervoPage variante="2" />} />
            <Route path="/acervo-de-anuncios-flora" element={<Navigate to="/acervo-de-anuncios" replace />} />
            <Route path="/acervo-de-anuncios-afiliados" element={<Navigate to="/acervo-de-anuncios" replace />} />
            <Route path="/acervo" element={<Navigate to="/acervo-de-anuncios" replace />} />
            {/* Endereço digitado com acento também chega na página */}
            <Route path="/acervo-de-anúncios" element={<Navigate to="/acervo-de-anuncios" replace />} />
            <Route path="/privacidade" element={<Privacidade />} />

            {/* ── Área de membros — alunas ── */}
            <Route path="/login" element={<LoginPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/alunas" element={<MemberDashboard />} />
              <Route path="/dashboard" element={<Navigate to="/alunas" replace />} />
              <Route path="/produto/:slug" element={<ProductPage />} />
              <Route path="/colecao/:slug" element={<CollectionPage />} />
              <Route path="/kit" element={<KitPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/busca" element={<SearchPage />} />
              <Route path="/favoritos" element={<FavoritesPage />} />
            </Route>

            {/* ── Admin geral: Produtos + Mentoria ── */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin/senha" element={<AdminSenha />} />

            <Route
              element={
                <AdminRoute loginPath="/admin/login" deniedPath="/alunas">
                  <AdminLayout />
                </AdminRoute>
              }
            >
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/produtos" element={<AdminProducts />} />
              <Route path="/admin/alunas" element={<AdminAlunas />} />
              <Route path="/admin/configuracoes" element={<AdminConfiguracoes />} />

              {/* Cada produto tem a própria casa, com as mesmas quatro abas:
                  Conteúdo (o que a aluna vê), Métricas, Andamento e Configurações */}
              <Route path="/admin/produtos/:slug" element={<AdminProductHub />}>
                <Route index element={<AdminProductIndex />} />

                <Route path="conteudo" element={<AdminProductSection secao="conteudo" />}>
                  <Route index element={<AdminProductSectionIndex secao="conteudo" />} />
                  <Route path="anuncios" element={<AdminAdsList />} />
                  <Route path="anuncios/novo" element={<AdminAdForm />} />
                  <Route path="anuncios/importar" element={<AdminAdImport />} />
                  <Route path="anuncios/:id/editar" element={<AdminAdForm />} />
                  <Route path="paginas" element={<AdminAdsList kind="pagina" />} />
                  <Route path="paginas/novo" element={<AdminAdForm kind="pagina" />} />
                  <Route path="paginas/importar" element={<AdminAdImport kind="pagina" />} />
                  <Route path="paginas/:id/editar" element={<AdminAdForm kind="pagina" />} />
                  <Route path="colecoes" element={<AdminCollections />} />
                  <Route path="sugestoes" element={<AdminSugestoes />} />
                  <Route path="itens" element={<AdminKit />} />
                  <Route path="aplicacoes" element={<Dashboard embedded />} />
                </Route>

                <Route path="metricas" element={<AdminProductMetricas />} />
                <Route path="andamento" element={<AdminProductSection secao="andamento" />}>
                  <Route index element={<AdminProductSectionIndex secao="andamento" />} />
                  <Route path="tarefas" element={<AdminTarefas />} />
                  <Route path="alteracoes" element={<AdminAlteracoes />} />
                </Route>

                <Route path="configuracoes" element={<AdminProductSection secao="configuracoes" />}>
                  <Route index element={<AdminProductSectionIndex secao="configuracoes" />} />
                  <Route path="versoes" element={<AdminVersoes secao="versoes" />} />
                  <Route path="utm" element={<AdminVersoes secao="utm" />} />
                  <Route path="emails" element={<AdminEmails />} />
                </Route>

                {/* Endereços antigos dentro do produto */}
                <Route path="alunas" element={<AdminAlunasAntigo />} />
                <Route path="anuncios/*" element={<MoveTo to="conteudo/anuncios" />} />
                <Route path="paginas/*" element={<MoveTo to="conteudo/paginas" />} />
                <Route path="colecoes" element={<MoveTo to="conteudo/colecoes" />} />
                <Route path="sugestoes" element={<MoveTo to="conteudo/sugestoes" />} />
                <Route path="itens" element={<MoveTo to="conteudo/itens" />} />
                <Route path="versoes" element={<MoveTo to="configuracoes/versoes" />} />
              </Route>

              {/* Endereços antigos */}
              <Route path="/admin/ads" element={<Navigate to="/admin/produtos/acervo/conteudo/anuncios" replace />} />
              <Route path="/admin/ads/new" element={<Navigate to="/admin/produtos/acervo/conteudo/anuncios/novo" replace />} />
              <Route path="/admin/colecoes" element={<Navigate to="/admin/produtos/acervo/conteudo/colecoes" replace />} />
              <Route path="/admin/kit" element={<Navigate to="/admin/produtos/kit/conteudo/itens" replace />} />
              <Route path="/admin/mentoria" element={<Navigate to="/admin/produtos/mentoria/conteudo/aplicacoes" replace />} />
            </Route>

            {/* Raiz: página inicial do AVVA Hub (área de alunas, mentoria e suporte) */}
            <Route path="/" element={<HubPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
