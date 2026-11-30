import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/UI';
import { useData } from '../hooks/useData';
import { useCurrency } from '../context/Currency';
import { openPayment } from '../services/payment';
import { coursePath, fullTitle, learnPath, money } from '../utils/format';

export default function Checkout() {
  const { course: slug } = useParams();
  const result = useData('/courses/' + slug);
  const settings = useData('/settings');
  const { currency } = useCurrency();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (result.error || settings.error) return <div className="shell page"><ErrorBox error={result.error ?? settings.error} retry={result.error ? result.reload : settings.reload} /></div>;
  if (!result.data || !settings.data) return <Loading>Loading checkout…</Loading>;
  const { course, enrolled } = result.data;
  const expectedAmount = course.prices[currency];
  const paymentEnabled = settings.data.payment === 'stripe';
  async function submit(event) {
    event.preventDefault();
    if (busy || !paymentEnabled || enrolled) return;
    setBusy(true);
    setError(null);
    try {
      if ((await openPayment('course', slug, navigate, { currency, expectedAmount })).owned) {
        navigate(learnPath(course), { replace: true });
      }
    } catch (failure) {
      setError(failure);
    } finally { setBusy(false); }
  }
  return <div className="shell page checkout"><div className="breadcrumbs"><Link to={coursePath(course)}>{course.title}</Link> / <span>Checkout</span></div>
    <div className="section-heading"><h1>Course checkout</h1></div>
    <div className="checkout-grid">
      <div className="card space-card">
        {enrolled ? <Link className="button primary full" to={learnPath(course)}>Open course</Link> :
          !paymentEnabled ? <h2>Payment coming soon</h2> : <form className="form-stack" onSubmit={submit}>
            <div className="demo-notice"><LockKeyhole size={18} /><div><strong>Secure checkout</strong><p>Continue to Stripe to pay.</p></div></div>
            <ErrorBox error={error} />
            {error?.status === 409 && <button type="button" className="text-button" onClick={() => { result.reload(); setError(null); }}>Refresh order total</button>}
            <button className="button primary full" disabled={busy || result.loading}><LockKeyhole size={18} />
              {busy ? 'Opening checkout…' : 'Continue to payment'}</button>
          </form>}
      </div>
      <aside className="card order-card"><h2>Order summary</h2><img src={course.cover} alt="" /><h3>{fullTitle(course)}</h3><p>{course.duration} · {result.data.modules.length} modules</p>
        <div><span>Total</span><strong>{money(expectedAmount, currency)}</strong></div></aside>
    </div>
  </div>;
}
