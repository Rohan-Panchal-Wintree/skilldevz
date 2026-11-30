import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/Auth';
import { Empty, Loading } from '../components/UI';
import { PublicLayout, StudentLayout } from '../layouts/Shells';
import Home from '../pages/Home';
import Course, { PreviewLesson } from '../pages/Course';
import { CourseCatalog } from '../pages/CourseCatalog';
import { BusinessReports, BusinessReport } from '../pages/BusinessReports';
import { AuthPage, Profile } from '../pages/AuthPages';
import { Certificates, Verify } from '../pages/Certificates';
import { useData } from '../hooks/useData';
import { CurrencyProvider } from '../context/Currency';

const Checkout = lazy(() => import('../pages/Checkout'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Learning = lazy(() => import('../pages/Learning'));
const Mentor = lazy(() => import('../pages/Mentor'));
const Admin = lazy(() => import('../pages/Admin'));
const ResetPassword = lazy(() => import('../pages/ResetPassword'));
const PaymentConfirmation = lazy(() => import('../pages/PaymentConfirmation'));

function Scroll() {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return; }
    const target = document.getElementById(hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
  }, [pathname, hash, key]);
  return null;
}
function Protected({ roles }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <Loading>Checking your session…</Loading>;
  if (!user) return <Navigate to="/login" replace state={{ returnTo: pathname + search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
const content = {
  about: ['About SkillDevz', 'SkillDevz helps learners turn concepts into practical skills through structured written lessons, guided coding exercises, assessments, and human mentorship. The demo course takes you from your first Python statement to three small applications.'],
  contact: ['Contact SkillDevz', 'For help with a course or practical exercise, sign in and open a mentor conversation from your dashboard. When mentors are offline, you can leave a ticket.'],
  terms: ['Terms', 'A certificate represents completion of the corresponding SkillDevz course.'],
  privacy: ['Demo privacy', 'SkillDevz stores your account name and email, password hash, learning progress, submitted code, and mentor messages. Certificate verification displays the learner name, course title, completion date, and certificate status to anyone with the verification ID.'],
};
function Info({ name }) {
  const settings = useData(['terms', 'about', 'contact'].includes(name) ? '/settings' : null);
  const production = settings.data?.production;
  const [title, text] = production && name === 'terms'
    ? ['Purchases and course access', 'SkillDevz offers one-time purchases for course access and digital reports. The product page shows the price and what is included. Use the contact page if you need help with a purchase.']
    : production && name === 'about' ? ['About SkillDevz', 'SkillDevz helps learners turn concepts into practical skills with written lessons, guided practice, assessments, and human mentorship. Explore the course catalog for available learning paths.']
    : content[name];
  return <div className="shell page narrow"><div className="section-heading"><h1>{title}</h1><p>{text}</p></div>
    {name === 'contact' && <div className="hero-actions">
      {settings.data?.supportEmail && <a className="button secondary" href={'mailto:' + settings.data.supportEmail}>Email customer support</a>}
      <Link className="button primary" to="/mentor">Open mentor support</Link>
    </div>}</div>;
}
function NotFound() {
  return <div className="shell page"><Empty title="Page not found" text="Check the address or go back to the homepage."><Link className="button primary" to="/">Home</Link></Empty></div>;
}
function LegacyCourseLink() {
  const { course } = useParams();
  return <Navigate to={'/courses/' + encodeURIComponent(course)} replace />;
}

export default function App() {
  return <BrowserRouter><AuthProvider><CurrencyProvider><a className="skip-link" href="#main-content">Skip to content</a><Scroll /><Suspense fallback={<Loading />}><Routes>
    <Route element={<PublicLayout />}>
      <Route index element={<Home />} />
      <Route path="courses" element={<CourseCatalog />} />
      <Route path="courses/:course" element={<Course />} />
      <Route path="courses/coming-soon/:course" element={<LegacyCourseLink />} />
      <Route path="courses/:course/preview/:topic" element={<PreviewLesson />} />
      <Route path="business-reports" element={<BusinessReports />} />
      <Route path="business-reports/:report" element={<BusinessReport />} />
      <Route path="login" element={<AuthPage key="login" kind="login" />} />
      <Route path="register" element={<AuthPage key="register" kind="register" />} />
      <Route path="forgot-password" element={<AuthPage key="forgot" kind="forgot-password" />} />
      <Route path="reset-password" element={<ResetPassword />} />
      <Route path="verify/:id?" element={<Verify />} />
      {Object.keys(content).map(name => <Route key={name} path={name} element={<Info name={name} />} />)}
      <Route path="*" element={<NotFound />} />
    </Route>
    <Route element={<Protected />}>
      <Route element={<StudentLayout />}>
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="checkout/:course" element={<Checkout />} />
        <Route path="payment/confirmation/:order" element={<PaymentConfirmation />} />
        <Route path="learn/:course/:item?" element={<Learning />} />
        <Route path="mentor" element={<Mentor />} />
        <Route path="certificates" element={<Certificates />} />
        <Route path="profile" element={<Profile />} />
        <Route element={<Protected roles={['admin']} />}><Route path="admin" element={<Admin />} /></Route>
      </Route>
    </Route>
  </Routes></Suspense></CurrencyProvider></AuthProvider></BrowserRouter>;
}
