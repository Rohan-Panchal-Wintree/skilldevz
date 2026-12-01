import { Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/UI';
import { useData } from '../hooks/useData';
import { useCurrency } from '../context/Currency';
import { coursePath, money } from '../utils/format';

export function CourseCards({ courses, currency }) {
  return <div className="catalog-grid">{courses?.map(course => <article className="card catalog-card" key={course.slug}>
    <img src={course.cover} alt="" width="720" height="405" loading="lazy" />
    <div className="catalog-card-body">
      <div className="meta-line"><span className="pill">{course.level}</span><span><Clock3 size={16} />{course.duration}</span></div>
      <h3>{course.title}</h3><p>{course.description}</p>
      <div className="catalog-card-action"><strong>{money(course.prices[currency], currency)}</strong><Link className="button primary small" to={coursePath(course)}>View course</Link></div>
    </div>
  </article>)}</div>;
}

export function CourseCatalog() {
  const catalog = useData('/courses', { refreshOnFocus: true });
  const { currency } = useCurrency();
  const courses = catalog.data && [...catalog.data].sort((a, b) => a.prices[currency] - b.prices[currency]);
  return <>
    <div className="catalog-hero"><div className="shell"><h1>Explore courses</h1>
      <p>Build practical skills with written lessons, worked examples, and assessments.</p></div></div>
    <div className="shell page">
      <section className="catalog-section"><h2>Available courses</h2>
        {catalog.loading && !catalog.data && <Loading>Loading courses…</Loading>}
        <ErrorBox error={catalog.error} retry={catalog.reload} />
        <CourseCards courses={courses} currency={currency} />
      </section>
    </div>
  </>;
}
