#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { latestSession, sessionReport } from './report.ts';

const help = `Usage: whichmodel [session.jsonl | --demo] [--json]

With no path, read the most recently modified Claude Code session.
--demo   Read a bundled synthetic session.
--json   Emit the report as JSON.
--help   Show this help.`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { demo: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' } },
  });
  if (values.help) {
    console.log(help);
  } else {
    if (positionals.length > 1 || (values.demo && positionals.length)) throw new Error(help);
    const file = values.demo
      ? fileURLToPath(new URL('./demo/session.jsonl', import.meta.url))
      : positionals[0] ?? await latestSession(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'));
    const report = await sessionReport(file);
    if (values.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(values.demo ? 'Claude Code model audit (synthetic demo)' : 'Claude Code model audit');
      if (!report.rows.length) console.log('No assistant responses found.');
      for (const row of report.rows) {
        const flag = row.status === 'mismatch' ? '  MISMATCH' : '';
        console.log(`${row.source} #${row.response}  ${row.requested ?? '?'} → ${row.recorded ?? '?'}`
          + `  (${row.input ?? '?'} input, ${row.output ?? '?'} output)${flag}`);
      }
      if (report.breakdown.length) {
        console.log('\nShare of recorded assistant responses');
        for (const row of report.breakdown) console.log(`  ${row.model}  ${row.percent}% (${row.responses})`);
      }
      if (report.skippedLines) console.warn(`Skipped ${report.skippedLines} malformed JSONL line(s).`);
    }
  }
} catch (error) {
  console.error(`whichmodel: ${(error as Error).message}`);
  process.exitCode = 1;
}
