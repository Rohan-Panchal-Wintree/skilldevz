import { Award, BookOpen, CircleCheck, GraduationCap, Target, TrendingUp } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Empty, ErrorBox, Loading, Progress, Success } from '../components/UI';
import { useAuth } from '../context/Auth';
import { useData } from '../hooks/useData';
import { coursePath, fullTitle, learnPath, time } from '../utils/format';

const ScoreChart = lazy(() => import('../components/ScoreChart'));
export default function Dashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const state = useData('/learning/dashboard');
  const catalog = useData(state.data?.courses.length === 0 ? '/courses' : null);
  if (state.error) return <div className="shell page"><ErrorBox error={state.error} retry={state.reload} /></div>;
  if (!state.data) return <Loading>Loading your dashboard…</Loading>;
  const { courses, certificateCount, recent, completedAssessments, average } = state.data;
  const completedTopics = courses.reduce((sum, item) => sum + item.progress.completedTopics, 0);
  const remainingTopics = courses.reduce((sum, item) => sum + item.topicCount, 0) - completedTopics;
  const stats = [[BookOpen, 'Enrolled courses', courses.length], [CircleCheck, 'Topics completed', completedTopics], [GraduationCap, 'Topics remaining', remainingTopics],
    [Target, 'Assessments passed', completedAssessments], [TrendingUp, 'Average score', average === null ? '—' : average + '%']];
  return <div className="shell page dashboard">
    <div className="dashboard-intro"><div><span className="eyebrow">YOUR LEARNING</span><h1>Welcome back, {user.name}</h1>
      <p>See what you’ve learned and pick up where you left off.</p></div><Link className="button secondary" to="/courses">Explore courses</Link></div>
    {location.state?.enrolled && <Success>You’re enrolled. Your learning workspace is ready.</Success>}
    <div className="stats-grid">{stats.map(([Icon, label, value]) => <div className="card stat-card" key={label}><span className="icon-box"><Icon size={20} /></span><strong>{value}</strong><span>{label}</span></div>)}</div>
    {courses.length ? <>
      <h2>Continue learning</h2>
      <div className="continue-list">{courses.map(({ course, progress }) => <article className="card continue-card" key={course._id}>
        <img src={course.cover} alt="" /><div><h3>{fullTitle(course)}</h3><p>{progress.last ? 'Last completed · ' + progress.last.title : 'Start with your first written lesson.'}</p>
          <div className="progress-label"><span>{progress.completed} / {progress.total} activities</span><b>{progress.percentage}% complete</b></div>
          <Progress value={progress.percentage} /></div>
        <Link className="button primary" to={learnPath(course, progress.current)}>{progress.current ? 'Continue learning' : 'Review course'}</Link>
      </article>)}</div>
    </> : <Empty title="Find your first course" text="Start with Python fundamentals and build toward three practical projects." icon={BookOpen}>
      {catalog.data?.[0] ? <Link className="button primary" to={coursePath(catalog.data[0])}>View Python course</Link> :
        <Link className="button primary" to="/courses">Browse courses</Link>}
    </Empty>}
    <div className="dashboard-columns">
      <section className="card space-card"><h2>Recent activity</h2>
        {recent.length ? <ul className="activity-list">{recent.map(item => <li key={item._id}><span><b>{item.title}</b><small>{time(item.createdAt)}</small></span>
          <span className={'pill ' + (item.passed ? 'green' : '')}>{item.score}% · {item.passed ? 'Passed' : 'Needs review'}</span></li>)}</ul>
          : <p>Your submissions and exam attempts will appear here.</p>}
      </section>
      <section className="card space-card"><h2>Achievements</h2><ul className="achievement-list">
        <li><CircleCheck size={19} />{completedTopics} topics completed</li><li><Target size={19} />{completedAssessments} assessments passed</li>
        <li><GraduationCap size={19} />{courses.filter(entry => entry.progress.percentage === 100).length} courses completed</li><li><Award size={19} />{certificateCount} certificates earned</li></ul>
        {certificateCount > 0 && <Link className="text-button" to="/certificates">View certificates</Link>}
        {recent.length >= 2 && <Suspense fallback={<Loading />}><ScoreChart recent={recent} /></Suspense>}
      </section>
    </div>
  </div>;
}
