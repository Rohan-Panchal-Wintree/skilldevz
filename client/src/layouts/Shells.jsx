import { Suspense, useState } from 'react';
import { Award, ChevronDown, FileText, LayoutDashboard, LogOut, Menu, MessagesSquare, Shield, UserRound, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { ErrorBox, Loading, Logo } from '../components/UI';
import CoursesMenu from '../components/CoursesMenu';
import { brand } from '../utils/format';
import { CurrencySelect } from '../context/Currency';

export function PublicLayout() {
  const { user } = useAuth();
  const { key } = useLocation();
  const [openedAt, setOpenedAt] = useState(null);
  const open = openedAt === key;
  const close = () => setOpenedAt(null);
  return <>
    <header className="site-header">
      <div className="shell site-nav">
        <Logo />
        <button className="icon-button mobile-toggle" type="button" onClick={() => setOpenedAt(open ? null : key)}
          aria-label={open ? 'Close menu' : 'Open menu'} aria-controls="public-menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        <div className={'public-menu' + (open ? ' nav-open' : '')} id="public-menu">
          <nav className="public-nav" aria-label="Main navigation">
            <NavLink to="/" end onClick={close}>Home</NavLink>
            <NavLink to="/about" onClick={close}>About Us</NavLink>
            <Link to="/#how-it-works" onClick={close}>How it works</Link>
            <CoursesMenu onNavigate={close} />
            <Link to="/business-reports" onClick={close}>Business reports</Link>
            <Link to="/#faq" onClick={close}>FAQ</Link>
          </nav>
          <div className="nav-actions">
            {user ? <Link className="button primary small" to="/dashboard" onClick={close}>Dashboard</Link> : <>
              <Link className="button ghost small" to="/login" onClick={close}>Log in</Link>
              <Link className="button primary small" to="/register" onClick={close}>Get started</Link>
            </>}
          </div>
        </div>
        <CurrencySelect />
      </div>
    </header>
    <main id="main-content"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
    <footer className="site-footer">
      <div className="shell footer-main">
        <div><Logo inverse /><p>{brand.tagline}</p></div>
        <nav aria-label="Footer"><Link to="/about">About Us</Link><Link to="/contact">Contact</Link><Link to="/terms">Terms and Conditions</Link><Link to="/privacy">Privacy Policy</Link></nav>
      </div>
      <div className="shell footer-bottom">
        <span>© {new Date().getFullYear()} {brand.name}<br />Trade Mentum FZE LLC</span>
        <div className="footer-utilities">
          <Link to="/verify">Verify a certificate</Link>
          <img src="/mastercard.svg" alt="Mastercard" width="62" height="48" />
        </div>
      </div>
    </footer>
  </>;
}
export function StudentLayout() {
  const { user, signOut } = useAuth();
  const { key } = useLocation();
  const [openedAt, setOpenedAt] = useState(null);
  const open = openedAt === key;
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const staff = ['admin', 'mentor'].includes(user.role);
  async function logout() {
    setBusy(true);
    try { await signOut(); window.location.replace('/'); }
    catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <div className="dashboard-area">
    <div className="shell page dashboard-shell">
      <aside className={'card dashboard-sidebar' + (open ? ' expanded' : '')}>
        <button className="dashboard-menu-toggle" type="button" aria-expanded={open} aria-controls="dashboard-links"
          onClick={() => setOpenedAt(open ? null : key)}>
          Dashboard menu <ChevronDown size={17} aria-hidden="true" />
        </button>
        <nav aria-label="Dashboard" className="dashboard-links" id="dashboard-links">
          <NavLink to="/dashboard"><LayoutDashboard size={17} />Dashboard</NavLink>
          <NavLink to="/mentor"><MessagesSquare size={17} />{staff ? 'Mentor inbox' : 'Mentor'}</NavLink>
          <NavLink to="/certificates"><Award size={17} />Certificates</NavLink>
          <NavLink to="/business-reports"><FileText size={17} />Business reports</NavLink>
          {user.role === 'admin' && <NavLink to="/admin"><Shield size={17} />Admin</NavLink>}
          <div className="dashboard-account">
            <NavLink to="/profile"><UserRound size={17} />Profile</NavLink>
            <button type="button" disabled={busy} onClick={logout}><LogOut size={17} />Log out</button>
          </div>
          <ErrorBox error={error} />
        </nav>
      </aside>
      <div className="dashboard-content"><Suspense fallback={<Loading />}><Outlet /></Suspense></div>
    </div>
  </div>;
}
