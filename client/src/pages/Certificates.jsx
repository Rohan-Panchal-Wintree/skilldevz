import { useState } from 'react';
import { Award, CalendarDays, Download, ShieldCheck, ShieldX } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Empty, ErrorBox, Loading } from '../components/UI';
import { useData } from '../hooks/useData';
import { apiUrl } from '../services/api';
import { date } from '../utils/format';

export function Certificates() {
  const state = useData('/certificates');
  return <div className="shell page"><div className="section-heading"><span className="eyebrow">ACHIEVEMENTS</span><h1>Your certificates</h1><p>Download a PDF or open the public verification page for any earned certificate.</p></div>
    {state.error ? <ErrorBox error={state.error} retry={state.reload} /> : !state.data ? <Loading /> :
      !state.data.length ? <Empty icon={Award} title="Your first certificate is ahead" text="Complete the lessons and projects, then pass the final exam to earn it.">
        <Link className="button primary" to="/dashboard">Back to dashboard</Link></Empty> :
        <div className="certificate-grid">{state.data.map(item => <article className="card space-card certificate-card" key={item.publicId}>
          <span className="icon-box"><Award size={26} /></span><h2>{item.courseTitle}</h2><p>{item.studentName}</p>
          <div className="meta-line"><span><CalendarDays size={17} />{date(item.completedAt)}</span></div>
          <small>{item.publicId}</small><div><a className="button primary" href={apiUrl('/certificates/' + item.publicId + '/pdf')}><Download size={18} />Download PDF</a>
            <Link className="button secondary" to={'/verify/' + item.publicId}>Verify</Link></div></article>)}</div>}
  </div>;
}

export function Verify() {
  const { id } = useParams();
  const [code, setCode] = useState(id ?? '');
  const navigate = useNavigate();
  const state = useData(id ? '/certificates/verify/' + encodeURIComponent(id) : null);
  function verify(event) {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (value === id) state.reload();
    else navigate('/verify/' + encodeURIComponent(value));
  }
  const certificate = state.data;
  return <div className="shell page narrow verification-page"><div className="section-heading"><span className="icon-box"><ShieldCheck size={26} /></span><h1>Verify a certificate</h1><p>Check the status of a SkillDevz certificate using its unique certificate ID.</p></div>
    <form className="card space-card form-stack" onSubmit={verify}><label>Certificate ID<input value={code} onChange={event => setCode(event.target.value)} required
      placeholder="SP-…" pattern="([sS][pP])-([A-Fa-f0-9\\-]{36})" maxLength={39} /></label><button className="button primary">Verify certificate</button></form>
    {state.loading && <Loading>Verifying certificate…</Loading>}<ErrorBox error={state.error} />
    {certificate && <article className="card space-card certificate-card">
      <span className={'pill ' + (certificate.status === 'issued' ? 'green' : 'red')}>{certificate.status === 'issued' ? <ShieldCheck size={17} /> : <ShieldX size={17} />}{certificate.status === 'issued' ? 'Verified certificate' : 'Revoked certificate'}</span>
      <h2>{certificate.studentName}</h2><p>{certificate.courseTitle}</p><p>Completed {date(certificate.completedAt)}</p><small>{certificate.publicId}</small>
    </article>}
  </div>;
}
