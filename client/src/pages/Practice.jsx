import { useRef, useState } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { CheckCircle2, CircleX, FlaskConical, Lightbulb, Play, RotateCcw, Send, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CodeBlock, ErrorBox, IconList, Success } from '../components/UI';
import { post, request } from '../services/api';
import { learnPath } from '../utils/format';

const extensions = [python(), EditorView.contentAttributes.of({ 'aria-label': 'Python code editor' })];
const editorOptions = { lineNumbers: true, highlightActiveLine: true, foldGutter: true, indentOnInput: true };
export default function Practice({ data, workspace, path, onUpdate }) {
  const { item, exercise, next } = data;
  const [code, setCode] = useState(exercise.starter ?? '');
  const [stdin, setStdin] = useState(exercise.sampleInput ?? '');
  const [choice, setChoice] = useState(null);
  const [output, setOutput] = useState(null);
  const [attempt, setAttempt] = useState(data.attempt);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const [walkthrough, setWalkthrough] = useState(null);
  const [hints, setHints] = useState(false);
  const requestId = useRef(null);
  const mock = workspace.mode === 'mock';
  const unavailable = workspace.mode === 'unavailable';
  const concept = ['prediction', 'scenario'].includes(exercise.type);
  const complete = attempt?.passed || data.status === 'completed';
  const locked = exercise.attemptLimit > 0 && (attempt?.attempt ?? 0) >= exercise.attemptLimit;
  async function act(kind) {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'run') setOutput(await post(path + '/run', { code, stdin }));
      if (kind === 'walkthrough') setWalkthrough((await request(path + '/walkthrough')).code);
      if (kind === 'submit') {
        requestId.current ??= crypto.randomUUID();
        const response = await post(path + '/submit', { ...(concept ? { answer: choice } : { code }), requestId: requestId.current });
        requestId.current = null;
        setAttempt(response.attempt);
        onUpdate();
        requestAnimationFrame(() => document.getElementById('submission-result')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
      }
    } catch (failure) { setError(failure); if (kind === 'submit' && failure.status) requestId.current = null; }
    finally { setBusy(''); }
  }
  return <div className="practice">
    <div className="card space-card practice-prompt">
      <div className="meta-line"><span className="pill">{exercise.difficulty}</span>
        <span>{exercise.passingScore}% to pass{exercise.attemptLimit ? ' · ' + exercise.attemptLimit + ' attempts' : ''}</span></div>
      <h2>{exercise.title}</h2><p className="rich-text">{exercise.prompt}</p>
      {item.criteria?.length > 0 && <><h3>Evaluation criteria</h3><IconList items={item.criteria} /></>}
      {!!exercise.sampleInput && <><span className="block-label">Sample input</span><CodeBlock className="output-block">{exercise.sampleInput}</CodeBlock></>}
      {exercise.exampleOutput && <><span className="block-label">Expected output</span><CodeBlock className="output-block">{exercise.exampleOutput}</CodeBlock></>}
      {!!exercise.hints.length && <button className="text-button" aria-expanded={hints} onClick={() => setHints(!hints)}><Lightbulb size={17} />{hints ? 'Hide hints' : 'Show hints'}</button>}
      {hints && <IconList items={exercise.hints} icon={Lightbulb} />}
    </div>
    {concept ? <fieldset className="card space-card choice-group"><legend>Choose an answer</legend>{exercise.choices.map((value, index) =>
      <label className="choice" key={index}><input type="radio" name="exercise-answer" checked={choice === index} onChange={() => { setChoice(index); requestId.current = null; }} />{value}</label>)}</fieldset> : <>
      {mock && <div className="demo-notice"><FlaskConical size={19} /><div><strong>Mock Python mode</strong><p>Output and grading are simulated. Connect a sandbox to execute Python.</p></div></div>}
      {unavailable && <ErrorBox error="Python execution is currently unavailable. You can still read the lesson and edit your solution." />}
      <section className="editor-panel" aria-labelledby="editor-heading"><div className="editor-toolbar">
        <h2 id="editor-heading"><Terminal size={18} /> Python editor</h2><span>Python</span></div>
        <CodeMirror value={code} theme="dark" height="245px" extensions={extensions} basicSetup={editorOptions}
          onChange={value => { setCode(value); requestId.current = null; }} />
        <div className="editor-actions">
          <button className="button primary small" disabled={unavailable || Boolean(busy) || !code.trim()} onClick={() => act('run')}><Play size={15} />{busy === 'run' ? 'Checking…' : 'Run code'}</button>
          <button className="button editor-reset small" disabled={Boolean(busy)} onClick={() => { setCode(exercise.starter ?? ''); setStdin(exercise.sampleInput ?? ''); setOutput(null); requestId.current = null; }}><RotateCcw size={15} />Reset code</button>
        </div>
      </section>
      <div className="card space-card console-panel"><h2><Terminal size={18} /> Output console</h2>
        {!mock && <label>Standard input (optional)<textarea rows="2" value={stdin} maxLength={5000} onChange={event => setStdin(event.target.value)} /></label>}
        <pre aria-live="polite" className={output?.error ? 'console-error' : ''}>{output ? (output.error ? [output.output, output.error].filter(Boolean).join('\n') : output.output || '(No output)') : 'Run the code to see its output here.'}</pre>
        {output?.mode === 'mock' && !output.error && <small>Simulated output</small>}
      </div>
      {mock && <div className="mock-guide">
        <button className="text-button" disabled={Boolean(busy)} onClick={() => walkthrough ? setWalkthrough(null) : act('walkthrough')}>{walkthrough ? 'Hide demo walkthrough' : 'Show demo walkthrough'}</button>
        {walkthrough && <><p>In mock mode, you can use this reference solution to demonstrate the full progression.</p><CodeBlock>{walkthrough}</CodeBlock>
          <button className="button secondary small" onClick={() => { setCode(walkthrough); requestId.current = null; }}>Load into editor</button></>}
      </div>}
    </>}
    <ErrorBox error={error} />
    <div className="lesson-next">
      <button className="button primary" disabled={Boolean(busy) || complete || locked || (concept ? choice === null : unavailable || !code.trim())} onClick={() => act('submit')}>
        <Send size={17} />{busy === 'submit' ? 'Evaluating…' : 'Submit solution'}</button>
      <span>{complete ? 'Assessment complete' : locked ? 'Attempt limit reached' : 'Pass this assessment to unlock the next activity.'}</span>
    </div>
    {attempt && <section className="card space-card submission-result" id="submission-result" aria-live="polite">
      {attempt.passed ? <Success>{attempt.mode === 'mock' ? 'Demo checks passed.' : 'Assessment passed.'} {next && 'Your next activity is unlocked.'}</Success> : <h2>Review your solution</h2>}
      <div className="progress-label"><span>Attempt {attempt.attempt}{attempt.mode === 'mock' ? ' · simulated grading' : ''}</span><b>{attempt.score}%</b></div>
      <ul>{attempt.results.map(result => <li key={result.label} className={result.passed ? 'passed' : 'failed'}>
        {result.passed ? <CheckCircle2 size={18} /> : <CircleX size={18} />}<div><b>{result.label}</b><span>{result.feedback}</span></div></li>)}</ul>
      {attempt.passed && next && <Link className="button primary" to={learnPath(workspace.course, next)}>{next.kind === 'exam' ? 'Open final exam' : 'Next activity'}</Link>}
    </section>}
  </div>;
}
