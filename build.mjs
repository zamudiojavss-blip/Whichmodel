import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

const output = new URL('./dist/', import.meta.url);
await mkdir(output, { recursive: true });
for (const name of ['cli', 'report']) {
  let source = await readFile(new URL(`./${name}.ts`, import.meta.url), 'utf8');
  if (name === 'cli') {
    source = source.replace("'./report.ts'", "'./report.js'")
      .replace("'./demo/session.jsonl'", "'../demo/session.jsonl'");
  }
  await writeFile(new URL(`${name}.js`, output), stripTypeScriptTypes(source), { mode: 0o755 });
}
