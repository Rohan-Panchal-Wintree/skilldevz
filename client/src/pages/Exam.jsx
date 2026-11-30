import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock3, ListChecks, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorBox, Loading, Progress, Success } from '../components/UI';
import Drawer from '../components/Drawer';
import { useData } from '../hooks/useData';
import { patch, post } from '../services/api';

function Countdown({ expiry, serverTime, onExpire }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, new Date(expiry) - new Date(serverTime)));
  useEffect(() => {
    const offset = new Date(serverTime).getTime() - Date.now();
    const deadline = new Date(expiry).getTime();
    const tick = () => setRemaining(Math.max(0, deadline - (Date.now() + offset)));
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [expiry, serverTime]);
  useEffect(() => { if (!remaining) onExpire(); }, [remaining, onExpire]);
  const seconds = Math.ceil(remaining / 1000);
  return <span className="pill exam-clock"><Clock3 size={17} /><span aria-label="Time remaining">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span></span>;
}

export default function Exam({ workspace, title, onUpdate }) {
  const { course, assessment } = workspace;
  const path = '/quizzes/' + course.slug;
  const saved = useData(path);
  const [local, setLocal] = useState(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const exam = local ?? saved.data;
  const expires = useCallback(() => setTimedOut(true), []);
  async function action(type, selected) {
    setBusy(type);
    setError(null);
    try {
      if (type === 'start') {
        setLocal(await post(path + '/start')); setIndex(0); setTimedOut(false);
      } else if (type === 'answer') {
        setLocal({ ...exam, answers: exam.answers.map((value, key) => key === index ? selected : value) });
        await patch(path + '/' + exam.id + '/answer', { index, answer: selected });
      } else {
        setLocal(await post(path + '/' + exam.id + '/submit'));
        setConfirm(false);
        onUpdate();
      }
    } catch (failure) {
      if (type === 'answer') setLocal(exam);
      setError(failure);
    }
    finally { setBusy(''); }
  }
  const readyToAutoSubmit = timedOut && exam?.state === 'active' && !busy && !error;
  useEffect(() => {
    if (readyToAutoSubmit) action('submit');
    // The readiness flag is the only trigger for automatic submission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyToAutoSubmit]);
  if (saved.error && !exam) return <ErrorBox error={saved.error} retry={saved.reload} />;
  if (saved.loading && !exam) return <Loading>Checking exam status…</Loading>;
  return <div className="exam-page">
    <div className="breadcrumbs"><Link to="/dashboard">Dashboard</Link> / <span>{course.title}</span></div>
    <div className="lesson-intro"><span className="pill"><ListChecks size={15} /> Final assessment</span><h1>{exam?.title ?? title}</h1></div>
    <ErrorBox error={error} />
    {!exam && <div className="card space-card exam-intro">
      <h2>Before you begin</h2><p>You’ll answer {assessment.questionCount} questions in {assessment.minutes} minutes. Score {assessment.passingScore}% or higher to pass. You can move between questions until the timer expires or you submit.</p>
      <button className="button primary" disabled={Boolean(busy)} onClick={() => action('start')}>{busy ? 'Opening exam…' : 'Start exam'}</button>
    </div>}
    {exam?.state === 'active' && <div className="card space-card exam-card">
      <div className="exam-top"><strong>Question {index + 1} of {exam.questions.length}</strong><Countdown expiry={exam.expiresAt} serverTime={exam.serverTime} onExpire={expires} /></div>
      <Progress value={Math.round(exam.answers.filter(value => value >= 0).length * 100 / exam.questions.length)} label="Questions answered" />
      {timedOut && <p role="status">Time is up. Your saved answers are ready to submit.</p>}
      <fieldset className="choice-group" disabled={Boolean(busy) || timedOut}>
        <legend>{exam.questions[index].prompt}</legend>
        {exam.questions[index].options.map((option, choice) => <label className={'choice' + (exam.answers[index] === choice ? ' checked' : '')} key={choice}>
          <input type="radio" name={'question-' + index} checked={exam.answers[index] === choice} onChange={() => action('answer', choice)} />
          <span>{option}</span>
        </label>)}
      </fieldset>
      <div className="exam-controls">
        <button className="button secondary" disabled={index === 0 || Boolean(busy)} onClick={() => setIndex(index - 1)}>Previous</button>
        <button className="button secondary" disabled={index === exam.questions.length - 1 || Boolean(busy)} onClick={() => setIndex(index + 1)}>Next</button>
        <button className="button primary" disabled={Boolean(busy)} onClick={() => timedOut ? action('submit') : setConfirm(true)}>Submit exam</button>
      </div>
      <Drawer title="Submit final exam?" open={confirm} onClose={() => setConfirm(false)}>
        <p>You have answered {exam.answers.filter(value => value >= 0).length} of {exam.questions.length} questions. Your attempt will be graded immediately.</p>
        <div className="exam-controls"><button className="button secondary" onClick={() => setConfirm(false)}>Keep reviewing</button>
          <button className="button primary" disabled={Boolean(busy)} onClick={() => action('submit')}>Confirm submission</button></div>
      </Drawer>
    </div>}
    {exam?.state === 'submitted' && <>
      <div className="card space-card exam-summary"><span className={'pill ' + (exam.passed ? 'green' : '')}>{exam.passed ? 'Passed' : 'Needs review'}</span>
        <h2>{exam.score}%</h2><p>{exam.questions.filter((question, key) => question.answer === exam.answers[key]).length} / {exam.questions.length} correct · {exam.passingScore}% required to pass</p>
        {exam.passed ? <><Success>Course completed.</Success>{exam.certificate?.status === 'issued' && <Link className="button primary" to="/certificates"><Award size={18} />View certificate</Link>}</>
          : <button className="button primary" disabled={Boolean(busy)} onClick={() => action('start')}>Start another attempt</button>}
      </div>
      <section className="exam-review"><h2>Answer review</h2>
        {exam.questions.map((question, key) => {
          const correct = question.answer === exam.answers[key];
          const Icon = correct ? CheckCircle2 : XCircle;
          return <article className="card space-card" key={key}><h3 className={correct ? 'passed' : 'failed'}><Icon size={19} /> {question.prompt}</h3>
            <p>Your answer: {question.options[exam.answers[key]] ?? 'Unanswered'}</p>
            <p>Correct answer: {question.options[question.answer]}</p><p>{question.explanation}</p></article>;
        })}
      </section>
    </>}
  </div>;
}
