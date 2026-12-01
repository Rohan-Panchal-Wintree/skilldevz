import { AlertCircle, Check, CircleHelp, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { brand } from '../utils/format';

export function Logo({ to = '/', inverse = false }) {
  return <Link to={to} className={'wordmark' + (inverse ? ' inverse' : '')}>
    <span className="wordmark-image"><img src="/SkillDevz_Logo.png" alt={brand.name} width="2172" height="724" /></span>
  </Link>;
}
export function Loading({ children = 'Loading…' }) {
  return <div className="loading" role="status"><LoaderCircle size={19} className="spinner" />{children}</div>;
}
export function ErrorBox({ error, retry }) {
  if (!error) return null;
  return <div className="error-box" role="alert"><AlertCircle size={19} /><span>{error.message ?? error}</span>
    {retry && <button type="button" className="text-button" onClick={retry}>Retry</button>}
  </div>;
}
export function Success({ children }) {
  return <div className="success-box" role="status"><Check size={18} />{children}</div>;
}
export function Empty({ title, text, children, icon: Icon = CircleHelp }) {
  return <div className="empty card"><span className="icon-box"><Icon size={23} /></span><h2>{title}</h2><p>{text}</p>{children}</div>;
}
export function Progress({ value, label = 'Course progress' }) {
  return <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
    <span style={{ width: value + '%' }} />
  </div>;
}
export function IconList({ items, icon: Icon = Check }) {
  return <ul className="icon-list">{items?.map((item, index) => <li key={index}><Icon size={17} aria-hidden="true" /> <span>{item}</span></li>)}</ul>;
}
export function CodeBlock({ children, className = '' }) {
  return <pre className={'code-block ' + className}><code>{children}</code></pre>;
}
