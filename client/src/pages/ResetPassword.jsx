import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, Success } from '../components/UI';
import { useAuth } from '../context/Auth';
import { post } from '../services/api';

export default function ResetPassword() {
  const { clearUser } = useAuth();
  const [token] = useState(() => window.location.hash.slice(1));
  const [error, setError] = useState(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const valid = /^[a-f\d]{64}$/.test(token);

  async function submit(event) {
    event.preventDefault();
    setError(null); setBusy(true);
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (fields.password !== fields.confirmPassword) throw new Error('The passwords must match.');
      await post('/auth/reset-password', { ...fields, token });
      clearUser();
      setChanged(true);
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <div className="shell page narrow">
    <div className="section-heading"><h1>Choose a new password</h1></div>
    {changed ? <><Success>Your password has been changed. Sign in with the new password.</Success><Link className="button primary" to="/login">Log in</Link></> :
      !valid ? <><ErrorBox error="Open the link sent to your email, or request a new one." /><Link className="button primary" to="/forgot-password">Request a reset link</Link></> :
      <form className="card space-card form-stack" onSubmit={submit}>
        <ErrorBox error={error} />
        <label>New password<input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <label>Confirm new password<input type="password" name="confirmPassword" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Reset password'}</button>
      </form>}
  </div>;
}
