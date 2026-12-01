import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox, Loading, Success } from '../components/UI';
import { useData } from '../hooks/useData';

export default function PaymentConfirmation() {
  const { order } = useParams();
  const result = useData('/payments/orders/' + encodeURIComponent(order));
  const state = result.data?.state;
  useEffect(() => {
    if (state !== 'pending') return;
    let checks = 0;
    const timer = setInterval(() => {
      result.reload();
      checks++;
      if (checks >= 15) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
  }, [state, result.reload]);

  return <div className="shell page narrow">
    <div className="section-heading"><h1>Payment confirmation</h1>{result.data && <p>{result.data.title}</p>}</div>
    <ErrorBox error={result.error} retry={result.reload} />
    {!state && !result.error && <Loading>Checking your order…</Loading>}
    {state === 'pending' && <div className="card space-card form-stack">
      <h2>Waiting for payment confirmation</h2>
      <p>{result.data.manualReview ? 'Access will appear on your account after we review the payment.' :
        'Access will appear on your account after the payment provider confirms the order.'}</p>
      <button className="button secondary" onClick={result.reload} disabled={result.loading}>Check status</button>
      {result.data.retryPath && <Link className="text-button" to={result.data.retryPath}>Back to checkout</Link>}
    </div>}
    {state === 'refunded' && <div className="card space-card"><h2>Order refunded</h2><p>The payment was refunded. This order no longer grants access.</p></div>}
    {state === 'abandoned' && <div className="card space-card form-stack">
      <h2>Checkout replaced</h2><p>A newer checkout was opened for this purchase.</p>
      <Link className="button secondary" to={result.data.retryPath}>Back to checkout</Link>
    </div>}
    {state === 'duplicate' && <div className="card space-card">
      <h2>Additional payment received</h2><p>This purchase was already unlocked. Contact support to resolve this payment.</p>
    </div>}
    {state === 'failed' && <div className="card space-card form-stack">
      <h2>Payment unsuccessful</h2><p>The payment provider could not complete this order.</p>
      <Link className="button secondary" to={result.data.retryPath}>Return to checkout</Link>
    </div>}
    {state === 'paid' && <><Success>Payment confirmed. Your purchase is ready.</Success>
      <Link className="button primary" to={result.data.kind === 'course' ? '/dashboard' : '/business-reports'}>
        {result.data.kind === 'course' ? 'Open dashboard' : 'Open business reports'}
      </Link>
    </>}
  </div>;
}
