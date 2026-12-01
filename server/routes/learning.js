import { Router } from 'express';
import { z } from 'zod';
import {
  Certificate, Enrollment, LessonProgress, PracticalExercise, Project,
  ProjectSubmission, QuizAttempt, Resource, Submission, Topic,
} from '../models/index.js';
import { findCourse, getCurriculum, journey, resolveItem, syncProgress, requireEnrollment } from '../services/curriculum.js';
import { withCourseCover } from '../services/courseCovers.js';
import { HttpError, input, ok, requireUser } from '../middleware/http.js';

const attemptInput = z.object({
  code: z.string().max(16000).optional(), answer: z.number().int().min(0).max(3).optional(),
  requestId: z.string().uuid(),
});
const runInput = z.object({ code: z.string().max(16000).refine(value => value.trim(), 'Enter some Python code.'), stdin: z.string().max(5000).optional() });
const studentExercise = 'title prompt difficulty starter exampleOutput hints passingScore attemptLimit type choices';
const viewAttempt = record => record && ({
  _id: record._id, attempt: record.attempt, results: record.results, score: record.score,
  passed: record.passed, mode: record.mode, createdAt: record.createdAt,
});
const exerciseFor = item => item.kind === 'project' ? Project.findById(item._id).lean() : PracticalExercise.findOne({ topic: item._id }).lean();

async function saveAttempt(Model, where, fields, exercise, grade) {
  const previous = await Model.findOne(where).sort({ attempt: -1 }).lean();
  if (previous?.requestId === fields.requestId || previous?.passed) return previous;
  if (exercise.attemptLimit && (previous?.attempt ?? 0) >= exercise.attemptLimit) {
    throw new HttpError(409, 'This exercise has reached its attempt limit. Contact your mentor for help.');
  }
  try {
    return await Model.create({
      ...where, ...fields, ...grade, state: 'graded', attempt: (previous?.attempt ?? 0) + 1,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await Model.findOne({ ...where, requestId: fields.requestId }).lean();
    if (existing) return existing;
    throw new HttpError(409, 'Another submission was recorded. Review its result before submitting again.');
  }
}

export function learningRoutes(execution) {
  const router = Router();
  router.use(requireUser);
  router.get('/dashboard', async (req, res) => {
    const user = req.user._id;
    const enrollments = await Enrollment.find({ user, status: 'active', paymentStatus: 'paid' })
      .populate({ path: 'course', match: { published: true } }).sort({ enrolledAt: -1 }).lean();
    const courses = await Promise.all(enrollments.filter(entry => entry.course).map(async entry => {
      const curriculum = await getCurriculum(entry.course._id);
      return { ...entry, course: withCourseCover(entry.course), progress: await journey(user, entry.course._id, curriculum), topicCount: curriculum.topicCount };
    }));
    const [certificateCount, practice, projects, quiz] = await Promise.all([
      Certificate.countDocuments({ user, status: 'issued' }),
      Submission.find({ user, state: 'graded' }).populate('topic', 'title').select('topic score passed createdAt').sort({ createdAt: -1 }).lean(),
      ProjectSubmission.find({ user, state: 'graded' }).populate('project', 'title').select('project score passed createdAt').sort({ createdAt: -1 }).lean(),
      QuizAttempt.find({ user, state: 'submitted' }).select('score passed submittedAt').sort({ submittedAt: -1 }).lean(),
    ]);
    const all = [
      ...practice.map(entry => ({ ...entry, title: entry.topic?.title ?? 'Practical exercise' })),
      ...projects.map(entry => ({ ...entry, title: entry.project?.title ?? 'Course project' })),
      ...quiz.map(entry => ({ ...entry, title: 'Final examination', createdAt: entry.submittedAt })),
    ].sort((a, b) => +b.createdAt - +a.createdAt);
    const completedAssessments = new Set([
      ...practice.filter(item => item.passed).map(item => String(item.topic?._id)),
      ...projects.filter(item => item.passed).map(item => String(item.project?._id)),
      ...courses.filter(item => item.progress.examPassed).map(item => String(item.course._id)),
    ]).size;
    ok(res, {
      courses, certificateCount, recent: all.slice(0, 8), completedAssessments,
      average: all.length ? Math.round(all.reduce((sum, item) => sum + item.score, 0) / all.length) : null,
    });
  });
  router.get('/:course', async (req, res) => {
    const course = await findCourse(req.params.course);
    const enrollment = await requireEnrollment(req.user._id, course._id);
    const curriculum = await getCurriculum(course._id);
    const state = await journey(req.user._id, course._id, curriculum);
    ok(res, { course: withCourseCover(course), enrollment, modules: curriculum.modules, state, mode: execution.mode,
      assessment: curriculum.assessment ? {
        minutes: curriculum.assessment.minutes, passingScore: curriculum.assessment.passingScore,
        attemptLimit: curriculum.assessment.attemptLimit, questionCount: curriculum.questionCount,
      } : null });
  });
  router.get('/:course/items/:item', async (req, res) => {
    const { course, curriculum, item, state } = await resolveItem(req.user._id, req.params.course, req.params.item);
    const where = { user: req.user._id, course: course._id };
    const next = curriculum.ordered[curriculum.ordered.findIndex(entry => entry.slug === item.slug) + 1];
    if (item.kind === 'exam') return ok(res, { item, status: state.statuses[item._id], next });

    const isProject = item.kind === 'project';
    const [content, exercise, attempt, resources] = await Promise.all([
      (isProject ? Project : Topic).findById(item._id)
        .select('title description objectives sections takeaways mistakes tips diagram minutes requirements steps criteria').lean(),
      (isProject ? Project.findById(item._id) : PracticalExercise.findOne({ topic: item._id }))
        .select(studentExercise + ' tests').lean(),
      (isProject ? ProjectSubmission.findOne({ ...where, project: item._id }) : Submission.findOne({ ...where, topic: item._id }))
        .sort({ attempt: -1 }).lean(),
      Resource.find({ course: course._id, $or: [{ topic: item._id }, { topic: null }] }).select('name size').lean(),
    ]);
    if (!exercise) throw new HttpError(404, 'This exercise is still being prepared.');
    const { tests, ...safeExercise } = exercise;
    safeExercise.sampleInput = tests.find(test => !test.hidden)?.input ?? '';
    await LessonProgress.updateOne({ ...where, item: item._id }, { $setOnInsert: { kind: item.kind } }, { upsert: true });
    ok(res, { item: { ...item, ...content }, exercise: safeExercise, resources, next,
      status: state.statuses[item._id] === 'completed' ? 'completed' : 'in-progress', attempt: viewAttempt(attempt) });
  });
  router.post('/:course/items/:item/run', async (req, res) => {
    const { item } = await resolveItem(req.user._id, req.params.course, req.params.item);
    const { code, stdin } = input(runInput, req);
    const exercise = await exerciseFor(item);
    if (!exercise || item.kind === 'exam') throw new HttpError(404, 'Code editor is unavailable for this item.');
    const sample = exercise.tests.find(test => !test.hidden);
    ok(res, await execution.run(code, stdin ?? sample?.input ?? '', exercise, sample));
  });
  router.get('/:course/items/:item/walkthrough', async (req, res) => {
    const { item } = await resolveItem(req.user._id, req.params.course, req.params.item);
    const exercise = await exerciseFor(item);
    if (execution.mode !== 'mock' || !exercise?.reference) throw new HttpError(404, 'A demo walkthrough is unavailable.');
    ok(res, { code: exercise.reference });
  });
  router.post('/:course/items/:item/submit', async (req, res) => {
    const { course, curriculum, item } = await resolveItem(req.user._id, req.params.course, req.params.item);
    const exercise = await exerciseFor(item);
    if (!exercise || item.kind === 'exam') throw new HttpError(404, 'This exercise could not be found.');
    const fields = input(attemptInput, req);
    const concept = ['prediction', 'scenario'].includes(exercise.type);
    if (concept ? fields.answer === undefined || fields.answer >= exercise.choices.length : !fields.code?.trim()) {
      throw new HttpError(400, concept ? 'Select an answer.' : 'Enter some Python code.');
    }
    if (!concept && !exercise.tests.length) throw new HttpError(409, 'This exercise has no configured tests.');
    const user = req.user._id;
    const where = { user, course: course._id, ...(item.kind === 'project' ? { project: item._id } : { topic: item._id, exercise: exercise._id }) };
    const Model = item.kind === 'project' ? ProjectSubmission : Submission;
    const requestAttempt = await Model.findOne({ ...where, requestId: fields.requestId }).lean();
    const latest = requestAttempt ?? await Model.findOne(where).sort({ attempt: -1 }).lean();
    let record = requestAttempt ?? (latest?.passed ? latest : null);
    if (!record) {
      if (exercise.attemptLimit && (latest?.attempt ?? 0) >= exercise.attemptLimit) {
        throw new HttpError(409, 'This exercise has reached its attempt limit. Contact your mentor for help.');
      }
      const graded = await execution.evaluate(exercise, fields);
      const ratio = 100 * graded.results.filter(result => result.passed).length / graded.results.length;
      record = await saveAttempt(Model, where, fields, exercise, { ...graded, score: Math.floor(ratio), passed: ratio >= exercise.passingScore });
    }
    if (record.passed) {
      await LessonProgress.updateOne({ user, course: course._id, item: item._id }, {
        $setOnInsert: { kind: item.kind }, $min: { completedAt: record.createdAt },
      }, { upsert: true });
    }
    ok(res, { attempt: viewAttempt(record), progress: await syncProgress(user, course._id, curriculum) });
  });
  return router;
}
