import { ArrowRight, BookOpen, ClipboardCheck, FileBarChart2, MessagesSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import './About.css';

const learningApproach = [
  { icon: BookOpen, title: 'Study at your own pace', text: 'Read written lessons and follow worked examples whenever you have time to study.' },
  { icon: ClipboardCheck, title: 'Apply what you learn', text: 'Work through practical scenarios and check your understanding with assessments.' },
  { icon: MessagesSquare, title: 'Get help along the way', text: 'Ask a mentor when you get stuck. Meet the course requirements to earn a verifiable certificate.' },
];

export default function About() {
  return <div className="about-page">
    <section className="about-hero" aria-labelledby="about-title">
      <div className="shell about-hero-grid">
        <div className="about-intro">
          <h1 id="about-title">About Us</h1>
          <p className="lead">SkillDevz offers online courses in business, marketing, data, and technology, including project management, digital marketing, and business analytics.</p>
          <p className="about-operator">Operated by Trade Mentum FZE LLC.</p>
          <Link className="button primary" to="/courses">Explore courses <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <img className="about-photo" src="/about-learning.jpg" alt="Three learners discussing a chart together" width="1448" height="1086" />
      </div>
    </section>

    <div className="shell about-content">
      <section aria-labelledby="about-learning">
        <h2 id="about-learning">How learning works</h2>
        <div className="about-steps">{learningApproach.map(({ icon: Icon, title, text }) => <article className="card about-step" key={title}>
          <span className="icon-box"><Icon size={22} aria-hidden="true" /></span>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>)}</div>
      </section>

      <section className="about-reports" aria-labelledby="about-reports">
        <span className="about-reports-icon"><FileBarChart2 size={26} aria-hidden="true" /></span>
        <div>
          <h2 id="about-reports">Business reports</h2>
          <p>Download worked examples on topics such as performance benchmarks and planning.</p>
        </div>
        <Link className="button light" to="/business-reports">Browse business reports <ArrowRight size={17} aria-hidden="true" /></Link>
      </section>
    </div>
  </div>;
}
