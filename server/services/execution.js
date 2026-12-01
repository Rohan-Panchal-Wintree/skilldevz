import { randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { HttpError } from '../middleware/http.js';

const normalise = value => value.replace(/\r\n/g, '\n');
const stripFinalNewline = value => value.replace(/\n$/, '');
const encode = value => Buffer.from(value).toString('base64');
const decode = value => Buffer.from(value ?? '', 'base64').toString('utf8').slice(0, 5000);
const lines = code => code.split(/\r?\n/).map(line => line.trimEnd())
  .filter(line => line.trim() && !line.trimStart().startsWith('#'));
const literal = /^print\s*\(\s*(?:"([^"\\]*)"|'([^'\\]*)')\s*\)$/;

function mock(code, stdin, challenge, sample) {
  const instructions = lines(code);
  const matches = challenge?.reference && lines(challenge.reference).join('\n') === instructions.join('\n');
  const observed = instructions.map(line => literal.exec(line));
  if (matches && sample && stdin === sample.input) return { output: sample.output, error: '', status: 'simulated' };
  if (observed.length && observed.every(Boolean)) {
    return { output: observed.map(match => match[1] ?? match[2]).join('\n'), error: '', status: 'simulated' };
  }
  return {
    output: '', error: 'The demo adapter can preview literal print() lines and the shown reference solution. Configure a sandbox to execute other Python programs.',
    status: 'unsupported',
  };
}
const fail = () => new HttpError(503, 'The Python sandbox is temporarily unavailable. Try again shortly.');

export function execution(config) {
  const mode = config.JUDGE0_URL ? 'sandbox' : config.NODE_ENV === 'production' ? 'unavailable' : 'mock';

  async function sandbox(code, stdin) {
    const origin = config.JUDGE0_URL.replace(/\/+$/, '');
    const signal = AbortSignal.timeout(20000);
    const headers = { 'Content-Type': 'application/json' };
    if (config.JUDGE0_AUTH_TOKEN) headers['X-Auth-Token'] = config.JUDGE0_AUTH_TOKEN;
    let phase = 'submit';
    let httpStatus, judgeStatus;
    try {
      const post = await fetch(origin + '/submissions?base64_encoded=true', {
        method: 'POST', headers, signal, redirect: 'error',
        body: JSON.stringify({
          language_id: config.JUDGE0_PYTHON_ID, source_code: encode(code), stdin: encode(stdin ? stdin + '\n' : ''),
          cpu_time_limit: 2, cpu_extra_time: 0.5, wall_time_limit: 4, memory_limit: 65536,
          // Some Judge0 Python versions start through a wrapper that forks helper processes.
          max_processes_and_or_threads: 4, max_file_size: 64, enable_network: false,
        }),
      });
      httpStatus = post.status;
      if (!post.ok) throw fail();
      const { token } = await post.json();
      if (typeof token !== 'string' || !/^[a-z\d-]{8,100}$/i.test(token)) throw fail();
      phase = 'poll';
      for (;;) {
        const response = await fetch(origin + '/submissions/' + token + '?base64_encoded=true&fields=stdout,stderr,compile_output,status', {
          headers, signal, redirect: 'error',
        });
        httpStatus = response.status;
        if (!response.ok) throw fail();
        const run = await response.json();
        judgeStatus = Number.isInteger(run.status?.id) ? run.status.id : undefined;
        if (!judgeStatus || judgeStatus >= 13) throw fail();
        if (judgeStatus > 2) {
          return {
            output: decode(run.stdout), error: decode(run.stderr || run.compile_output) || (judgeStatus === 3 ? '' : run.status.description),
            status: judgeStatus === 3 ? 'finished' : 'error',
          };
        }
        await pause(judgeStatus === 1 ? 900 : 500, undefined, { signal });
      }
    } catch (error) {
      console.warn('Judge0 execution failed', {
        phase, httpStatus, judgeStatus, reason: signal.aborted ? 'deadline exceeded' : error.cause?.code ?? error.name,
      });
      throw fail();
    }
  }

  async function run(code, stdin, exercise, sample = exercise.tests[0]) {
    if (mode === 'unavailable') throw fail();
    const result = mode === 'mock' ? mock(code, stdin, exercise, sample) : await sandbox(code, stdin);
    return { mode, ...result };
  }

  async function evaluate(exercise, fields) {
    if (['prediction', 'scenario'].includes(exercise.type)) {
      const passed = fields.answer === exercise.correctChoice;
      return { mode: 'concept', results: [{ label: 'Concept check', passed, feedback: passed ? 'Correct.' : 'Review the concept and try again.' }] };
    }
    const results = await Promise.all(exercise.tests.map(async (test, index) => {
      const expected = stripFinalNewline(normalise(test.output));
      const referenceMatches = mode === 'mock' && exercise.reference &&
        lines(exercise.reference).join('\n') === lines(fields.code).join('\n');
      const checks = Object.entries(test.checks ?? {});
      const marker = '__SKILLPATH_' + randomBytes(12).toString('hex');
      let code = fields.code;
      if (mode === 'sandbox' && checks.length) {
        const pythonValue = value => typeof value === 'boolean' ? (value ? 'True' : 'False') : JSON.stringify(value);
        const conditions = checks.map(([name, value]) => {
          const type = typeof value === 'number' ? (Number.isInteger(value) ? 'int' : 'float') : typeof value === 'boolean' ? 'bool' : 'str';
          const key = JSON.stringify(name);
          return '(type(globals().get(' + key + ')) is ' + type + ' and globals().get(' + key + ') == ' + pythonValue(value) + ')';
        }).join(' and ');
        code += '\n\nif ' + conditions + ':\n    print("' + marker + '")\n';
      }
      const result = referenceMatches ? { output: expected, error: '', status: 'simulated' }
        : await run(code, test.input, exercise, test);
      const raw = normalise(result.output);
      const output = mode === 'sandbox' ? stripFinalNewline(raw) : raw;
      const needsMarker = mode === 'sandbox' && checks.length;
      const shouldMatch = needsMarker ? expected + '\n' + marker : expected;
      const accepted = !result.error && ['finished', 'simulated'].includes(result.status);
      const passed = accepted && output === shouldMatch && (!checks.length || mode === 'sandbox' || Boolean(referenceMatches));
      const feedback = passed ? 'Check passed.' : test.hidden ? 'A private case did not match the requirements.'
        : result.status === 'unsupported' ? 'Use the demo walkthrough or connect a Python sandbox for alternative solutions.'
        : 'Review the expected output, values, and instructions for this exercise.';
      return { label: test.hidden ? 'Private case ' + (index + 1) : test.label, feedback, passed };
    }));
    return { mode, results };
  }
  return { mode, run, evaluate };
}
