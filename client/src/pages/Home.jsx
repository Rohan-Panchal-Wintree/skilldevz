import { Award, BarChart3, BookOpen, ChevronDown, Compass, GraduationCap, MessageCircle, Target, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useData } from '../hooks/useData';
import { useCurrency } from '../context/Currency';
import { ErrorBox, Loading } from '../components/UI';
import { CourseCards } from './CourseCatalog';

const featuredSlugs = ['project-management-fundamentals', 'digital-marketing-foundations', 'business-analytics'];

const steps = [
  { icon: BookOpen, title: 'Understand the concept', text: 'Start with a written lesson and work through examples at your own pace.' },
  { icon: Workflow, title: 'Get hands-on', text: 'Apply what you learn through exercises and scenarios that reflect real work.' },
  { icon: Target, title: 'Show what you know', text: 'Submit a practical challenge and use the feedback to improve. Passing unlocks your next topic.' },
  { icon: Award, title: 'Build on your progress', text: 'Complete real-world projects and a final assessment to earn a verifiable certificate.' },
];
const benefits = [
  { icon: Compass, title: 'A clear path forward', text: 'Follow a roadmap where every lesson builds on a skill you’ve already practised.' },
  { icon: MessageCircle, title: 'Help from real mentors', text: 'Ask a question about a lesson or an exercise. Leave a ticket when mentors are offline.' },
  { icon: BarChart3, title: 'Progress you can see', text: 'Review completed topics, assessment scores, and where to pick up the next time you sign in.' },
];
const faqs = [
  ['How do I choose a course?', 'Check the course level, prerequisites, and learning outcomes to find a course that fits your goals.'],
  ['How do lessons work?', 'Each lesson includes written explanations and worked examples. You practise the concept, submit a solution, and unlock the next topic by passing the practical assessment.'],
  ['How do I pay for a course or report?', 'Prices are displayed before checkout. Your account receives access when payment is confirmed.'],
  ['How do I earn a certificate?', 'Complete the required lessons and projects, then pass the timed final exam. You can download a PDF and share the public verification link.'],
];
export default function Home() {
  const catalog = useData('/courses', { refreshOnFocus: true });
  const { currency } = useCurrency();
  const courses = catalog.data ?? [];
  const featured = [
    ...featuredSlugs.map(slug => courses.find(course => course.slug === slug)).filter(Boolean),
    ...courses.filter(course => !featuredSlugs.includes(course.slug)),
  ].slice(0, featuredSlugs.length);
  return <>
    <section className="hero">
      <div className="shell hero-inner">
        <div className="hero-copy">
          <div className="eyebrow-pill"><GraduationCap size={17} /> Hands-on learning</div>
          <h1>Don't Just Learn.<br /><span>Build Real Skills.</span></h1>
          <p>Build practical skills in business, marketing, data, and technology with structured courses and hands-on exercises.</p>
          <div className="hero-actions">
            <Link className="button primary" to="/courses">Explore courses</Link>
            <Link className="button secondary" to="/#how-it-works"><BookOpen size={18} /> See how it works</Link>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="visual-grid" />
          <div className="hero-orbit" />
          <img src="/course-covers/project-management-fundamentals.jpg" alt="" width="1200" height="675" />
        </div>
      </div>
    </section>
    <section className="feature-strip" aria-label="What SkillDevz offers"><div className="shell">
      <span><BookOpen size={19} /> Written lessons</span>
      <span><Workflow size={20} /> Practical exercises</span>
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
      <div className="section-heading"><h2>Featured courses</h2></div>
      {catalog.loading && !catalog.data && <Loading>Loading courses…</Loading>}
      <ErrorBox error={catalog.error} retry={catalog.reload} />
      <CourseCards courses={featured} currency={currency} />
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
      <div><h2>Find your next course</h2><p>Compare subjects, course levels, and learning outcomes in the catalog.</p></div>
      <Link className="button light" to="/courses">Browse courses</Link>
    </div></section>
  </>;
}
