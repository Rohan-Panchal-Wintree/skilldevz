import { useState } from 'react';
import { BookOpen, CodeXml, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBox, Loading, Success } from '../components/UI';
import { useAuth } from '../context/Auth';
import { redirectPath } from '../utils/format';
import { post } from '../services/api';

const copy = {
  login: ['Welcome back', 'Sign in to pick up where you left off.', 'Log in'],
  register: ['Create your account', 'Start building practical skills.', 'Create account'],
  'forgot-password': ['Reset your password', 'Enter the email address associated with your account.', 'Continue'],
};
export function AuthPage({ kind }) {
  const { user, authenticate, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const target = redirectPath(location.state?.returnTo);
  const [show, setShow] = useState(false);
  const [fields, setFields] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, subtitle, action] = copy[kind];
  const change = event => setFields({ ...fields, [event.target.name]: event.target.value });
  if (loading) return <Loading />;
  if (user && kind !== 'forgot-password') return <div className="shell page"><Link className="button primary" to={target}>Continue to your account</Link></div>;
  async function submit(event) {
    event.preventDefault();
    setError(null);
    setMessage('');
    setBusy(true);
    try {
      if (kind === 'forgot-password') setMessage((await post('/auth/forgot-password', { email: fields.email })).message);
      else {
        if (kind === 'register' && fields.password !== fields.confirmPassword) throw new Error('The passwords must match.');
        const data = kind === 'register' ? fields : { email: fields.email, password: fields.password };
        const signedIn = await authenticate(kind, data);
        const destination = target === '/dashboard' && signedIn.role === 'admin' ? '/admin' : target;
        navigate(destination, { replace: true });
      }
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <div className="auth-wrap shell">
    <div className="auth-aside"><div className="icon-box"><CodeXml size={29} /></div><h2>Learn by doing.</h2>
      <p>Read a concept, write the code, and see what you can do with it.</p>
      <div><BookOpen size={20} /> Written lessons and worked examples</div><div><ShieldCheck size={20} /> Guided practice with feedback</div>
    </div>
    <form className="auth-form card" onSubmit={submit}>
      <span className="icon-box"><LockKeyhole size={21} /></span><h1>{title}</h1><p>{subtitle}</p>
      <ErrorBox error={error} />{message && <Success>{message}</Success>}
      {kind === 'register' && <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100} value={fields.name} onChange={change} /></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} value={fields.email} onChange={change} /></label>
      {kind !== 'forgot-password' && <>
        <label>Password<span className="password-field"><input name="password" type={show ? 'text' : 'password'} autoComplete={kind === 'register' ? 'new-password' : 'current-password'} required minLength={8} maxLength={72} value={fields.password} onChange={change} />
          <button className="icon-button" type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
        {kind === 'register' ? <label>Confirm password<input name="confirmPassword" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={72} value={fields.confirmPassword} onChange={change} /></label>
        : <Link className="form-link" to="/forgot-password" state={{ returnTo: target }}>Forgot password?</Link>}
      </>}
      <button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : action}</button>
      <p className="form-footer">{kind === 'login' ? <>New to SkillDevz? <Link to="/register" state={{ returnTo: target }}>Create an account</Link></>
        : <>{kind === 'register' && 'Already have an account? '}<Link to="/login" state={{ returnTo: target }}>Log in</Link></>}</p>
    </form>
  </div>;
}

export function Profile() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user.name);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    try { await updateProfile({ name }); setSaved(true); }
    catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <div className="shell page narrow"><div className="section-heading"><h1>Your profile</h1><p>Manage the name displayed in your account and on future certificates.</p></div>
    <form className="card space-card form-stack" onSubmit={submit}>
      <ErrorBox error={error} />{saved && <Success>Profile updated.</Success>}
      <label>Full name<input required minLength={2} maxLength={100} value={name} onChange={event => { setName(event.target.value); setSaved(false); }} /></label>
      <label>Email address<input readOnly value={user.email} /></label>
      <button className="button primary" disabled={busy}>Save profile</button>
    </form></div>;
}
