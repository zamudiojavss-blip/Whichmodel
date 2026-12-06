import { createReadStream } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

type Content = {
  type?: string;
  name?: string;
  id?: string;
  input?: { model?: string };
  tool_use_id?: string;
  is_error?: boolean;
};

type TranscriptEntry = {
  type?: string;
  uuid?: string;
  toolUseResult?: { agentId?: string };
  message?: {
    id?: string;
    model?: string;
    usage?: { input_tokens?: number; output_tokens?: number };
    content?: Content[];
  };
};

const modelId = /^[a-z0-9][a-z0-9._:/-]{0,127}$/i;

function modelName(value: unknown) {
  return typeof value === 'string' && modelId.test(value) && value !== '<synthetic>'
    ? value.toLowerCase()
    : null;
}

function tokenCount(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function family(model: string) {
  return model.match(/(?:^|[-./:])(opus|sonnet|haiku)(?=$|[-./:])/)?.[1] ?? model;
}

function comparison(requested: string | null, recorded: string | null) {
  if (!requested || !recorded) return 'unknown';
  if (requested === recorded) return 'match';
  if (['opus', 'sonnet', 'haiku'].includes(requested)) {
    const recordedFamily = family(recorded);
    if (!['opus', 'sonnet', 'haiku'].includes(recordedFamily)) return 'unknown';
    return recordedFamily === requested ? 'match' : 'mismatch';
  }
  // Provider IDs and aliases can refer to the same version without spelling it identically.
  if (family(requested) !== requested && family(requested) === family(recorded)) return 'unknown';
  if (family(requested) === requested || family(recorded) === recorded) return 'unknown';
  return 'mismatch';
}

async function readTrace(file: string) {
  const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  const responses = new Map<string, {
    recorded: string | null;
    input: number | null;
    output: number | null;
  }>();
  const requests = new Map<string, string>();
  const links = new Map<string, string>();
  let skippedLines = 0;
  let lineNumber = 0;

  for await (const line of lines) {
    lineNumber += 1;
    if (!line.trim()) continue;
    let entry: TranscriptEntry;
    try {
      entry = JSON.parse(line);
    } catch {
      skippedLines += 1;
      continue;
    }

    const message = entry?.message;
    const blocks = Array.isArray(message?.content) ? message.content : [];
    if (entry?.type === 'assistant' && message && message.model !== '<synthetic>') {
      const id = message.id || entry.uuid || String(lineNumber);
      const earlier = responses.get(id);
      responses.set(id, {
        recorded: modelName(message.model) ?? earlier?.recorded ?? null,
        input: tokenCount(message.usage?.input_tokens) ?? earlier?.input ?? null,
        output: tokenCount(message.usage?.output_tokens) ?? earlier?.output ?? null,
      });
      for (const block of blocks) {
        if (block?.type !== 'tool_use' || !block.id || !['Agent', 'Task'].includes(block.name ?? '')) continue;
        const model = modelName(block.input?.model);
        if (model) requests.set(block.id, model);
      }
    }

    const agentId = entry?.toolUseResult?.agentId;
    if (entry?.type === 'user' && typeof agentId === 'string') {
      const results = blocks.filter(block => block?.type === 'tool_result');
      const result = results[0];
      if (results.length === 1 && !result?.is_error && result?.tool_use_id) {
        links.set(agentId, result.tool_use_id);
      }
    }
  }

  return { responses: [...responses.values()], requests, links, skippedLines };
}

async function entries(directory: string) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function latestSession(configDirectory: string) {
  const projects = join(configDirectory, 'projects');
  let latest: { file: string; modified: number } | undefined;
  const { stat } = await import('node:fs/promises');
  for (const project of await entries(projects)) {
    if (!project.isDirectory()) continue;
    const directory = join(projects, project.name);
    for (const child of await entries(directory)) {
      if (!child.isFile() || !child.name.endsWith('.jsonl')) continue;
      const file = join(directory, child.name);
      const { mtimeMs } = await stat(file);
      if (!latest || mtimeMs > latest.modified) latest = { file, modified: mtimeMs };
    }
  }
  if (!latest) throw new Error('No session transcripts found. Pass a session JSONL path or try --demo.');
  return latest.file;
}

export async function sessionReport(file: string) {
  const session = basename(file, '.jsonl');
  const directory = join(dirname(file), session, 'subagents');
  const agentFiles = (await entries(directory))
    .filter(entry => entry.isFile() && /^agent-[a-z0-9_-]+\.jsonl$/i.test(entry.name))
    .map(entry => entry.name)
    .sort();
  const traces = await Promise.all([file, ...agentFiles.map(name => join(directory, name))].map(readTrace));

  const rows = [];
  const counts = new Map<string, number>();
  for (const [index, trace] of traces.entries()) {
    const name = index === 0 ? 'session' : basename(agentFiles[index - 1], '.jsonl');
    const launchRequests = new Set<string>();
    if (index > 0) {
      const agentId = name.slice('agent-'.length);
      let sidecarToolId: string | undefined;
      try {
        const sidecar = JSON.parse(await readFile(join(directory, name + '.meta.json'), 'utf8'));
        if (typeof sidecar?.toolUseId === 'string') sidecarToolId = sidecar.toolUseId;
      } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      for (const parent of traces) {
        const linkedId = parent.links.get(agentId);
        for (const id of [linkedId, sidecarToolId]) {
          const request = id && parent.requests.get(id);
          if (request) launchRequests.add(request);
        }
      }
    }
    const requested = launchRequests.size === 1 ? [...launchRequests][0] : null;
    for (const [responseIndex, response] of trace.responses.entries()) {
      const modelFamily = response.recorded ? family(response.recorded) : 'unknown';
      counts.set(modelFamily, (counts.get(modelFamily) ?? 0) + 1);
      rows.push({ source: name, response: responseIndex + 1, requested, ...response,
        status: comparison(requested, response.recorded) });
    }
  }

  return {
    rows,
    breakdown: [...counts].sort((a, b) => b[1] - a[1]).map(([model, responses]) => ({
      model, responses, percent: Math.round(responses / rows.length * 1000) / 10,
    })),
    skippedLines: traces.reduce((total, trace) => total + trace.skippedLines, 0),
  };
}
