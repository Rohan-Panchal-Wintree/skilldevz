import { useState } from 'react';
import { Award, BarChart3, BookOpen, ChevronDown, CircleCheck, Clock3, Code2, CodeXml, Compass, GitBranch, Layers3, MessageCircle, Play, Target, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useData } from '../hooks/useData';
import { useCurrency } from '../context/Currency';
import { coursePath, money } from '../utils/format';
import { ErrorBox, IconList, Loading } from '../components/UI';

const steps = [
  { icon: BookOpen, title: 'Understand the concept', text: 'Start with a written lesson. Read at your own pace and work through examples that show why the code works.' },
  { icon: Terminal, title: 'Get hands-on', text: 'Try the concept in a browser-based coding workspace. Run your code and see what it produces.' },
  { icon: Target, title: 'Show what you know', text: 'Submit a practical challenge and use the feedback to improve. Passing unlocks your next topic.' },
  { icon: Award, title: 'Build on your progress', text: 'Complete real-world projects and a final assessment to earn a verifiable certificate.' },
];
const benefits = [
  { icon: Compass, title: 'A clear path forward', text: 'Follow a roadmap where every lesson builds on a skill you’ve already practised.' },
  { icon: MessageCircle, title: 'Help from real mentors', text: 'Ask a question with lesson context and a code snippet. Leave a ticket when mentors are offline.' },
  { icon: BarChart3, title: 'Progress you can see', text: 'Review completed topics, assessment scores, and where to pick up the next time you sign in.' },
];
const faqs = [
  ['Do I need any programming experience?', 'No. The Python course starts with how a computer follows instructions and builds toward file handling, functions, and practical projects.'],
  ['How do lessons work?', 'Each lesson includes written explanations and worked examples. You practise the concept, submit a solution, and unlock the next topic by passing the practical assessment.'],
  ['Can I try a lesson before enrolling?', 'Yes. The first written lesson is available as a free preview from the course curriculum.'],
  ['How do I pay for a course or report?', 'Prices are displayed before checkout. Your account receives access when payment is confirmed.'],
  ['How do I earn a certificate?', 'Complete the required lessons and projects, then pass the timed final exam. You can download a PDF and share the public verification link.'],
];
function PreviewCard() {
  const [ran, setRan] = useState(false);
  return <div className="hero-visual">
    <div className="visual-grid" aria-hidden="true" />
    <div className="hero-orbit" aria-hidden="true" />
    <div className="preview-window">
      <div className="preview-top">
        <div className="window-dots" aria-hidden="true"><i /><i /><i /></div>
        <span><Code2 size={15} /> first_program.py</span>
        <span className="preview-language">Python</span>
      </div>
      <div className="preview-code" aria-label="Python example">
        <div><b>1</b><span className="code-comment"># Your first Python program</span></div>
        <div><b>2</b><span>&nbsp;</span></div>
        <div><b>3</b><span><em>message</em> = <strong>"Welcome to SkillDevz!"</strong></span></div>
        <div><b>4</b><span><em>print</em>(message)</span></div>
      </div>
      <div className="preview-console">
        <div><Terminal size={15} /> Output preview <button type="button" onClick={() => setRan(!ran)}><Play size={13} fill="currentColor" /> {ran ? 'Reset example' : 'Run example'}</button></div>
        <p aria-live="polite"><span>❯</span> Welcome to SkillDevz!</p>
        {ran && <small className="example-result" role="status">This is the expected output of the example above.</small>}
      </div>
    </div>
    <div className="floating-status"><span><CircleCheck size={22} /></span><div><b>Challenge complete</b><small>Lesson preview</small></div></div>
    <span className="visual-dot one" aria-hidden="true" /><span className="visual-dot two" aria-hidden="true" />
  </div>;
}

export default function Home() {
  const catalog = useData('/courses', { refreshOnFocus: true });
  const { currency } = useCurrency();
  const course = catalog.data?.[0];
  const detail = useData(course ? '/courses/' + course.slug : null);
  const preview = detail.data?.modules.flatMap(module => module.items).find(item => item.preview);
  return <>
    <section className="hero">
      <div className="shell hero-inner">
        <div className="hero-copy">
          <div className="eyebrow-pill"><CodeXml size={16} /> Hands-on learning</div>
          <h1>Don't Just Learn.<br /><span>Build Real Skills.</span></h1>
          <p>Learn by doing, one concept at a time. Follow a structured path, write real code, and build the confidence to solve problems on your own.</p>
          <div className="hero-actions">
            <Link className="button primary" to="/courses">Explore courses</Link>
            {preview ? <Link className="button secondary" to={coursePath(course) + '/preview/' + preview.slug}><BookOpen size={18} /> Try a free lesson</Link> :
              <Link className="button secondary" to="/#how-it-works"><BookOpen size={18} /> See how it works</Link>}
          </div>
        </div>
        <PreviewCard />
      </div>
    </section>
    <section className="feature-strip" aria-label="What SkillDevz offers"><div className="shell">
      <span><BookOpen size={19} /> Written lessons</span>
      <span><CodeXml size={20} /> Interactive coding</span>
      <span><MessageCircle size={19} /> Human mentorship</span>
      <span><Award size={20} /> Verified certificates</span>
    </div></section>
    <section className="shell home-section" id="how-it-works">
      <div className="section-heading centered"><span className="eyebrow">HOW IT WORKS</span><h2>Your path from concept to confidence</h2>
        <p>Learn a concept, put it to work, and see what you can do before moving on.</p></div>
      <div className="steps-grid">{steps.map(({ icon: Icon, title, text }) => <article className="step-card" key={title}>
        <span className="icon-box"><Icon size={24} /></span><h3>{title}</h3><p>{text}</p>
      </article>)}</div>
    </section>
    <section className="featured-section" id="courses"><div className="shell home-section">
      <div className="section-heading"><span className="eyebrow">FEATURED COURSE</span><h2>Start with Python</h2>
        <p>Build your first programs and finish with applications you can explain and improve.</p></div>
      {catalog.loading && !course && <Loading>Loading course…</Loading>}
      <ErrorBox error={catalog.error} retry={catalog.reload} />
      {course && <article className="featured-card">
        <img src={course.cover} alt="Blue and gold Python symbol" decoding="async" />
        <div>
          <span className="pill">{course.level}</span>
          <h3>{course.title}</h3><p>{course.description}</p>
          <div className="meta-line"><span><Layers3 size={17} />{detail.data?.modules.length ?? '—'} modules</span>
            <span><Clock3 size={17} />{course.duration}</span><span><GitBranch size={17} />{detail.data?.projectCount ?? '—'} projects</span></div>
          <IconList items={course.outcomes.slice(0, 3)} />
          <div className="featured-action"><div><strong>{money(course.prices[currency], currency)}</strong><small>Course price</small></div><Link className="button primary" to={coursePath(course)}>View course</Link></div>
        </div>
      </article>}
    </div></section>
    <section className="shell home-section">
      <div className="section-heading centered"><span className="eyebrow">WHY SKILLDEVZ</span><h2>Support at every step</h2></div>
      <div className="benefit-grid">{benefits.map(({ icon: Icon, title, text }) => <article className="step-card" key={title}>
        <span className="icon-box"><Icon size={23} /></span><h3>{title}</h3><p>{text}</p>
      </article>)}</div>
    </section>
    <section className="faq-section" id="faq"><div className="shell home-section">
      <div className="section-heading centered"><span className="eyebrow">FAQ</span><h2>Questions before you start?</h2></div>
      <div className="faq-list">{faqs.map(([question, answer]) => <details key={question}>
        <summary>{question}<ChevronDown size={19} /></summary><p>{answer}</p>
      </details>)}</div>
    </div></section>
    <section className="shell home-section"><div className="home-cta">
      <div><h2>Ready to write your first program?</h2><p>Explore the Python curriculum and read the first lesson free.</p></div>
      {course && <Link className="button light" to={coursePath(course)}>Explore Python</Link>}
    </div></section>
  </>;
}
