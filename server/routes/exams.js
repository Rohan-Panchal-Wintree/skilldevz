import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { Certificate, Question, QuizAttempt } from '../models/index.js';
import { findCourse, getCurriculum, resolveItem, syncProgress } from '../services/curriculum.js';
import { certificateView, issueCertificate, writeCertificate } from '../services/certificates.js';
import { HttpError, id, input, ok, requireUser } from '../middleware/http.js';

function shuffle(source) {
  const items = [...source];
  for (let index = items.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function examView(attempt, certificate) {
  const submitted = attempt.state === 'submitted';
  return {
    id: attempt._id, state: attempt.state, expiresAt: attempt.expiresAt, serverTime: new Date(),
    answers: attempt.answers, title: attempt.title, passingScore: attempt.passingScore, score: submitted ? attempt.score : null,
    passed: submitted ? attempt.passed : null, certificate,
    questions: attempt.questions.map(({ prompt, options, answer, explanation }) =>
      submitted ? { prompt, options, answer, explanation } : { prompt, options }),
  };
}

async function finish(initial, where, now = new Date()) {
  let attempt = initial;
  for (let retries = 0; retries < 5 && attempt.state === 'active'; retries++) {
    const correct = attempt.questions.filter((question, index) => attempt.answers[index] === question.answer).length;
    const ratio = 100 * correct / attempt.questions.length;
    const graded = await QuizAttempt.findOneAndUpdate({ ...where, _id: attempt._id, state: 'active', answers: attempt.answers }, {
      $set: { state: 'submitted', submittedAt: now, score: Math.floor(ratio), passed: ratio >= attempt.passingScore },
    }, { new: true }).lean();
    if (graded) return graded;
    attempt = await QuizAttempt.findOne({ ...where, _id: attempt._id }).lean();
  }
  if (attempt.state === 'active') throw new HttpError(409, 'Answers are still being saved. Try submitting again.');
  return attempt;
}

export function examRoutes(config) {
  const router = Router();
  router.use(requireUser);
  router.use('/:course', async (req, _res, next) => {
    const context = await resolveItem(req.user._id, req.params.course, 'final-exam');
    req.examContext = { ...context, where: { user: req.user._id, course: context.course._id, assessment: context.item._id } };
    next();
  });
  async function view(req, attempt) {
    if (!attempt) return null;
    const { course, curriculum, where } = req.examContext;
    const actual = attempt.state === 'active' && +attempt.expiresAt <= Date.now() ? await finish(attempt, where) : attempt;
    let certificate;
    if (actual.passed) {
      const record = await issueCertificate(req.user, course, curriculum);
      certificate = certificateView(record, config.PUBLIC_URL);
    }
    return examView(actual, certificate);
  }
  router.get('/:course', async (req, res) => {
    const { where } = req.examContext;
    ok(res, await view(req, await QuizAttempt.findOne(where).sort({ sequence: -1 }).lean()));
  });
  router.post('/:course/start', async (req, res) => {
    const { where, curriculum } = req.examContext;
    const last = await QuizAttempt.findOne(where).sort({ sequence: -1 }).lean();
    if (last?.state === 'active' || last?.passed) return ok(res, await view(req, last));
    const { minutes, passingScore, attemptLimit } = curriculum.assessment;
    if (attemptLimit && (last?.sequence ?? 0) >= attemptLimit) {
      throw new HttpError(409, 'The final exam attempt limit has been reached.');
    }
    const questions = shuffle(await Question.find({ assessment: where.assessment }).select('-_id prompt options answer explanation').lean());
    if (!questions.length) throw new HttpError(409, 'This examination has no questions yet.');
    try {
      const attempt = await QuizAttempt.create({
        ...where, title: curriculum.assessment.title, questions, sequence: (last?.sequence ?? 0) + 1,
        answers: questions.map(() => -1), passingScore, expiresAt: new Date(Date.now() + minutes * 60000),
      });
      return ok(res, await view(req, attempt), 201);
    } catch (error) {
      if (error.code !== 11000) throw error;
      return ok(res, await view(req, await QuizAttempt.findOne(where).sort({ sequence: -1 }).lean()));
    }
  });
  router.patch('/:course/:attempt/answer', async (req, res) => {
    const { index, answer } = input(z.object({ index: z.number().int().min(0).max(249), answer: z.number().int().min(0).max(3) }), req);
    const { where } = req.examContext;
    const filter = { ...where, _id: id(req.params.attempt) };
    const updated = await QuizAttempt.findOneAndUpdate({
      ...filter, state: 'active', expiresAt: { $gt: new Date() }, ['questions.' + index]: { $exists: true },
    }, { $set: { ['answers.' + index]: answer } }, { new: true }).lean();
    if (!updated) throw new HttpError(409, 'This answer could not be saved. The quiz may have ended.');
    ok(res, { index, answer });
  });
  router.post('/:course/:attempt/submit', async (req, res) => {
    const { course, curriculum, where } = req.examContext;
    const attempt = await QuizAttempt.findOne({ ...where, _id: id(req.params.attempt) }).lean();
    if (!attempt) throw new HttpError(404, 'Exam attempt not found.');
    const result = await finish(attempt, where);
    await syncProgress(req.user._id, course._id, curriculum);
    ok(res, await view(req, result));
  });
  return router;
}

export function certificateRoutes(config) {
  const router = Router();
  const lookup = value => z.string().regex(/^SP-[A-F\d-]{36}$/).parse(value.toUpperCase());
  router.get('/verify/:id', async (req, res) => {
    const record = await Certificate.findOne({ publicId: lookup(req.params.id) }).lean();
    if (!record) throw new HttpError(404, 'No certificate matches this ID.');
    ok(res, certificateView(record, config.PUBLIC_URL));
  });
  router.use(requireUser);
  router.get('/', async (req, res) => {
    const records = await Certificate.find({ user: req.user._id, status: 'issued' }).sort({ completedAt: -1 }).lean();
    ok(res, records.map(item => certificateView(item, config.PUBLIC_URL)));
  });
  router.post('/:course/claim', async (req, res) => {
    const course = await findCourse(req.params.course);
    const record = await issueCertificate(req.user, course, await getCurriculum(course._id));
    ok(res, certificateView(record, config.PUBLIC_URL));
  });
  router.get('/:id/pdf', async (req, res) => {
    const record = await Certificate.findOne({ publicId: lookup(req.params.id), user: req.user._id, status: 'issued' }).lean();
    if (!record) throw new HttpError(404, 'Certificate is unavailable.');
    writeCertificate(res, record, config.PUBLIC_URL);
  });
  return router;
}
