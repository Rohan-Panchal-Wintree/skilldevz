import { useState } from 'react';
import { Award, ChevronDown, FileText, LayoutDashboard, LogOut, Menu, MessagesSquare, Shield, UserRound, X } from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/Auth';
import { ErrorBox, Logo } from '../components/UI';
import CoursesMenu from '../components/CoursesMenu';
import { brand } from '../utils/format';
import { CurrencySelect } from '../context/Currency';

export function PublicLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <>
    <header className="site-header">
      <div className="shell site-nav">
        <Logo />
        <button className="icon-button mobile-toggle" type="button" onClick={() => setOpen(!open)}
          aria-label={open ? 'Close menu' : 'Open menu'} aria-controls="public-menu" aria-expanded={open}>{open ? <X /> : <Menu />}</button>
        <div className={'public-menu' + (open ? ' nav-open' : '')} id="public-menu">
          <nav className="public-nav" aria-label="Main navigation">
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
    <main id="main-content"><Outlet /></main>
    <footer className="site-footer">
      <div className="shell footer-main">
        <div><Logo inverse /><p>{brand.tagline}</p></div>
        <nav aria-label="Footer"><Link to="/about">About</Link><Link to="/contact">Contact</Link><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link></nav>
      </div>
      <div className="shell footer-bottom">
        <span>© {new Date().getFullYear()} {brand.name}<br />Trade Mentum FZE LLC</span>
        <Link to="/verify">Verify a certificate</Link>
      </div>
    </footer>
  </>;
}
export function StudentLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const staff = ['admin', 'mentor'].includes(user.role);
  async function logout() {
    setBusy(true);
    try { await signOut(); navigate('/'); }
    catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <>
    <header className="app-header"><div className="shell app-nav">
      <Logo to="/dashboard" />
      <nav aria-label="Dashboard" className={'app-links' + (open ? ' nav-open' : '')} onClick={() => setOpen(false)}>
        <NavLink to="/dashboard"><LayoutDashboard size={17} />Dashboard</NavLink>
        <NavLink to="/mentor"><MessagesSquare size={17} />{staff ? 'Mentor inbox' : 'Mentor'}</NavLink>
        <NavLink to="/certificates"><Award size={17} />Certificates</NavLink>
        <NavLink to="/business-reports"><FileText size={17} />Business reports</NavLink>
        {user.role === 'admin' && <NavLink to="/admin"><Shield size={17} />Admin</NavLink>}
      </nav>
      <button className="icon-button mobile-toggle" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <CurrencySelect />
      <details className="profile-menu">
        <summary aria-label="Account menu"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span>{user.name.split(' ')[0]}</span><ChevronDown size={15} /></summary>
        <div><Link to="/profile"><UserRound size={16} />Profile</Link><button disabled={busy} onClick={logout}><LogOut size={16} />Log out</button></div>
      </details>
    </div></header>
    {error && <div className="shell"><ErrorBox error={error} /></div>}
    <main id="main-content"><Outlet /></main>
  </>;
}
