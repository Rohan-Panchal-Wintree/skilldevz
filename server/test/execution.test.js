import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { execution } from '../services/execution.js';

test('the sandbox adapter uses remote jobs and requests the configured restrictions', async () => {
  let submitted;
  let polls = 0;
  const provider = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST') {
      const buffer = [];
      for await (const chunk of req) buffer.push(chunk);
      submitted = { url: req.url, headers: req.headers, body: JSON.parse(Buffer.concat(buffer)) };
      return res.end(JSON.stringify({ token: 'sandbox-test-token' }));
    }
    polls += 1;
    res.end(JSON.stringify(polls === 1 ? { status: { id: 2, description: 'Processing' } } :
      { status: { id: 3, description: 'Accepted' }, stdout: Buffer.from('Simulated provider output\n').toString('base64') }));
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  try {
    const runner = execution({
      JUDGE0_URL: 'http://127.0.0.1:' + provider.address().port,
      JUDGE0_PYTHON_ID: 71, JUDGE0_AUTH_TOKEN: 'temporary-provider-token',
    });
    const code = 'print(input())';
    const run = await runner.run(code, 'sample', { tests: [] });
    assert.equal(run.mode, 'sandbox');
    assert.equal(run.output, 'Simulated provider output\n');
    assert.equal(run.status, 'finished');
    assert.equal(polls, 2);
    assert.equal(submitted.url, '/submissions?base64_encoded=true');
    assert.equal(submitted.headers['x-auth-token'], 'temporary-provider-token');
    assert.equal(Buffer.from(submitted.body.source_code, 'base64').toString(), code);
    assert.equal(Buffer.from(submitted.body.stdin, 'base64').toString(), 'sample\n');
    assert.equal(submitted.body.enable_network, false);
    assert.equal(submitted.body.cpu_time_limit, 2);
    assert.equal(submitted.body.wall_time_limit, 4);
    assert.equal(submitted.body.memory_limit, 65536);
    assert.equal(submitted.body.max_processes_and_or_threads, 1);
    assert.equal(submitted.body.max_file_size, 64);
  } finally {
    await new Promise(resolve => provider.close(resolve));
  }
});
