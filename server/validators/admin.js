import { z } from 'zod';
import { objectId, slug } from '../middleware/http.js';
import { coursePriceInput } from '../services/pricing.js';

const line = (max = 160) => z.string().trim().min(1).max(max);
const block = (max = 5000) => z.string().max(max);
const list = (max = 20) => z.array(line(1000)).max(max);
const position = z.number().int().min(1).max(1000);
const score = z.number().int().min(1).max(100);
const limit = z.number().int().min(0).max(100);
const label = { course: objectId, slug, title: line(), description: line(2000), position };
const section = z.object({ heading: line(), body: line(5000), code: block().optional(), output: block(3000).optional() });
const content = {
  objectives: list(), sections: z.array(section).min(1).max(20),
  takeaways: list(), mistakes: list(), tips: list(), diagram: list(7), minutes: z.number().int().min(1).max(600),
};
const test = z.object({
  label: line(120), input: block().default(''), output: line(5000), hidden: z.boolean().default(false),
  checks: z.record(z.string().regex(/^[a-z_]\w{0,79}$/i), z.union([z.string().max(500), z.number().finite(), z.boolean()])).optional(),
});
const challenge = {
  title: line(), prompt: line(8000), difficulty: z.enum(['Easy', 'Medium', 'Project']),
  starter: block(12000), exampleOutput: block(), reference: block(12000).optional(),
  hints: list(), tests: z.array(test).max(8), passingScore: score, attemptLimit: limit,
  type: z.enum(['coding', 'debugging', 'fill-in', 'prediction', 'scenario']),
  choices: list(4).optional(), correctChoice: z.number().int().min(0).max(3).optional(),
};
function checkExercise(fields, ctx) {
  const concept = ['prediction', 'scenario'].includes(fields.type);
  if (concept && (fields.choices?.length < 2 || fields.choices?.[fields.correctChoice] === undefined)) {
    ctx.addIssue({ code: 'custom', message: 'Provide at least two choices and a correct choice.' });
  }
  if (!concept && !fields.tests.some(test => !test.hidden)) {
    ctx.addIssue({ code: 'custom', message: 'Add at least one sample test before saving.' });
  }
}
export const adminSchemas = {
  courses: z.object({
    slug, title: line(), subtitle: line(240).optional(), description: line(2400),
    cover: z.string().regex(/^\/[a-z\d/_-]+\.(png|jpe?g|webp)$/i), level: line(100), duration: line(70),
    prices: coursePriceInput,
    outcomes: list(), prerequisites: list(), skills: list(), published: z.boolean(),
    instructor: z.object({ name: line(120), role: line(120), bio: line(800) }),
  }),
  modules: z.object({ ...label, kind: z.enum(['lessons', 'projects', 'exam']) }),
  topics: z.object({ ...label, ...content, module: objectId, preview: z.boolean() }),
  projects: z.object({
    ...label, ...content, ...challenge, module: objectId, requirements: list(), steps: list(), criteria: list(),
  }).superRefine(checkExercise),
  exercises: z.object({ ...challenge, course: objectId, topic: objectId }).superRefine(checkExercise),
  assessments: z.object({
    course: objectId, module: objectId, title: line(), passingScore: score, attemptLimit: limit,
    minutes: z.number().int().min(1).max(180),
  }),
  questions: z.object({
    assessment: objectId, position: position.max(250), prompt: line(1000), options: z.array(line(1000)).length(4),
    answer: z.number().int().min(0).max(3), explanation: line(2000),
  }).refine(value => new Set(value.options).size === 4, 'Options must be distinct.'),
};
