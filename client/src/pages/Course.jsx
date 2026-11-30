import { Award, BookOpen, Check, ChevronDown, Clock3, CodeXml, Layers3, ListChecks, LockKeyhole, Puzzle, Terminal } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CodeBlock, ErrorBox, IconList, Loading } from '../components/UI';
import { useData } from '../hooks/useData';
import { useCurrency } from '../context/Currency';
import { coursePath, fullTitle, learnPath, money } from '../utils/format';

export function WrittenLesson({ item }) {
  return <>
    {!!item.objectives?.length && <div className="lesson-callout"><h2>Learning objectives</h2><IconList items={item.objectives} /></div>}
    {item.sections?.map((section, index) => <section className="prose-section" key={index}>
      <h2>{section.heading}</h2><p className="rich-text">{section.body}</p>
      {section.code && <CodeBlock>{section.code}</CodeBlock>}
      {section.output && <><span className="block-label">Expected output</span><CodeBlock className="output-block">{section.output}</CodeBlock></>}
    </section>)}
    {!!item.diagram?.length && <ol className="lesson-diagram" aria-label="Concept diagram">{item.diagram.map((value, index) =>
      <li key={index}>{value}</li>)}</ol>}
    {!!item.takeaways?.length && <div className="lesson-callout"><h2>Key takeaways</h2><IconList items={item.takeaways} /></div>}
    {!!item.mistakes?.length && <div className="lesson-callout warning"><h2>Common mistakes</h2><ul>{item.mistakes.map(value => <li key={value}>{value}</li>)}</ul></div>}
  </>;
}

export default function Course() {
  const { course: slug } = useParams();
  const result = useData('/courses/' + slug, { refreshOnFocus: true });
  const { currency } = useCurrency();
  if (result.error) return <div className="shell page"><ErrorBox error={result.error} retry={result.reload} /></div>;
  if (!result.data) return <Loading>Loading course…</Loading>;
  const { course, enrolled, modules, exerciseCount, projectCount, questionCount } = result.data;
  const specs = [[Layers3, modules.length + ' modules'], [CodeXml, exerciseCount + ' challenges']];
  if (projectCount) specs.push([Puzzle, projectCount + ' projects']);
  specs.push([ListChecks, questionCount + ' exam questions']);
  return <>
    <div className="course-hero"><div className="shell course-hero-grid">
      <div><div className="breadcrumbs"><Link to="/courses">Courses</Link> / <span>{course.title}</span></div>
        <span className="pill">{course.level}</span><h1>{course.title}</h1><h2>{course.subtitle}</h2><p>{course.description}</p>
        <div className="meta-line"><span><Clock3 size={17} />{course.duration}</span><span><Award size={17} />Completion certificate</span></div>
      </div>
      <img src={course.cover} alt="" />
    </div></div>
    <div className="shell page course-page-grid">
      <div>
        <section className="card space-card"><h2>What you’ll learn</h2><IconList items={course.outcomes} /></section>
        <section className="course-curriculum"><div className="section-heading"><h2>Course curriculum</h2><p>{modules.length} modules with written lessons and hands-on practice.</p></div>
          {modules.map((module, index) => <details className="curriculum-module" key={module._id} open={index === 0 || undefined}>
            <summary><span className="icon-box"><Layers3 size={19} /></span><span><strong>{module.title}</strong><small>{module.description}</small></span><ChevronDown size={19} /></summary>
            <div>{module.items.map(item => <div className="curriculum-item" key={item._id}>
              {item.preview ? <BookOpen size={18} /> : enrolled ? <Layers3 size={17} /> : <LockKeyhole size={17} />}
              <span>{item.title}</span>
              {item.preview ? <Link className="text-button" to={coursePath(course) + '/preview/' + item.slug}>Free preview</Link> :
                <small>{enrolled ? (item.minutes ? item.minutes + ' min' : '') : 'Locked'}</small>}
            </div>)}
            {module.kind === 'exam' && <div className="curriculum-item"><Award size={18} /><span>Course completion</span><small>Certificate</small></div>}</div>
          </details>)}
        </section>
        <section className="card space-card"><h2>Prerequisites</h2><IconList items={course.prerequisites} />
          <h3>Skills covered</h3><div className="tag-list">{course.skills.map(skill => <span className="pill" key={skill}>{skill}</span>)}</div></section>
        {course.instructor && <section className="card space-card"><h2>Instructor</h2><div className="instructor"><span className="avatar"><Terminal size={19} /></span><div><h3>{course.instructor.name}</h3><small>{course.instructor.role}</small></div></div><p>{course.instructor.bio}</p></section>}
      </div>
      <aside className="card enroll-card">
        <span className="eyebrow">COURSE ACCESS</span>
        <div className="price">{money(course.prices[currency], currency)}</div><p>One-time enrollment</p>
        <Link className="button primary full" to={enrolled ? learnPath(course) : '/checkout/' + course.slug}>{enrolled ? 'Open learning workspace' : 'Enroll now'}</Link>
        <ul className="icon-list">{specs.map(([Icon, label]) => <li key={label}><Icon size={18} />{label}</li>)}</ul>
      </aside>
    </div>
  </>;
}

export function PreviewLesson() {
  const { course, topic } = useParams();
  const result = useData('/courses/' + course + '/preview/' + topic);
  if (result.error) return <div className="shell page"><ErrorBox error={result.error} retry={result.reload} /></div>;
  if (!result.data) return <Loading>Loading lesson preview…</Loading>;
  const { topic: item, course: current, exercise } = result.data;
  return <div className="shell page preview-page">
    <div className="breadcrumbs"><Link to={coursePath(current)}>{fullTitle(current)}</Link> / <span>Free lesson</span></div>
    <span className="pill">Free preview</span><h1>{item.title}</h1><p className="lead">{item.description}</p>
    <div className="meta-line"><span><Clock3 size={17} />{item.minutes} minutes</span></div>
    <WrittenLesson item={item} />
    {exercise && <div className="card space-card"><h2>{exercise.title}</h2><p>{exercise.prompt}</p>
      {exercise.exampleOutput && <CodeBlock className="output-block">{exercise.exampleOutput}</CodeBlock>}
      <Link className="button primary" to={'/checkout/' + course}><Check size={18} /> Enroll to practise</Link></div>}
  </div>;
}
