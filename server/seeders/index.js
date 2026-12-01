import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../config/env.js';
import { Assessment, BusinessReport, Course, Module, PracticalExercise, Project, Question, Topic, User } from '../models/index.js';
import { course, lessons, modules, projects } from './python.js';
import { questions } from './questions.js';
import * as analytics from './analytics.js';
import { reports } from './reports.js';
import { skillsCourses } from './skills.js';
import { catalogueCourses } from './catalog.js';
import { seedTestStudent } from './testStudent.js';
import { withCourseCover } from '../services/courseCovers.js';

const insert = (Model, where, fields) => Model.findOneAndUpdate(where, { $setOnInsert: fields }, {
  new: true, upsert: true, runValidators: true,
});
async function seedItem(Model, fields) {
  const item = await insert(Model, { slug: fields.slug }, fields);
  await Model.updateOne({ _id: item._id, prices: { $exists: false } }, {
    $set: { prices: fields.prices }, $unset: { price: 1, currency: 1 },
  });
  return item;
}

async function seedCourse({ course, modules, lessons, lessonModuleIndexes, projects = [], exam }) {
  const savedCourse = await seedItem(Course, withCourseCover(course));
  const courseId = savedCourse._id;
  const savedModules = [];
  for (const [index, fields] of modules.entries()) {
    savedModules.push(await insert(Module, { course: courseId, slug: fields.slug }, { ...fields, position: index + 1 }));
  }
  for (const [index, { exercise, ...fields }] of lessons.entries()) {
    const moduleIndex = lessonModuleIndexes[index];
    const topic = await insert(Topic, { course: courseId, slug: fields.slug }, {
      ...fields, position: index + 1, module: savedModules[moduleIndex]._id, preview: index === 0,
    });
    await insert(PracticalExercise, { topic: topic._id }, { ...exercise, course: courseId });
  }
  for (const [index, fields] of projects.entries()) {
    await insert(Project, { course: courseId, slug: fields.slug }, {
      ...fields, position: index + 1, module: savedModules.find(module => module.kind === 'projects')._id,
    });
  }
  const { questions, ...settings } = exam;
  const assessment = await insert(Assessment, { course: courseId }, {
    ...settings, module: savedModules.find(module => module.kind === 'exam')._id,
  });
  for (const fields of questions) {
    await insert(Question, { assessment: assessment._id, position: fields.position }, fields);
  }
  return savedCourse;
}

export async function seed({ studentPassword, mentorPassword, testStudentPassword } = {}) {
  const savedCourse = await seedCourse({
    course, modules, lessons, projects,
    lessonModuleIndexes: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2],
    exam: { title: 'Python Final Examination', minutes: 35, passingScore: 70, questions },
  });
  await seedCourse(analytics);
  for (const skillsCourse of [...skillsCourses, ...catalogueCourses]) await seedCourse(skillsCourse);
  for (const report of reports) {
    await seedItem(BusinessReport, { ...report, published: true });
  }
  await Promise.all([
    ...[Course, BusinessReport].map(Model => Model.updateMany(
      { 'prices.USD': { $exists: false }, 'prices.EUR': { $type: 'number' } },
      [{ $set: { 'prices.USD': '$prices.EUR' } }],
    )),
    Course.updateMany({ 'instructor.name': 'SkillPath Curriculum Team' }, { $set: { 'instructor.name': 'SkillDevz Curriculum Team' } }),
    Course.updateOne({ _id: savedCourse._id, 'instructor.bio': 'The course team develops written explanations, worked examples, practical exercises, and project requirements for this demo learning path.' }, {
      $set: { 'instructor.bio': course.instructor.bio },
    }),
    User.updateOne({ email: 'mentor@skillpath.demo', name: 'SkillPath Mentor' }, { $set: { name: 'SkillDevz Mentor' } }),
    PracticalExercise.updateOne({ course: savedCourse._id, title: 'Your first Python program', exampleOutput: 'Welcome to SkillPath!',
      reference: 'print("Welcome to SkillPath!")' }, { $set: {
      prompt: 'Use print() to display exactly “Welcome to SkillDevz!” on one line. Pass the message as a quoted string.',
      exampleOutput: 'Welcome to SkillDevz!', reference: 'print("Welcome to SkillDevz!")',
      'tests.$[sample].output': 'Welcome to SkillDevz!',
    } }, { arrayFilters: [{ 'sample.output': 'Welcome to SkillPath!' }] }),
    Topic.updateOne({ course: savedCourse._id, slug: 'strings', 'sections.code': 'label = "  SkillPath  ".strip().lower()\nprint(label[:5])\nprint(f"Length: {len(label)}")' },
      { $set: { 'sections.$.code': 'label = "  SkillDevz  ".strip().lower()\nprint(label[:5])\nprint(f"Length: {len(label)}")' } }),
    PracticalExercise.updateOne({ course: savedCourse._id, title: 'Normalise a username', exampleOutput: 'skillpath\nski' }, {
      $set: { exampleOutput: 'skilldevz\nski', 'tests.$[sample].input': '  SkillDevz  ', 'tests.$[sample].output': 'skilldevz\nski' },
    }, { arrayFilters: [{ 'sample.input': '  SkillPath  ', 'sample.output': 'skillpath\nski' }] }),
  ]);
  const demoUsers = [
    ['Demo Student', 'student@skillpath.demo', 'student', studentPassword],
    ['SkillDevz Mentor', 'mentor@skillpath.demo', 'admin', mentorPassword],
  ];
  for (const [name, email, role, password] of demoUsers) {
    if (!password) continue;
    if (password.length < 8 || Buffer.byteLength(password) > 72) {
      throw new Error('Set demo passwords between 8 characters and 72 bytes.');
    }
    await insert(User, { email }, { name, role, passwordHash: await bcrypt.hash(password, 12) });
  }
  if (testStudentPassword) await seedTestStudent(testStudentPassword);
  return savedCourse;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const config = loadConfig();
  await mongoose.connect(config.MONGODB_URI);
  try {
    const demoUsers = config.NODE_ENV === 'production' ? {} : {
      studentPassword: process.env.DEMO_STUDENT_PASSWORD, mentorPassword: process.env.DEMO_MENTOR_PASSWORD,
    };
    await seed({
      ...demoUsers, testStudentPassword: process.env.TEST_STUDENT_PASSWORD,
    });
    console.log('SkillDevz curriculum seeded.');
  } finally {
    await mongoose.disconnect();
  }
}
