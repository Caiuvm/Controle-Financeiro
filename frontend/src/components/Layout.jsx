import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import Icon from './Icon';

const NAV = [
  {
    titulo: 'Dia a dia',
    itens: [
      { to: '/', label: 'Dashboard', icon: 'home', end: true },
      { to: '/receitas', label: 'Receitas', icon: 'receita' },
      { to: '/despesas', label: 'Despesas', icon: 'despesa' },
      { to: '/contas-fixas', label: 'Contas fixas', icon: 'calendar' },
    ],
  },
  {
    titulo: 'Planejamento',
    itens: [
      { to: '/orcamentos', label: 'Orçamentos', icon: 'pie' },
      { to: '/metas', label: 'Metas', icon: 'target' },
      { to: '/relatorios', label: 'Relatórios', icon: 'chart' },
    ],
  },
  {
    titulo: 'Meu dinheiro',
    itens: [
      { to: '/contas', label: 'Contas e carteiras', icon: 'wallet' },
      { to: '/transferencias', label: 'Transferências', icon: 'repeat' },
      { to: '/categorias', label: 'Categorias', icon: 'tag' },
    ],
  },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const { data: notif } = useQuery({
    queryKey: ['notificacoes'],
    queryFn: () => api.get('/notificacoes'),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <div className={`app ${menuOpen ? 'app--menu-open' : ''}`}>
      <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
      <aside className="sidebar" aria-label="Menu principal">
        <div className="brand">
          <span className="brand__logo"><Icon name="chart" size={18} /></span>
          <span>Controle Financeiro</span>
        </div>
        <nav>
          {NAV.map((grupo) => (
            <div key={grupo.titulo} className="nav-group" role="group" aria-label={grupo.titulo}>
              <span className="nav-group__title" aria-hidden="true">{grupo.titulo}</span>
              {grupo.itens.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar__footer">
          <NavLink to="/perfil" className="nav-link">
            <Icon name="user" />
            <span className="truncate">{user?.nome}</span>
          </NavLink>
          <button type="button" className="nav-link" onClick={logout}>
            <Icon name="logout" />
            <span>Sair</span>
          </button>
        </div>
      </aside>
      <div className="backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />

      <div className="main">
        <header className="topbar">
          <button type="button" className="btn-icon topbar__menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu">
            <Icon name="menu" />
          </button>
          <span className="topbar__title">Olá, {user?.nome?.split(' ')[0]}</span>
          <Link to="/notificacoes" className="btn-icon bell" aria-label={`Notificações (${notif?.naoLidas ?? 0} não lidas)`}>
            <Icon name="bell" />
            {notif?.naoLidas > 0 && <span className="bell__count">{notif.naoLidas > 9 ? '9+' : notif.naoLidas}</span>}
          </Link>
        </header>
        <main id="conteudo" className="content">
          <Outlet />
        </main>
      </div>

      {/* Celular: as telas do dia a dia ao alcance do polegar */}
      <nav className="bottom-nav" aria-label="Atalhos">
        {NAV[0].itens.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="bottom-nav__item">
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button type="button" className="bottom-nav__item" onClick={() => setMenuOpen(true)}>
          <Icon name="menu" />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
