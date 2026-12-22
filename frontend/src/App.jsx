import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';

// Code-splitting por rota: cada tela é baixada somente quando acessada.
const Login = lazy(() => import('./pages/Login'));
const Cadastro = lazy(() => import('./pages/Cadastro'));
const EsqueciSenha = lazy(() => import('./pages/EsqueciSenha'));
const RedefinirSenha = lazy(() => import('./pages/RedefinirSenha'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Movimentacoes = lazy(() => import('./pages/Movimentacoes'));
const Contas = lazy(() => import('./pages/Contas'));
const ContasFixas = lazy(() => import('./pages/ContasFixas'));
const Transferencias = lazy(() => import('./pages/Transferencias'));
const Categorias = lazy(() => import('./pages/Categorias'));
const Orcamentos = lazy(() => import('./pages/Orcamentos'));
const Metas = lazy(() => import('./pages/Metas'));
const Relatorios = lazy(() => import('./pages/Relatorios'));
const Notificacoes = lazy(() => import('./pages/Notificacoes'));
const Perfil = lazy(() => import('./pages/Perfil'));

function Private({ children }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function PublicOnly({ children }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <PageLoader />;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/cadastro" element={<PublicOnly><Cadastro /></PublicOnly>} />
        <Route path="/esqueci-senha" element={<PublicOnly><EsqueciSenha /></PublicOnly>} />
        <Route path="/redefinir-senha" element={<RedefinirSenha />} />
        <Route element={<Private><Layout /></Private>}>
          <Route index element={<Dashboard />} />
          <Route path="receitas" element={<Movimentacoes key="receita" tipo="receita" />} />
          <Route path="despesas" element={<Movimentacoes key="despesa" tipo="despesa" />} />
          <Route path="movimentacoes" element={<Movimentacoes key="todas" />} />
          <Route path="contas-fixas" element={<ContasFixas />} />
          <Route path="contas" element={<Contas />} />
          <Route path="transferencias" element={<Transferencias />} />
          <Route path="categorias" element={<Categorias />} />
          <Route path="orcamentos" element={<Orcamentos />} />
          <Route path="metas" element={<Metas />} />
          <Route path="relatorios" element={<Relatorios />} />
          <Route path="notificacoes" element={<Notificacoes />} />
          <Route path="perfil" element={<Perfil />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
