import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { sessionReport } from './report.ts';

test('links an explicit agent request and deduplicates streamed response usage', async () => {
  const file = fileURLToPath(new URL('./demo/session.jsonl', import.meta.url));
  const report = await sessionReport(file);
  assert.equal(report.rows.length, 3);
  assert.equal(report.rows[0].status, 'unknown');
  assert.deepEqual(report.rows[2], {
    source: 'agent-review',
    response: 1,
    requested: 'sonnet',
    recorded: 'claude-haiku-4-5-20251001',
    input: 42,
    output: 16,
    status: 'mismatch',
  });
  assert.deepEqual(report.breakdown.map(row => row.percent), [66.7, 33.3]);
});

test('reports missing fields and tolerates a partial JSONL line', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'whichmodel-'));
  try {
    const file = join(directory, 'session.jsonl');
    await writeFile(file, '{"type":"assistant","message":{"id":"unknown"}}\n{"partial":');
    const report = await sessionReport(file);
    assert.equal(report.skippedLines, 1);
    assert.equal(report.rows[0].recorded, null);
    assert.equal(report.rows[0].output, null);
    assert.equal(report.rows[0].status, 'unknown');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
