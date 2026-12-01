import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import supertest from 'supertest';
import { io } from 'socket.io-client';
import { createApp } from '../app.js';
import * as models from '../models/index.js';
import { seed } from '../seeders/index.js';
import { seedTestStudent } from '../seeders/testStudent.js';
import { questions } from '../seeders/questions.js';
import * as analytics from '../seeders/analytics.js';
import { skillsCourses } from '../seeders/skills.js';
import { catalogueCourses } from '../seeders/catalog.js';

const config = {
  NODE_ENV: 'test', JWT_SECRET: 'test-secret-for-throwaway-integration-testing',
  CLIENT_ORIGIN: 'http://localhost:5173', PUBLIC_URL: 'http://localhost:5173',
};
const mentorPassword = 'MentorIntegration!2026';
const student = { name: 'Python Learner', email: 'learner@example.test', password: 'LocalRegistration!2026' };
const course = 'python-programming';
const base = '/api/learning/' + course;
const first = base + '/items/what-is-programming';
const second = base + '/items/variables-and-data-types';
const exam = '/api/quizzes/' + course;
const approved = () => ({ scenario: 'success', requestId: randomUUID() });
const getData = response => response.body.data;
let db, server, address;

before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(models).map(Model => Model.init()));
  await seed({ mentorPassword });
  ({ server } = createApp(config));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  address = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await db?.stop();
});

test('a new learner can finish the demo course and verify a PDF certificate', { timeout: 45000 }, async () => {
  const guest = supertest(address);
  const learner = supertest.agent(address);
  const staff = supertest.agent(address);
  const catalog = getData(await guest.get('/api/courses/' + course).expect(200));
  assert.equal(catalog.modules.length, 5);
  assert.equal(catalog.topicCount, 14);
  assert.equal(catalog.exerciseCount, 14);
  assert.equal(catalog.projectCount, 3);
  assert.equal(catalog.questionCount, 25);
  assert.equal(catalog.passingScore, 70);
  await guest.get('/api/courses/' + course + '/preview/what-is-programming').expect(404);
  await guest.get('/api/courses/' + course + '/preview/variables-and-data-types').expect(404);
  await guest.get(first).expect(401);
  await guest.post('/api/checkout/' + course).send(approved()).expect(401);
  await guest.post('/api/auth/register').send({ ...student, confirmPassword: 'incorrect' }).expect(400);
  const registration = await learner.post('/api/auth/register').send({ ...student, confirmPassword: student.password }).expect(201);
  const cookie = registration.headers['set-cookie'][0].split(';')[0];
  const user = getData(registration);
  assert.match(registration.headers['set-cookie'][0], /HttpOnly/);
  assert.equal(user.role, 'student');
  await learner.get(first).expect(403);
  await learner.get('/api/admin/users').expect(403);
  await learner.post('/api/checkout/' + course).send({ ...approved(), cardNumber: '4242424242424242' }).expect(400);
  await learner.post('/api/checkout/' + course).send({ scenario: 'failure', requestId: randomUUID() }).expect(402);
  await learner.get(base).expect(403);
  assert.equal(await models.Enrollment.countDocuments(), 0);

  const checkouts = await Promise.all(Array.from({ length: 3 }, () => learner.post('/api/checkout/' + course).send(approved())));
  for (const result of checkouts) assert.ok([200, 201].includes(result.status), JSON.stringify(result.body));
  assert.equal(await models.Enrollment.countDocuments(), 1);
  assert.equal(await models.DemoTransaction.countDocuments({ status: 'paid' }), 1);
  assert.equal(await models.DemoTransaction.countDocuments({ status: 'failed' }), 1);

  const dashboard = getData(await learner.get('/api/learning/dashboard').expect(200));
  assert.equal(dashboard.courses[0].progress.percentage, 0);
  assert.equal(dashboard.courses[0].course.cover, '/course-covers/' + course + '.jpg');
  const workspace = getData(await learner.get(base).expect(200));
  const opening = getData(await learner.get(first).expect(200));
  assert.equal(opening.exercise.tests, undefined);
  assert.equal(opening.exercise.reference, undefined);
  await learner.get(second).expect(403);
  await learner.post(second + '/submit').send({ code: 'pass', requestId: randomUUID() }).expect(403);
  await learner.get(base + '/items/student-grades').expect(403);
  await learner.post(exam + '/start').expect(403);
  await learner.post('/api/certificates/' + course + '/claim').expect(403);
  await guest.post('/api/auth/logout').set('Origin', 'https://other.example').expect(403);

  const studentCode = 'print("Welcome to SkillDevz!")';
  const run = getData(await learner.post(first + '/run').send({ code: studentCode }).expect(200));
  assert.deepEqual(run, { mode: 'mock', output: 'Welcome to SkillDevz!', error: '', status: 'simulated' });
  const failure = getData(await learner.post(first + '/submit').send({ code: 'print("Welcome to SkillDevz! ")', requestId: randomUUID() }).expect(200));
  assert.equal(failure.attempt.passed, false);
  await learner.get(second).expect(403);
  const successfulAttempt = { code: studentCode, requestId: randomUUID() };
  const firstPass = getData(await learner.post(first + '/submit').send(successfulAttempt).expect(200));
  assert.equal(firstPass.attempt.passed, true);
  assert.equal(firstPass.attempt.attempt, 2);
  const repeat = getData(await learner.post(first + '/submit').send(successfulAttempt).expect(200));
  assert.equal(repeat.attempt._id, firstPass.attempt._id);
  assert.equal(await models.Submission.countDocuments(), 2);
  await learner.get(second).expect(200);

  await learner.post('/api/auth/logout').expect(200);
  await guest.get(base).set('Cookie', cookie).expect(401);
  await learner.post('/api/auth/login').send({ email: student.email, password: 'wrong-password' }).expect(401);
  await learner.post('/api/auth/login').send({ email: student.email, password: student.password }).expect(200);
  assert.equal(getData(await learner.get(base).expect(200)).state.current.slug, 'variables-and-data-types');

  const mentorLogin = await staff.post('/api/auth/login').send({ email: 'mentor@skillpath.demo', password: mentorPassword }).expect(200);
  const socket = io(address, { extraHeaders: { Cookie: mentorLogin.headers['set-cookie'][0].split(';')[0] } });
  try {
    await once(socket, 'connect');
    assert.equal(getData(await learner.get('/api/chat').expect(200)).available, false);
    const presence = once(socket, 'availability');
    socket.emit('mentor:availability', true);
    assert.deepEqual(await presence, [true]);
    const announcement = once(socket, 'conversation:update');
    const chat = getData(await learner.post('/api/chat').send({ course, subject: 'Help with variables', topic: 'variables-and-data-types' }).expect(201));
    assert.deepEqual(await announcement, [chat._id]);
    const path = '/api/chat/' + chat._id;
    await learner.post(path + '/messages').field('body', 'Why is 20 an integer?').field('snippet', 'student_age = 20').expect(201);
    assert.equal(getData(await staff.get('/api/chat').expect(200)).records[0].unread, 1);
    await staff.post(path + '/read').expect(200);
    await staff.post(path + '/messages').field('body', 'Whole number literals use int.').expect(201);
    const thread = getData(await learner.get(path).expect(200));
    assert.equal(thread.messages.length, 2);
    assert.equal(thread.conversation.topic.title, 'Variables and Data Types');
    await learner.patch(path + '/status').send({ status: 'resolved' }).expect(403);
    await staff.patch(path + '/status').send({ status: 'resolved' }).expect(200);
    await learner.post(path + '/messages').field('body', 'Check').expect(409);
  } finally { socket.disconnect(); }

  const runs = workspace.modules.flatMap(module => module.items);
  for (const item of runs.filter(item => item.kind !== 'exam').slice(1)) {
    const path = base + '/items/' + item.slug;
    await learner.get(path).expect(200);
    const { code } = getData(await learner.get(path + '/walkthrough').expect(200));
    const result = getData(await learner.post(path + '/submit').send({ code, requestId: randomUUID() }).expect(200));
    assert.equal(result.attempt.passed, true, item.title);
  }
  const incomplete = getData(await learner.get(base).expect(200));
  assert.equal(incomplete.state.completed, 17);
  assert.equal(incomplete.state.current.slug, 'final-exam');
  await learner.post('/api/certificates/' + course + '/claim').expect(403);

  const failedTest = getData(await learner.post(exam + '/start').expect(201));
  await models.QuizAttempt.updateOne({ _id: failedTest.id }, { $set: { expiresAt: new Date(Date.now() - 10000) } });
  await learner.patch(exam + '/' + failedTest.id + '/answer').send({ index: 0, answer: 0 }).expect(409);
  const failedExam = getData(await learner.get(exam).expect(200));
  assert.equal(failedExam.passed, false);
  assert.equal(failedExam.score, 0);
  assert.equal(failedExam.questions.length, 25);
  assert.ok(failedExam.questions[0].explanation);

  const final = getData(await learner.post(exam + '/start').expect(201));
  assert.equal(final.questions.length, 25);
  assert.ok(final.questions.every(question => !Object.hasOwn(question, 'answer') && question.options.length === 4));
  assert.deepEqual(getData(await learner.post(exam + '/start').expect(200)).id, final.id);
  const answers = new Map(questions.map(question => [question.prompt, question.answer]));
  for (const [index, question] of final.questions.entries()) {
    await learner.patch(exam + '/' + final.id + '/answer').send({ index, answer: answers.get(question.prompt) }).expect(200);
  }
  const grade = getData(await learner.post(exam + '/' + final.id + '/submit').expect(200));
  assert.equal(grade.passed, true);
  assert.equal(grade.score, 100);
  const cert = grade.certificate;
  assert.equal(cert.studentName, student.name);
  assert.equal(cert.status, 'issued');
  assert.equal(await models.Certificate.countDocuments(), 1);
  assert.equal(getData(await learner.get(base).expect(200)).state.percentage, 100);
  assert.equal(getData(await learner.get('/api/certificates').expect(200))[0].publicId, cert.publicId);
  const pdfResponse = await learner.get('/api/certificates/' + cert.publicId + '/pdf').expect('Content-Type', /pdf/).expect(200);
  assert.match(pdfResponse.body.subarray(0, 5).toString(), /^%PDF-/);
  const verify = '/api/certificates/verify/' + cert.publicId;
  assert.equal(getData(await guest.get(verify).expect(200)).status, 'issued');
  await guest.get('/api/certificates/' + cert.publicId + '/pdf').expect(401);
  const record = await models.Certificate.findOne({ publicId: cert.publicId });
  await staff.post('/api/admin/certificates/' + record._id + '/revoke').expect(200);
  assert.equal(getData(await guest.get(verify).expect(200)).status, 'revoked');
  await learner.get('/api/certificates/' + cert.publicId + '/pdf').expect(404);
  await staff.post('/api/admin/certificates/issue').send({ user: user.id, course: catalog.course._id }).expect(200);
  assert.equal(getData(await guest.get(verify).expect(200)).status, 'issued');
});

test('admin can edit curriculum and upload locked resources', async () => {
  const staff = supertest.agent(address);
  await staff.post('/api/auth/login').send({ email: 'mentor@skillpath.demo', password: mentorPassword }).expect(200);
  const catalog = getData(await staff.get('/api/admin/courses').expect(200));
  const course = catalog.records.find(item => item.slug === 'python-programming');
  const { records } = getData(await staff.get('/api/admin/topics').expect(200));
  const topic = records.find(item => item.course === course._id && item.slug === 'variables-and-data-types');
  const fields = { ...topic, description: 'Name values and convert types with confidence.' };
  for (const key of ['_id', 'createdAt', 'updatedAt']) delete fields[key];
  const edited = getData(await staff.patch('/api/admin/topics/' + topic._id).send(fields).expect(200));
  assert.equal(edited.description, fields.description);
  const upload = getData(await staff.post('/api/admin/resources/upload').field('course', course._id).field('topic', topic._id)
    .attach('file', Buffer.from('A course resource.'), { filename: 'study.txt', contentType: 'text/plain' }).expect(201));
  await supertest(address).get('/api/resources/' + upload.id).expect(401);
  await staff.get('/api/resources/' + upload.id).expect(403);
  const learner = supertest.agent(address);
  await learner.post('/api/auth/register').send({
    ...student, email: 'resource-learner@example.test', confirmPassword: student.password,
  }).expect(201);
  await learner.post('/api/checkout/' + course.slug).send(approved()).expect(201);
  await learner.get('/api/resources/' + upload.id).expect(403);
  await learner.post(first + '/submit').send({ code: 'print("Welcome to SkillDevz!")', requestId: randomUUID() }).expect(200);
  const file = await learner.get('/api/resources/' + upload.id).expect(200);
  assert.equal(file.text, 'A course resource.');
});

test('the analytics course has its own paid enrollment, assessments, and certificate', async () => {
  const guest = supertest(address);
  const learner = supertest.agent(address);
  const slug = analytics.course.slug;
  const basePath = '/api/learning/' + slug;
  const examPath = '/api/quizzes/' + slug;
  const courses = getData(await guest.get('/api/courses').expect(200));
  assert.deepEqual(courses.map(item => item.slug), [course, slug, ...[...skillsCourses, ...catalogueCourses].map(item => item.course.slug)]);
  const details = getData(await guest.get('/api/courses/' + slug).expect(200));
  assert.equal(details.topicCount, 4);
  assert.equal(details.questionCount, 8);
  await guest.get('/api/courses/' + slug + '/preview/' + analytics.lessons[0].slug).expect(404);
  await learner.post('/api/auth/register').send({
    ...student, email: 'analytics-learner@example.test', confirmPassword: student.password,
  }).expect(201);
  await learner.post('/api/checkout/' + slug).send(approved()).expect(201);
  await learner.get('/api/learning/' + course).expect(403);
  await learner.get(basePath + '/items/' + analytics.lessons[1].slug).expect(403);
  for (const lesson of analytics.lessons) {
    const path = basePath + '/items/' + lesson.slug;
    const { exercise } = getData(await learner.get(path).expect(200));
    assert.equal(exercise.type, 'scenario');
    assert.equal(exercise.correctChoice, undefined);
    const grade = getData(await learner.post(path + '/submit').send({
      answer: lesson.exercise.correctChoice, requestId: randomUUID(),
    }).expect(200));
    assert.equal(grade.attempt.passed, true);
  }
  const exam = getData(await learner.post(examPath + '/start').expect(201));
  const key = new Map(analytics.exam.questions.map(question => [question.prompt, question.answer]));
  for (const [index, question] of exam.questions.entries()) {
    await learner.patch(examPath + '/' + exam.id + '/answer').send({ index, answer: key.get(question.prompt) }).expect(200);
  }
  const finished = getData(await learner.post(examPath + '/' + exam.id + '/submit').expect(200));
  assert.equal(finished.passed, true);
  assert.match(finished.certificate.courseTitle, /Business Analytics Essentials/);
});

test('report catalogue previews are public and a successful purchase unlocks only the buyer’s PDF', async () => {
  const guest = supertest(address);
  const buyer = supertest.agent(address);
  const anotherUser = supertest.agent(address);
  const catalog = getData(await guest.get('/api/reports').expect(200));
  assert.equal(catalog.length, 3);
  assert.ok(catalog.every(report => !report.sections && !report.purchased));
  const report = catalog.find(item => item.slug === 'retail-performance-benchmark');
  const path = '/api/reports/' + report.slug;
  const purchase = '/api/checkout/reports/' + report.slug;
  const pdf = path + '/pdf';
  await guest.post(purchase).send(approved()).expect(401);
  await guest.get(pdf).expect(401);
  await buyer.post('/api/auth/register').send({
    ...student, email: 'report-buyer@example.test', confirmPassword: student.password,
  }).expect(201);
  await anotherUser.post('/api/auth/login').send({ email: 'mentor@skillpath.demo', password: mentorPassword }).expect(200);
  await buyer.get(pdf).expect(403);
  await buyer.post(purchase).send({ scenario: 'failure', requestId: randomUUID() }).expect(402);
  await buyer.get(pdf).expect(403);
  const receipt = getData(await buyer.post(purchase).send(approved()).expect(201));
  const repeat = getData(await buyer.post(purchase).send(approved()).expect(200));
  assert.equal(repeat.reference, receipt.reference);
  assert.equal(getData(await buyer.get(path).expect(200)).purchased, true);
  assert.equal(getData(await buyer.get('/api/reports').expect(200)).filter(item => item.purchased).length, 1);
  assert.equal(getData(await anotherUser.get(path).expect(200)).purchased, false);
  await anotherUser.get(pdf).expect(403);
  const file = await buyer.get(pdf).expect('Content-Type', /pdf/).expect(200);
  assert.match(file.headers['content-disposition'], /retail-performance-benchmark\.pdf/);
  assert.equal(file.body.subarray(0, 5).toString(), '%PDF-');
});

test('project management and digital marketing each award a certificate after their own assessments', async () => {
  const learner = supertest.agent(address);
  await learner.post('/api/auth/register').send({
    ...student, email: 'skills-learner@example.test', confirmPassword: student.password,
  }).expect(201);
  for (const definition of skillsCourses) {
    const { slug, title } = definition.course;
    await learner.post('/api/checkout/' + slug).send(approved()).expect(201);
    for (const lesson of definition.lessons) {
      const path = '/api/learning/' + slug + '/items/' + lesson.slug;
      const result = getData(await learner.post(path + '/submit').send({
        answer: lesson.exercise.correctChoice, requestId: randomUUID(),
      }).expect(200));
      assert.equal(result.attempt.passed, true, lesson.title);
    }
    const path = '/api/quizzes/' + slug;
    const exam = getData(await learner.post(path + '/start').expect(201));
    const answers = new Map(definition.exam.questions.map(question => [question.prompt, question.answer]));
    for (const [index, question] of exam.questions.entries()) {
      await learner.patch(path + '/' + exam.id + '/answer').send({ index, answer: answers.get(question.prompt) }).expect(200);
    }
    const passed = getData(await learner.post(path + '/' + exam.id + '/submit').expect(200));
    assert.equal(passed.score, 100);
    assert.ok(passed.certificate.courseTitle.startsWith(title));
  }
  assert.equal(getData(await learner.get('/api/certificates').expect(200)).length, 2);
});

test('the ten-course catalog preserves independent EUR, AED and USD prices through reseeding and updates', async () => {
  const guest = supertest(address);
  const catalog = getData(await guest.get('/api/courses').expect(200));
  assert.equal(catalog.length, 10);
  assert.ok(catalog.every(item => item.cover === '/course-covers/' + item.slug + '.jpg'));
  assert.equal(Math.min(...catalog.map(item => item.prices.EUR)), 1000);
  assert.equal(Math.max(...catalog.map(item => item.prices.EUR)), 50000);
  assert.ok(catalog.every(item => Number.isInteger(item.prices.AED) && item.prices.USD === item.prices.EUR && !Object.hasOwn(item, 'price')));
  for (const { course: { slug }, lessons } of catalogueCourses) {
    const details = getData(await guest.get('/api/courses/' + slug).expect(200));
    assert.equal(details.topicCount, lessons.length);
    await guest.get('/api/courses/' + slug + '/preview/' + lessons[0].slug).expect(404);
  }
  const course = catalog.find(item => item.slug === 'workplace-communication');
  await models.Course.updateOne({ _id: course._id }, { $set: { cover: '/project-management.png' } });
  const oldCover = getData(await guest.get('/api/courses/' + course.slug).expect(200));
  assert.equal(oldCover.course.cover, course.cover);
  await models.Course.updateOne({ _id: course._id }, { $set: { cover: '/custom-course.webp' } });
  const customCover = getData(await guest.get('/api/courses/' + course.slug).expect(200));
  assert.equal(customCover.course.cover, '/custom-course.webp');
  await models.Course.updateOne({ _id: course._id }, { $set: { cover: course.cover } });
  await models.Course.updateOne({ _id: course._id }, { $unset: { prices: 1 }, $set: { currency: 'USD', price: 2900 } });
  await seed();
  assert.deepEqual(getData(await guest.get('/api/courses/' + course.slug).expect(200)).course.prices, { EUR: 1000, AED: 4000, USD: 1000 });

  const staff = supertest.agent(address);
  const buyer = supertest.agent(address);
  const prices = { EUR: 1250, AED: 5150 };
  const endpoint = '/api/admin/courses/' + course._id + '/prices';
  await staff.post('/api/auth/login').send({ email: 'mentor@skillpath.demo', password: mentorPassword }).expect(200);
  await buyer.post('/api/auth/register').send({
    ...student, email: 'aed-buyer@example.test', confirmPassword: student.password,
  }).expect(201);
  await buyer.patch(endpoint).send(prices).expect(403);
  await staff.patch(endpoint).send({ EUR: 50100, AED: 4000 }).expect(400);
  await staff.patch(endpoint).send({ ...prices, USD: 650 }).expect(400);
  await staff.patch(endpoint).send({ ...prices, USD: 1500 }).expect(200);
  await staff.patch(endpoint).send(prices).expect(200);
  await seed();
  assert.deepEqual(getData(await guest.get('/api/courses/' + course.slug).expect(200)).course.prices, { ...prices, USD: 1500 });
  const checkout = '/api/checkout/' + course.slug;
  await buyer.post(checkout).send({ ...approved(), currency: 'GBP' }).expect(400);
  await buyer.post(checkout).send({ ...approved(), currency: 'AED', expectedAmount: 4000 }).expect(409);
  const enrolled = getData(await buyer.post(checkout).send({ ...approved(), currency: 'AED', expectedAmount: 5150 }).expect(201));
  const transaction = await models.DemoTransaction.findById(enrolled.enrollment.transaction).lean();
  assert.equal(transaction.amount, 5150);
  assert.equal(transaction.currency, 'AED');
});

test('the test student can learn with two seeded courses while checkout is disabled', async () => {
  const password = 'IntegrationTestStudent!2026';
  await seedTestStudent(password);
  await seedTestStudent(password);
  const { app } = createApp({ ...config, NODE_ENV: 'development' });
  const learner = supertest.agent(app);
  const login = getData(await learner.post('/api/auth/login').send({
    email: 'test@skilldevz.com', password,
  }).expect(200));
  assert.equal(login.role, 'student');
  const dashboard = getData(await learner.get('/api/learning/dashboard').expect(200));
  assert.deepEqual(dashboard.courses.map(entry => entry.course.slug).sort(), ['business-analytics', course]);
  await learner.get(first).expect(200);
  await learner.get('/api/learning/business-analytics').expect(200);
  await learner.get('/api/learning/project-management-fundamentals').expect(403);
  await learner.post('/api/checkout/' + course).send(approved()).expect(404);
  await learner.post('/api/checkout/reports/retail-performance-benchmark').send(approved()).expect(404);
});
