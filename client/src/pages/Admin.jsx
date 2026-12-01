import { useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, CircleCheck, FolderPlus, Pencil, Plus, Shield, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Empty, ErrorBox, Loading, Success } from '../components/UI';
import { useData } from '../hooks/useData';
import { patch, post } from '../services/api';
import { money } from '../utils/format';

const curriculum = [
  ['courses', 'Courses'], ['modules', 'Modules'], ['topics', 'Topics'], ['exercises', 'Exercises'],
  ['projects', 'Projects'], ['assessments', 'Exams'], ['questions', 'Questions'], ['resources', 'Resources'],
];
const learners = [
  ['users', 'Users'], ['enrollments', 'Enrollments'], ['transactions', 'Transactions'], ['progress', 'Progress'],
  ['submissions', 'Submissions'], ['project-submissions', 'Project submissions'], ['quizzes', 'Exam attempts'], ['certificates', 'Certificates'],
  ['report-transactions', 'Report transactions'], ['checkout-orders', 'Checkout orders'],
  ['transactworld-orders', 'Transactworld orders'],
];
const basics = { course: '', slug: '', title: '', description: '', position: 1 };
const writing = { objectives: [], sections: [{ heading: '', body: '' }], takeaways: [], mistakes: [], tips: [], diagram: [], minutes: 25 };
const practice = {
  title: '', prompt: '', difficulty: 'Easy', starter: '', exampleOutput: '', reference: '', hints: [],
  tests: [{ label: 'Sample', input: '', output: '', hidden: false }], passingScore: 100, attemptLimit: 0,
  type: 'coding', choices: [], correctChoice: 0,
};
const fields = {
  courses: { slug: '', title: '', subtitle: '', description: '', cover: '/python-course.png', level: 'Beginner', duration: '', outcomes: [], prerequisites: [], skills: [], published: false, instructor: { name: '', role: '', bio: '' } },
  modules: { ...basics, kind: 'lessons' },
  topics: { ...basics, module: '', preview: false, ...writing },
  exercises: { course: '', topic: '', ...practice },
  projects: { ...basics, module: '', ...writing, ...practice, difficulty: 'Project', requirements: [], steps: [], criteria: [] },
  assessments: { course: '', module: '', title: '', passingScore: 70, attemptLimit: 0, minutes: 35 },
  questions: { assessment: '', position: 1, prompt: '', options: ['', '', '', ''], answer: 0, explanation: '' },
};
const choices = {
  kind: ['lessons', 'projects', 'exam'],
  difficulty: ['Easy', 'Medium', 'Project'],
  type: ['coding', 'debugging', 'fill-in', 'prediction', 'scenario'],
};
const descriptions = {
  position: 'Unique order within the course or exam.', attemptLimit: 'Use 0 for unlimited attempts.',
  answer: 'Index of the correct option (0–3).', correctChoice: 'Index for a concept check (0–3).',
  reference: 'Optional sample Python shown only in mock mode.', tests: 'Use JSON objects with label, input, output, and hidden. Optional checks map variable names to expected values.',
  sections: 'Each JSON item has a heading and body, with optional code and output.',
};
const label = key => (key[0].toUpperCase() + key.slice(1)).replace(/[A-Z]/g, (char, index) => index ? ' ' + char.toLowerCase() : char);
const stringify = value => JSON.stringify(value, null, 2);
const titleFor = item => item.title ?? item.prompt ?? item.name ?? item.publicId ?? item.reference ?? item.subject ?? item._id;

export default function Admin() {
  const [collection, setCollection] = useState('overview');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [pricing, setPricing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(null);
  const analytics = useData('/admin/analytics');
  const table = useData(collection === 'overview' ? null : '/admin/' + collection + '?page=' + page);
  const settings = useData(collection === 'transactworld-orders' ? '/settings' : null);
  const manualPayments = settings.data?.paymentAvailable && settings.data.paymentVerification === 'manual';
  const names = Object.fromEntries([...curriculum, ...learners]);
  const totals = [
    [Users, 'Registered students', analytics.data?.users], [BookOpen, 'Active enrollments', analytics.data?.enrollments],
    [Wallet, 'Paid transactions', analytics.data?.paid], [CircleCheck, 'Courses completed', analytics.data?.completed],
  ];
  function select(key) {
    setCollection(key); setPage(1); setEditing(null); setPricing(null); setViewing(null); setError(null); setNotice('');
  }
  function refresh(message) { setEditing(null); setPricing(null); setNotice(message); setViewing(null); table.reload(); analytics.reload(); }
  async function revoke(row) {
    setError(null);
    try { await post('/admin/certificates/' + row._id + '/revoke'); refresh('Certificate revoked.'); }
    catch (failure) { setError(failure); }
  }
  return <div className="shell page admin-page">
    <div className="dashboard-intro"><div><span className="eyebrow">ADMINISTRATION</span><h1>Admin dashboard</h1><p>Manage the curriculum and review learner activity.</p></div>
      <Link className="button secondary" to="/mentor">Open mentor inbox</Link></div>
    <div className="admin-layout">
      <aside className="card admin-nav" aria-label="Admin sections">
        <button className={collection === 'overview' ? 'active' : ''} onClick={() => select('overview')}><Shield size={17} />Overview</button>
        <h2>Curriculum</h2>{curriculum.map(([key, name]) => <button key={key} className={collection === key ? 'active' : ''} onClick={() => select(key)}>{name}</button>)}
        <h2>Learners</h2>{learners.map(([key, name]) => <button key={key} className={collection === key ? 'active' : ''} onClick={() => select(key)}>{name}</button>)}
      </aside>
      <div className="admin-content">
        {collection === 'overview' ? <>
          <ErrorBox error={analytics.error} retry={analytics.reload} />
          <div className="admin-metrics stats-grid">{totals.map(([Icon, name, value]) => <div className="card stat-card" key={name}><span className="icon-box"><Icon size={20} /></span><strong>{value ?? '—'}</strong><span>{name}</span></div>)}</div>
          {analytics.data && <section className="card space-card"><h2>Platform activity</h2><dl className="analytics-list">
            <div><dt>Declined demo payments</dt><dd>{analytics.data.declined}</dd></div><div><dt>Issued certificates</dt><dd>{analytics.data.issued}</dd></div>
            <div><dt>Open mentor conversations</dt><dd>{analytics.data.conversations}</dd></div></dl></section>}
        </> : <>
          <div className="admin-record-head"><div><h2>{names[collection]}</h2><p>{table.data?.total ?? '—'} records</p></div>
            {fields[collection] && <button className="button primary small" onClick={() => { setEditing({}); setPricing(null); setViewing(null); setNotice(''); }}><Plus size={17} />Add record</button>}
            {['resources', 'certificates'].includes(collection) && <button className="button primary small" onClick={() => { setEditing({}); setViewing(null); setNotice(''); }}>
              <FolderPlus size={17} />{collection === 'resources' ? 'Upload resource' : 'Issue certificate'}</button>}
          </div>
          <ErrorBox error={error ?? table.error} retry={table.error ? table.reload : undefined} />
          {notice && <Success>{notice}</Success>}
          {pricing && <PricingEditor key={pricing._id} course={pricing} onClose={() => setPricing(null)} onSaved={refresh} />}
          {editing && (fields[collection] ? <RecordEditor key={collection + (editing._id ?? '-new')} collection={collection} item={editing} onClose={() => setEditing(null)} onSaved={refresh} /> :
            <AdminAction collection={collection} onClose={() => setEditing(null)} onSaved={refresh} />)}
          {viewing && <div className="card space-card record-view"><h3>Record details</h3><pre>{stringify(viewing)}</pre>
            <button className="button secondary small" onClick={() => setViewing(null)}>Close record</button></div>}
          {viewing && manualPayments && (['open', 'abandoned'].includes(viewing.state) || (viewing.state === 'paid' && viewing.reviewedAt)) &&
            <PaymentReview key={viewing.attempt} order={viewing} onSaved={refresh} />}
          {!table.data && table.loading ? <Loading /> : table.data?.records.length === 0 ? <Empty title="There are no records yet" text="Records for this section will appear here." /> :
            <div className="card admin-table-wrap"><table className="admin-table"><thead><tr><th scope="col">Record</th><th scope="col">Details</th><th scope="col">Actions</th></tr></thead>
              <tbody>{table.data?.records.map(row => <tr key={row._id}>
                <td><strong>{titleFor(row)}</strong><small>{row._id}</small></td>
                <td>{collection === 'courses' ? Object.entries(row.prices).map(([currency, amount]) => money(amount, currency)).join(' / ') :
                  row.email || row.status || row.state || row.kind || row.type || (row.score !== undefined ? row.score + '% score' : row.position ? 'Position ' + row.position : '—')}</td>
                <td><button className="text-button" onClick={() => { setEditing(null); setPricing(null); setViewing(row); }}>
                  {manualPayments && ['open', 'abandoned'].includes(row.state) ? 'Review payment' : 'View'}</button>
                  {fields[collection] && <button className="text-button" onClick={() => { setViewing(null); setPricing(null); setEditing(row); setNotice(''); }}><Pencil size={15} />Edit</button>}
                  {collection === 'courses' && <button className="text-button" onClick={() => {
                    setEditing(null); setViewing(null); setPricing(row); setNotice('');
                    requestAnimationFrame(() => document.getElementById('course-price-EUR')?.focus());
                  }}>Edit prices</button>}
                  {collection === 'certificates' && row.status === 'issued' && <button className="text-button" onClick={() => revoke(row)}>Revoke</button>}</td>
              </tr>)}</tbody></table>
              {table.data?.total > 25 && <div className="pagination"><button className="button secondary small" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} />Previous</button>
                <span>Page {page}</span><button className="button secondary small" disabled={page * 25 >= table.data.total} onClick={() => setPage(page + 1)}>Next <ChevronRight size={16} /></button></div>}
            </div>}
        </>}
      </div>
    </div>
  </div>;
}

function PaymentReview({ order, onSaved }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await post('/payments/orders/' + order._id + '/review', {
        reference: order.attempt,
        paymentId: String(fields.get('paymentId')).trim(),
        amount: Math.round(Number(fields.get('amount')) * 100),
        currency: fields.get('currency'),
        captured: fields.has('captured'),
      });
      onSaved('Payment verified. The purchase is available to the customer.');
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  async function closeUnpaid(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await post('/payments/orders/' + order._id + '/close-unpaid', {
        reference: order.attempt, confirmedUnpaid: fields.has('confirmedUnpaid'),
      });
      onSaved('Unpaid attempt closed. The customer can start a new payment.');
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <>
  <form className="card space-card form-stack" onSubmit={submit}>
    <h3>Review {order.title}</h3>
    <p>Find this merchant transaction ID in the gateway dashboard and enter its captured payment details.</p>
    <label>Merchant transaction ID<input value={order.attempt} readOnly /></label>
    <p>Order total {money(order.amount, order.currency)}</p>
    <ErrorBox error={error} />
    <div className="form-row">
      <label>Gateway payment ID<input name="paymentId" inputMode="numeric" pattern="[0-9]{1,32}" required /></label>
      <label>Captured amount<input name="amount" type="number" min="0.01" max="10000" step="0.01" required /></label>
      <label>Captured currency<select name="currency" defaultValue="" required>
        <option value="" disabled>Select currency</option><option>EUR</option><option>AED</option><option>USD</option>
      </select></label>
    </div>
    <label><span><input name="captured" type="checkbox" required /> I confirmed the payment was captured in the gateway dashboard.</span></label>
    <div><button className="button primary" disabled={busy}>{busy ? 'Confirming…' : 'Confirm payment'}</button></div>
  </form>
  {order.state === 'open' && !order.gatewayPaymentId && <form className="card space-card form-stack" onSubmit={closeUnpaid}>
    <h3>Close unpaid attempt</h3>
    <label><span><input name="confirmedUnpaid" type="checkbox" required /> I checked this reference in GozapPay and confirmed the attempt is closed with no payment captured.</span></label>
    <div><button className="button secondary" disabled={busy}>Close unpaid attempt</button></div>
  </form>}
  </>;
}

function RecordEditor({ collection, item, onClose, onSaved }) {
  const template = fields[collection];
  const addingCourse = collection === 'courses' && !item._id;
  const [form, setForm] = useState(() => Object.fromEntries(Object.entries(template).map(([key, value]) =>
    [key, typeof value === 'object' ? stringify(item[key] ?? value) : item[key] ?? value])));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  async function submit(event) {
    event.preventDefault(); setError(null); setBusy(true);
    const prices = addingCourse ? readPrices(new FormData(event.currentTarget)) : undefined;
    try {
      const data = Object.fromEntries(Object.entries(form).map(([key, value]) => {
        if (typeof template[key] === 'object') {
          try { return [key, JSON.parse(value)]; }
          catch { throw new Error('Enter valid JSON for ' + label(key) + '.'); }
        }
        return [key, typeof template[key] === 'number' ? Number(value) : value];
      }));
      if (collection === 'courses' && !data.subtitle) delete data.subtitle;
      if (prices) data.prices = prices;
      if (item._id) await patch('/admin/' + collection + '/' + item._id, data);
      else await post('/admin/' + collection, data);
      onSaved(item._id ? 'Record updated.' : 'Record added.');
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <form className="card space-card admin-editor" onSubmit={submit}><h3>{item._id ? 'Edit record' : 'Add record'}</h3><ErrorBox error={error} />
    <div className="form-row admin-fields">{Object.entries(template).map(([key, type]) => {
      const multi = typeof type === 'object' || ['description', 'prompt', 'reference', 'starter', 'exampleOutput', 'explanation'].includes(key);
      return <label key={key} className={multi ? 'wide-field' : ''}>{label(key)}
        {typeof type === 'boolean' ? <input type="checkbox" checked={form[key]} onChange={event => set(key, event.target.checked)} /> :
          choices[key] ? <select value={form[key]} onChange={event => set(key, event.target.value)}>{choices[key].map(value => <option key={value}>{value}</option>)}</select> :
          multi ? <textarea rows={typeof type === 'object' ? 5 : 3} spellCheck={typeof type !== 'object'} value={form[key]} onChange={event => set(key, event.target.value)} /> :
          <input type={typeof type === 'number' ? 'number' : 'text'} value={form[key]} onChange={event => set(key, event.target.value)} />}
        {descriptions[key] && <small>{descriptions[key]}</small>}
      </label>;
    })}</div>
    {addingCourse && <PriceInputs prices={{ EUR: 1000, AED: 4000, USD: 1000 }} />}
    <div className="exam-controls"><button className="button primary" disabled={busy}>Save record</button><button className="button secondary" type="button" onClick={onClose}>Cancel</button></div>
  </form>;
}

function readPrices(form) {
  return Object.fromEntries(['EUR', 'AED', 'USD'].map(currency => [currency, Math.round(Number(form.get(currency)) * 100)]));
}

function PriceInputs({ prices }) {
  return <div className="form-row">
    <label>EUR price<input id="course-price-EUR" name="EUR" type="number" min="10" max="500" step="0.01" required defaultValue={prices.EUR / 100} /></label>
    <label>AED price<input name="AED" type="number" min="1" max="10000" step="0.01" required defaultValue={prices.AED / 100} /></label>
    <label>USD price<input name="USD" type="number" min="10" max="500" step="0.01" required defaultValue={prices.USD / 100} /></label>
  </div>;
}

function PricingEditor({ course, onClose, onSaved }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = readPrices(new FormData(event.currentTarget));
    setBusy(true); setError(null);
    try {
      await patch('/admin/courses/' + course._id + '/prices', data);
      onSaved('Prices updated on the storefront.');
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <form className="card space-card form-stack" onSubmit={submit}>
    <h3>Edit prices for {course.title}</h3>
    <p>New checkouts use the saved price in the selected currency.</p>
    <ErrorBox error={error} /><PriceInputs prices={course.prices} />
    <div className="exam-controls"><button className="button primary" disabled={busy}>Save prices</button>
      <button className="button secondary" type="button" onClick={onClose}>Cancel</button></div>
  </form>;
}

function AdminAction({ collection, onClose, onSaved }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const upload = collection === 'resources';
  async function submit(event) {
    event.preventDefault(); setError(null); setBusy(true);
    const fields = new FormData(event.currentTarget);
    try {
      if (upload) await post('/admin/resources/upload', fields);
      else await post('/admin/certificates/issue', Object.fromEntries(fields));
      onSaved(upload ? 'Resource uploaded.' : 'Certificate issued.');
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  return <form className="card space-card form-stack" onSubmit={submit}><h3>{upload ? 'Upload resource' : 'Issue certificate'}</h3>
    <p>{upload ? 'Add a course-wide or lesson-specific file up to 2 MB.' : 'Issue or restore a certificate for a student who has completed the course.'}</p>
    <ErrorBox error={error} /><label>Course ID<input name="course" required pattern="[a-fA-F0-9]{24}" /></label>
    {upload ? <><label>Topic ID (optional)<input name="topic" pattern="[a-fA-F0-9]{24}" /></label>
      <label>Resource file<input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv" /></label></> :
      <label>Student ID<input name="user" required pattern="[a-fA-F0-9]{24}" /></label>}
    <div className="exam-controls"><button className="button primary" disabled={busy}>{upload ? 'Upload' : 'Issue certificate'}</button><button className="button secondary" type="button" onClick={onClose}>Cancel</button></div>
  </form>;
}
