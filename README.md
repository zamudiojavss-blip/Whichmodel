# whichmodel

Inspect the model IDs and token counts Claude Code recorded in a session, including subagent transcripts. Flag an explicit subagent model request when the linked transcript records a different model.

The bundled demo is synthetic:

```text
agent-review #1  sonnet → claude-haiku-4-5-20251001  (42 input, 16 output)  MISMATCH
```

## Run

Requires Node.js 22.18 or newer.

```sh
npx claude-whichmodel --demo
npx claude-whichmodel
```

The demo uses sample data. Run the command without `--demo` to inspect your latest local session. [View the package on npm](https://www.npmjs.com/package/claude-whichmodel)

From a checkout of this repository:

```sh
node cli.ts --demo
node cli.ts
node cli.ts /path/to/session.jsonl
node cli.ts /path/to/session.jsonl --json
```

With no path, it reads the most recently modified transcript under `~/.claude/projects`. Set `CLAUDE_CONFIG_DIR` to use a different Claude configuration directory. The report reads transcript files locally and does not include prompts or tool output.

## What it reports

Each row represents a recorded assistant message. Streaming fragments with the same message ID count once per transcript. The model breakdown is the share of assistant messages, not token share. Input and output counts come from the transcript's `message.usage` fields.

A mismatch compares an explicit `model` on an Agent or Task tool call with `message.model` in the linked subagent transcript. Requests such as `sonnet` match versioned Sonnet model IDs. A question mark means the transcript did not provide a model or an unambiguous link. The recorded model is what Claude Code wrote to the transcript, not an independent provider measurement.

Some Claude Code versions may omit final usage totals. Cached input counters are available separately in the source transcript and are not added to the displayed input count.

## References

- [Reported subagent model override](https://github.com/anthropics/claude-code/issues/57718)
- [Reported missing final usage](https://github.com/anthropics/claude-code/issues/100830)
- [Subagent transcript linkage reference](https://github.com/frederick-douglas-pearce/claude-code-sessions/blob/main/reference/subagent-traces.md)

## Develop

```sh
node --test
node build.mjs
node dist/cli.js --demo
```
