import { Assessment, Course, Enrollment, LessonProgress, Module, Project, ProjectSubmission, Question, QuizAttempt, Submission, Topic } from '../models/index.js';
import { HttpError, slug } from '../middleware/http.js';

const metadata = '_id slug title description module position preview minutes';
export async function findCourse(value) {
  const course = await Course.findOne({ slug: slug.parse(value), published: true }).lean();
  if (!course) throw new HttpError(404, 'Course not found.');
  return course;
}
export async function getCurriculum(course) {
  const [modules, topics, projects, assessment] = await Promise.all([
    Module.find({ course }).sort({ position: 1 }).lean(),
    Topic.find({ course }).select(metadata).sort({ position: 1 }).lean(),
    Project.find({ course }).select(metadata).sort({ position: 1 }).lean(),
    Assessment.findOne({ course }).lean(),
  ]);
  const byModule = modules.map(module => {
    const moduleItems = module.kind === 'projects' ? projects : topics;
    const items = moduleItems.filter(item => String(item.module) === String(module._id))
      .map(item => ({ ...item, kind: module.kind === 'projects' ? 'project' : 'topic' }));
    if (module.kind === 'exam' && assessment && String(assessment.module) === String(module._id)) {
      items.push({ _id: assessment._id, slug: 'final-exam', kind: 'exam', title: assessment.title, minutes: assessment.minutes });
    }
    return { ...module, items };
  });
  const questionCount = assessment ? await Question.countDocuments({ assessment: assessment._id }) : 0;
  return { modules: byModule, ordered: byModule.flatMap(module => module.items), assessment, questionCount,
    topicCount: topics.length, projectCount: projects.length };
}
export async function activeEnrollment(user, course) {
  return Enrollment.findOne({ user, course, status: 'active', paymentStatus: 'paid' }).lean();
}
export async function requireEnrollment(user, course) {
  const enrollment = await activeEnrollment(user, course);
  if (!enrollment) throw new HttpError(403, 'Enroll in this course to open the learning workspace.');
  return enrollment;
}
export async function journey(user, course, curriculum) {
  const [progress, exam, lessons, projects] = await Promise.all([
    LessonProgress.find({ user, course }).lean(),
    QuizAttempt.findOne({ user, course, state: 'submitted', passed: true }).sort({ submittedAt: 1 }).lean(),
    Submission.distinct('topic', { user, course, state: 'graded', passed: true }),
    ProjectSubmission.distinct('project', { user, course, state: 'graded', passed: true }),
  ]);
  const done = new Set([...progress.filter(entry => entry.completedAt).map(entry => entry.item), ...lessons, ...projects].map(String));
  if (exam) done.add(String(exam.assessment));
  const opened = new Set(progress.map(entry => String(entry.item)));
  const statuses = {};
  let locked = false;
  for (const item of curriculum.ordered) {
    const key = String(item._id);
    statuses[key] = locked ? 'locked' : done.has(key) ? 'completed' : opened.has(key) ? 'in-progress' : 'available';
    if (!done.has(key)) locked = true;
  }
  const completed = curriculum.ordered.filter(item => statuses[item._id] === 'completed');
  const current = curriculum.ordered.find(item => ['available', 'in-progress'].includes(statuses[item._id]));
  return {
    statuses, current, completed: completed.length, total: curriculum.ordered.length,
    completedTopics: completed.filter(item => item.kind === 'topic').length,
    last: completed.at(-1), examPassed: Boolean(exam),
    percentage: curriculum.ordered.length ? Math.floor(100 * completed.length / curriculum.ordered.length) : 0,
  };
}
export async function syncProgress(user, course, curriculum) {
  const state = await journey(user, course, curriculum);
  await Enrollment.updateOne({ course, user }, { $max: { progress: state.percentage } });
  return state;
}
export async function resolveItem(user, courseSlug, itemSlug) {
  const course = await findCourse(courseSlug);
  await requireEnrollment(user, course._id);
  const curriculum = await getCurriculum(course._id);
  const item = curriculum.ordered.find(entry => entry.slug === slug.parse(itemSlug));
  if (!item) throw new HttpError(404, 'This lesson or project could not be found.');
  const state = await journey(user, course._id, curriculum);
  if (state.statuses[item._id] === 'locked') throw new HttpError(403, 'Complete the preceding work to unlock this item.');
  return { course, curriculum, item, state };
}
