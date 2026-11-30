import { lazy, Suspense, useState } from 'react';
import { Award, BookOpen, CheckCircle2, ChevronDown, Circle, Clock3, FileDown, Layers3, Lightbulb, List, LockKeyhole, MessageCircle, PanelRight, Terminal } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ErrorBox, IconList, Loading, Progress } from '../components/UI';
import Drawer from '../components/Drawer';
import { useData } from '../hooks/useData';
import { apiUrl } from '../services/api';
import { coursePath, learnPath, statuses } from '../utils/format';
import { WrittenLesson } from './Course';
import Exam from './Exam';
const Practice = lazy(() => import('./Practice'));

function Roadmap({ workspace, selected, selectedStatus, close }) {
  const { course, modules, state } = workspace;
  return <div className="roadmap">
    <div className="roadmap-top"><span className="eyebrow">COURSE ROADMAP</span><h2>{course.title}</h2>
      <div className="progress-label"><span>{state.completed} of {state.total} complete</span><b>{state.percentage}%</b></div><Progress value={state.percentage} /></div>
    {modules.map((module, index) => <details key={module._id} open={index === 0 || module.items.some(item => item.slug === selected) || undefined}>
      <summary><Layers3 size={17} /><span>{module.title}</span><ChevronDown size={16} /></summary>
      {module.items.map(item => {
        const status = item.slug === selected && selectedStatus ? selectedStatus : state.statuses[item._id];
        const Icon = status === 'completed' ? CheckCircle2 : status === 'locked' ? LockKeyhole : Circle;
        const selectedClass = selected === item.slug ? ' current' : '';
        return status === 'locked' ? <span className="roadmap-item locked" key={item._id} title="Complete the previous activity to unlock">
          <Icon size={15} /><span>{item.title}</span><span className="sr-only">Locked</span></span>
          : <Link key={item._id} className={'roadmap-item ' + status + selectedClass} to={learnPath(course, item)} onClick={close} aria-current={selected === item.slug ? 'page' : undefined}>
            <Icon size={16} /><span>{item.title}</span><span className="sr-only">{statuses[status]}</span></Link>;
      })}
      {module.kind === 'exam' && (state.percentage === 100 ?
        <Link className="roadmap-item completed" to="/certificates"><Award size={16} />Course completion</Link> :
        <span className="roadmap-item locked"><LockKeyhole size={15} />Course completion</span>)}
    </details>)}
  </div>;
}
function StudyPanel({ workspace, result }) {
  const { course, state } = workspace;
  const item = result?.item;
  const status = result?.status === 'in-progress' && state.statuses[item._id] === 'available' ? 'in-progress' : item && state.statuses[item._id];
  return <div className="learning-aside">
    <div className="card lesson-side-card"><h2><BookOpen size={18} /> Your progress</h2>
      <div className="progress-label"><span>Course completion</span><b>{state.percentage}%</b></div><Progress value={state.percentage} />
      {status && <span className={'pill ' + (status === 'completed' ? 'green' : '')}>{statuses[status]}</span>}
    </div>
    {!!item?.tips?.length && <div className="card lesson-side-card"><h2><Lightbulb size={19} /> Learning tips</h2><IconList items={item.tips} icon={Lightbulb} /></div>}
    <div className="card lesson-side-card mentor-prompt"><h2><MessageCircle size={18} /> Need a hand?</h2><p>Share what you’re working on with a mentor.</p>
      <Link className="button secondary full" to={'/mentor?course=' + course.slug + (item?.kind === 'topic' ? '&topic=' + item.slug : '')}>Ask a mentor</Link></div>
  </div>;
}

function Item({ data, workspace, path, onUpdate }) {
  const [tab, setTab] = useState('learn');
  const [practised, setPractised] = useState(false);
  const { item, exercise, next, resources, status } = data;
  const { course } = workspace;
  function startPractice() { setPractised(true); setTab('practice'); }
  if (item.kind === 'exam') return <Exam workspace={workspace} title={item.title} onUpdate={onUpdate} />;
  return <>
    <div className="breadcrumbs"><Link to="/dashboard">Dashboard</Link> / <span>{course.title}</span></div>
    <div className="lesson-intro">
      <div className="meta-line"><span className="pill">{item.kind === 'project' ? 'Project' : 'Lesson'}</span><span><Clock3 size={16} />{item.minutes} min</span></div>
      <h1>{item.title}</h1><p>{item.description}</p>
    </div>
    <div className="lesson-tabs" aria-label="Lesson sections">
      <button className={tab === 'learn' ? 'selected' : ''} aria-pressed={tab === 'learn'} onClick={() => setTab('learn')}><BookOpen size={18} /> Understand &amp; explore</button>
      <button className={tab === 'practice' ? 'selected' : ''} aria-pressed={tab === 'practice'} onClick={startPractice}><Terminal size={18} /> Practise &amp; submit</button>
    </div>
    <div hidden={tab !== 'learn'}>
      <WrittenLesson item={item} />
      {!!resources?.length && <div className="card space-card"><h2>Resources</h2><ul className="resource-list">{resources.map(resource =>
        <li key={resource._id}><a href={apiUrl('/resources/' + resource._id)}><FileDown size={19} />{resource.name}</a></li>)}</ul></div>}
      <div className="lesson-next">
        <button className="button primary" onClick={() => { startPractice(); document.querySelector('.lesson-tabs')?.scrollIntoView({ block: 'start' }); }}><Terminal size={18} /> Open practical exercise</button>
        {status === 'completed' && next && <Link className="button secondary" to={learnPath(course, next)}>Next topic</Link>}
      </div>
    </div>
    {practised && <div hidden={tab !== 'practice'}><Suspense fallback={<Loading>Loading editor…</Loading>}>
      <Practice data={data} workspace={workspace} path={path} onUpdate={onUpdate} />
    </Suspense></div>}
  </>;
}

export default function Learning() {
  const { course, item } = useParams();
  const base = '/learning/' + course;
  const work = useData(base);
  const lesson = useData(item && work.data ? base + '/items/' + item : null);
  const [drawer, setDrawer] = useState('');
  const workspace = work.data;
  if (work.error) return <div className="shell page"><ErrorBox error={work.error} retry={work.reload} />
    <Link className="button secondary" to={'/courses/' + course}>View course details</Link></div>;
  if (!workspace) return <Loading>Opening your workspace…</Loading>;
  if (!item) {
    const next = workspace.state.current ?? workspace.modules.flatMap(module => module.items).at(-1);
    if (!next) return <div className="shell page"><ErrorBox error="This course has no published items yet." /></div>;
    return <Navigate to={learnPath(workspace.course, next)} replace />;
  }
  const selected = lesson.data;
  function onUpdate() { work.reload(); lesson.reload(); }
  return <div className="learning-shell">
    <div className="mobile-study"><button className="button secondary small" onClick={() => setDrawer('roadmap')}><List size={18} /> Roadmap</button>
      <button className="button secondary small" onClick={() => setDrawer('progress')}><PanelRight size={18} /> Progress</button></div>
    <aside className="roadmap-desktop"><Roadmap workspace={workspace} selected={item} selectedStatus={selected?.status} /></aside>
    <div className="lesson-main">
      {lesson.error ? <><ErrorBox error={lesson.error} retry={lesson.reload} /><Link className="button secondary" to={learnPath(workspace.course)}>Go to available lesson</Link></>
        : selected ? <Item key={item} data={selected} workspace={workspace} path={base + '/items/' + item} onUpdate={onUpdate} />
          : <Loading>Loading lesson…</Loading>}
    </div>
    <aside className="study-desktop"><StudyPanel workspace={workspace} result={selected} /></aside>
    <Drawer open={drawer === 'roadmap'} onClose={() => setDrawer('')} title="Course roadmap" side="left">
      <Roadmap workspace={workspace} selected={item} selectedStatus={selected?.status} close={() => setDrawer('')} />
    </Drawer>
    <Drawer open={drawer === 'progress'} onClose={() => setDrawer('')} title="Study panel" side="right">
      <StudyPanel workspace={workspace} result={selected} />
      <Link className="button ghost" to={coursePath(workspace.course)}>Course details</Link>
    </Drawer>
  </div>;
}
