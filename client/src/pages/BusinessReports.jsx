import { useState } from 'react';
import { ChartNoAxesCombined, Download, FileBarChart2, FileText, ShoppingBag } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Empty, ErrorBox, IconList, Loading } from '../components/UI';
import { useAuth } from '../context/Auth';
import { useCurrency } from '../context/Currency';
import { useData } from '../hooks/useData';
import { apiUrl } from '../services/api';
import { money } from '../utils/format';
import { openPayment, paymentNames } from '../services/payment';

const reportsPath = '/business-reports';
const pathFor = report => reportsPath + '/' + report.slug;
const pdf = report => apiUrl('/reports/' + report.slug + '/pdf');

function ReportCover({ report }) {
  return <div className={'report-cover ' + report.accent}>
    <span className="report-cover-label"><FileText size={16} aria-hidden="true" /> {report.format}</span>
    <div className="report-cover-grid" aria-hidden="true"><i /><i /><i /><i /><i /></div>
    <ChartNoAxesCombined className="report-cover-icon" size={53} strokeWidth={1.4} aria-hidden="true" />
  </div>;
}

export function BusinessReports() {
  const { user } = useAuth();
  const { currency } = useCurrency();
  const [owned, setOwned] = useState(false);
  const catalog = useData('/reports');
  const showOwned = Boolean(user && owned);
  const reports = showOwned ? catalog.data?.filter(report => report.purchased) : catalog.data;
  return <>
    <div className="catalog-hero reports-hero"><div className="shell"><div className="icon-box"><FileBarChart2 size={23} /></div>
      <h1>Business reports</h1><p>Explore downloadable benchmarks, cohort analyses, and planning worksheets built with fictional business data.</p></div></div>
    <section className="shell page catalog-section">
      <div className="reports-heading"><h2>{showOwned ? 'Your reports' : 'Available reports'}</h2>
        {user && <button className="button secondary small" type="button" aria-pressed={showOwned} onClick={() => setOwned(!owned)}>
          {showOwned ? 'Show all reports' : 'Show my reports'}</button>}</div>
      {catalog.loading && !catalog.data && <Loading>Loading reports…</Loading>}
      <ErrorBox error={catalog.error} retry={catalog.reload} />
      {reports?.length === 0 && <Empty title={showOwned ? 'Your purchases will appear here' : 'There are no reports available'} text={showOwned ? 'Browse the catalogue to find a report.' : 'Check back for future reports.'} icon={FileText} />}
      <div className="reports-grid">{reports?.map(report => <article className="card catalog-card" key={report.slug}>
        <ReportCover report={report} /><div className="catalog-card-body">
          <span className="pill">{report.category}</span>
          <h3><Link to={pathFor(report)}>{report.title}</Link></h3><p>{report.description}</p>
          <div className="catalog-card-action"><strong>{report.purchased ? 'Purchased' : money(report.prices[currency], currency)}</strong>
            <Link className="button secondary small" to={pathFor(report)}>View report</Link></div>
        </div>
      </article>)}</div>
    </section>
  </>;
}

export function BusinessReport() {
  const { report: slug } = useParams();
  const state = useData('/reports/' + slug);
  const settings = useData('/settings');
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currency } = useCurrency();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [pendingOrder, setPendingOrder] = useState(null);
  if (state.error) return <div className="shell page"><ErrorBox error={state.error} retry={state.reload} /></div>;
  if (!state.data) return <Loading>Loading report…</Loading>;
  const report = state.data;
  const expectedAmount = report.prices[currency];
  const payment = settings.data?.payment;
  const provider = paymentNames[payment];
  const paymentAvailable = settings.data?.paymentAvailable !== false;
  async function checkout(event) {
    event.preventDefault();
    if (busy || !provider || !paymentAvailable || report.purchased) return;
    setBusy(true); setError(null); setPendingOrder(null);
    try {
      const result = await openPayment('report', slug, navigate, { currency, expectedAmount });
      if (result.pending) setPendingOrder({ slug, id: result.orderId });
      if (result.owned) {
        state.reload();
      }
    } catch (failure) {
      setError(failure);
    } finally { setBusy(false); }
  }

  return <div className="shell page report-detail">
    <div className="breadcrumbs"><Link to={reportsPath}>Business reports</Link> / <span>{report.title}</span></div>
    <div className="report-detail-grid">
      <div className="report-detail-main"><ReportCover report={report} />
        <div className="section-heading"><span className="pill">{report.category}</span><h1>{report.title}</h1><p>{report.description}</p></div>
        <div className="card space-card"><h2>Inside the report</h2><IconList items={report.takeaways} /></div>
      </div>
      <aside className="card space-card report-purchase">
        <span className="eyebrow">PDF DOWNLOAD</span><h2>{money(expectedAmount, currency)}</h2>
        {provider && <p>Illustrative report with fictional data. Payment is handled by {provider}.</p>}
        {authLoading ? <Loading>Checking your account…</Loading> : report.purchased ?
          <a className="button primary full" href={pdf(report)}><Download size={18} />Download PDF</a>
        : settings.error ? <ErrorBox error={settings.error} retry={settings.reload} /> : !payment ?
          <Loading>Loading checkout options…</Loading> : !provider ? <p>Payment coming soon</p> :
          !paymentAvailable ? <p>{settings.data.paymentUnavailable || 'Checkout is temporarily unavailable.'}</p> :
          !user ? <Link className="button primary full" to="/login" state={{ returnTo: location.pathname }}>
          <ShoppingBag size={18} />Sign in to buy
        </Link> : <form className="form-stack" onSubmit={checkout}>
          {settings.data.paymentVerification === 'manual' && <p>The PDF is available after payment review.</p>}
          {pendingOrder?.slug === slug && <div className="form-stack">
            <p>GozapPay has reported a payment for this purchase.</p>
            <Link className="button secondary small" to={'/payment/confirmation/' + pendingOrder.id}>View payment status</Link>
          </div>}
          <ErrorBox error={error} />
          {error?.status === 409 && <button type="button" className="text-button" onClick={() => { state.reload(); setError(null); }}>Refresh report price</button>}
          <button className="button primary full" disabled={busy}><ShoppingBag size={18} />{busy ? 'Processing…' : 'Continue to payment'}</button>
        </form>}
      </aside>
    </div>
  </div>;
}
