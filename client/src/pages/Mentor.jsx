import { useEffect, useRef, useState } from 'react';
import { CodeXml, ImagePlus, MessageCircle, Plus, Send } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { CodeBlock, Empty, ErrorBox, Loading } from '../components/UI';
import { useAuth } from '../context/Auth';
import { useData } from '../hooks/useData';
import { apiUrl, origin, patch, post, request } from '../services/api';
import { statuses, time } from '../utils/format';

export default function Mentor() {
  const { user } = useAuth();
  const staff = user.role !== 'student';
  const [params, setParams] = useSearchParams();
  const active = params.get('conversation');
  const contextCourse = params.get('course');
  const topic = params.get('topic');
  const list = useData('/chat');
  const conversationPath = active ? '/chat/' + active : null;
  const thread = useData(conversationPath);
  const enrolled = useData(!staff && !contextCourse ? '/learning/dashboard' : null);
  const [socketAvailable, setSocketAvailable] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onDuty, setOnDuty] = useState(false);
  const [showForm, setShowForm] = useState(Boolean(contextCourse));
  const [subject, setSubject] = useState('');
  const [course, setCourse] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const socket = useRef(null);
  const current = useRef(active);
  const present = useRef(false);
  current.current = active;
  present.current = onDuty;

  useEffect(() => {
    const link = io(origin || window.location.origin, { withCredentials: true });
    socket.current = link;
    link.on('connect', () => { setConnected(true); if (present.current) link.emit('mentor:availability', true); list.reload(); thread.reload(); });
    link.on('disconnect', () => { setConnected(false); setSocketAvailable(null); });
    link.on('connect_error', () => setConnected(false));
    link.on('availability', setSocketAvailable);
    link.on('conversation:update', id => {
      list.reload();
      if (id === current.current) thread.reload();
    });
    return () => { link.disconnect(); socket.current = null; };
  }, [list.reload, thread.reload]);

  function changeAvailability(value) {
    setOnDuty(value);
    socket.current?.emit('mentor:availability', value);
  }
  async function start(event) {
    event.preventDefault();
    setError(null); setBusy(true);
    const slug = contextCourse ?? (course || enrolled.data?.courses[0]?.course.slug);
    if (!slug) { setError(new Error('Enroll in a course to start a conversation.')); setBusy(false); return; }
    try {
      const newThread = await post('/chat', { subject, course: slug, topic: topic ?? undefined });
      setParams({ conversation: newThread._id });
      setShowForm(false); setSubject(''); list.reload();
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  const available = socketAvailable ?? list.data?.available ?? false;
  const courses = enrolled.data?.courses ?? [];
  return <div className="shell page mentor-page">
    <div className="dashboard-intro"><div><span className="eyebrow">SUPPORT</span><h1>{staff ? 'Mentor inbox' : 'Ask a mentor'}</h1>
      <p>{staff ? 'Reply to learners and manage the status of each conversation.' :
        available ? 'A mentor is available. Open a conversation or send a message in an existing one.' : 'Mentors are offline. You can leave a ticket. The demo response target is one business day.'}</p></div>
      {staff && <button className={'button ' + (onDuty ? 'secondary' : 'primary')} disabled={!connected} onClick={() => changeAvailability(!onDuty)}>{onDuty ? 'Go offline' : 'Set yourself available'}</button>}
    </div>
    <div className="mentor-layout">
      <aside className="card mentor-list"><div className="mentor-list-head"><h2>Conversations</h2><span className={'pill ' + (available ? 'green' : '')}>{available ? 'Mentor available' : 'Offline tickets'}</span></div>
        {!staff && <button className="button primary full" onClick={() => setShowForm(!showForm)}><Plus size={17} />New conversation</button>}
        {list.loading && !list.data && <Loading />}
        <ErrorBox error={list.error} retry={list.reload} />
        <div className="threads">{list.data?.records.map(item => <button key={item._id} className={active === item._id ? 'active' : ''} onClick={() => { setParams({ conversation: item._id }); setShowForm(false); }}>
          <span><b>{item.subject}</b><small>{staff ? item.user?.name : item.course?.title} · {statuses[item.status]}</small></span>{item.unread > 0 && <i aria-label={item.unread + ' unread'}>{item.unread}</i>}</button>)}</div>
        {list.data?.records.length === 0 && <p className="muted">No conversations yet.</p>}
      </aside>
      <section className="card mentor-main">
        {showForm ? <form className="space-card form-stack" onSubmit={start}><h2>Start a conversation</h2>
          <p>{topic ? 'Your current lesson will be included so the mentor has context.' : 'Choose a course and tell the mentor what you need help with.'}</p>
          {!contextCourse && <label>Course<select value={course || courses[0]?.course.slug || ''} onChange={event => setCourse(event.target.value)} required>
            {!courses.length && <option value="">No enrolled courses</option>}
            {courses.map(item => <option key={item._id} value={item.course.slug}>{item.course.title}</option>)}</select></label>}
          <label>Subject<input required minLength={4} maxLength={160} value={subject} onChange={event => setSubject(event.target.value)} /></label>
          <ErrorBox error={error ?? enrolled.error} />
          <button className="button primary" disabled={busy || (!contextCourse && !courses.length)}>Open {available ? 'conversation' : 'support ticket'}</button></form>
          : thread.data ? <Thread key={active} path={conversationPath} record={thread.data} user={user} staff={staff}
              onUpdate={() => { list.reload(); thread.reload(); }} onRead={list.reload} />
          : active ? thread.error ? <ErrorBox error={thread.error} retry={thread.reload} /> : <Loading>Loading conversation…</Loading>
          : <Empty title="Open a conversation" text={staff ? 'Choose a learner’s thread from the inbox.' : 'Select a thread or start a new conversation.'} icon={MessageCircle} />}
      </section>
    </div>
  </div>;
}

function Thread({ path, record, user, staff, onUpdate, onRead }) {
  const [body, setBody] = useState('');
  const [snippet, setSnippet] = useState('');
  const [showSnippet, setShowSnippet] = useState(false);
  const [file, setFile] = useState(null);
  const [older, setOlder] = useState([]);
  const [hasMore, setHasMore] = useState(record.hasMore);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileField = useRef(null);
  const { conversation, messages } = record;
  const last = messages.at(-1)?._id;
  useEffect(() => {
    if (last) post(path + '/read').then(onRead, () => {});
  }, [last, onRead, path]);

  async function send(event) {
    event.preventDefault(); setError(null); setBusy(true);
    try {
      if (file?.size > 2 * 1024 * 1024) throw new Error('Screenshots must be smaller than 2 MB.');
      const fields = new FormData();
      if (body.trim()) fields.append('body', body);
      if (snippet.trim()) fields.append('snippet', snippet);
      if (file) fields.append('screenshot', file);
      await post(path + '/messages', fields);
      setBody(''); setSnippet(''); setFile(null);
      if (fileField.current) fileField.current.value = '';
      onUpdate();
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  async function update(status) {
    setError(null); setBusy(true);
    try { await patch(path + '/status', { status }); onUpdate(); }
    catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  async function previous() {
    setError(null); setBusy(true);
    try {
      const first = [...older, ...messages][0];
      const more = await request(path + '?before=' + encodeURIComponent(first.createdAt));
      setOlder([...more.messages, ...older]); setHasMore(more.hasMore);
    } catch (failure) { setError(failure); }
    finally { setBusy(false); }
  }
  const history = [...new Map([...older, ...messages].map(item => [item._id, item])).values()];
  return <div className="thread">
    <div className="thread-head"><div><h2>{conversation.subject}</h2><small>{conversation.course?.title}{conversation.topic && ' · ' + conversation.topic.title}</small></div>
      {staff ? <label className="sr-label"><span className="sr-only">Conversation status</span><select disabled={busy} value={conversation.status} onChange={event => update(event.target.value)}>
        <option value="open">Open</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option></select></label> :
        <span className={'pill ' + (conversation.status === 'resolved' ? 'green' : '')}>{statuses[conversation.status]}</span>}
    </div>
    <div className="message-list" aria-live="polite">
      {hasMore && <button className="text-button" onClick={previous} disabled={busy}>Load earlier messages</button>}
      {!history.length && <p className="muted">Share your question and what you’ve tried so far.</p>}
      {history.map(item => <article key={item._id} className={'message' + (item.sender?._id === user.id ? ' mine' : '')}>
        <div><strong>{item.sender?.name ?? 'SkillDevz user'}</strong><small>{time(item.createdAt)}</small></div>
        {item.body && <p className="rich-text">{item.body}</p>}{item.snippet && <CodeBlock>{item.snippet}</CodeBlock>}
        {item.screenshot && <a href={apiUrl(path + '/messages/' + item._id + '/screenshot')} target="_blank" rel="noreferrer">
          <ImagePlus size={16} /> {item.screenshot.name}</a>}
      </article>)}
    </div>
    <ErrorBox error={error} />
    {conversation.status !== 'resolved' ? <form className="message-form" onSubmit={send}>
      <label>Message<textarea rows="3" maxLength={4000} value={body} onChange={event => setBody(event.target.value)} placeholder="Describe the issue or ask a question…" /></label>
      {showSnippet && <label>Code snippet<textarea rows="4" maxLength={7000} value={snippet} onChange={event => setSnippet(event.target.value)} /></label>}
      <div><button className="button ghost small" type="button" aria-expanded={showSnippet} onClick={() => setShowSnippet(!showSnippet)}><CodeXml size={17} />Code snippet</button>
        <label className="button ghost small attachment-button"><ImagePlus size={17} />{file ? file.name : 'Screenshot'}<input ref={fileField} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setFile(event.target.files[0] ?? null)} /></label>
        <button className="button primary small" disabled={busy || (!body.trim() && !snippet.trim() && !file)}><Send size={16} />Send message</button></div>
    </form> : <p className="thread-resolved">This conversation is resolved.</p>}
  </div>;
}
