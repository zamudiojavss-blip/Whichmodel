# whichmodel

Audit the models recorded in your local Claude Code sessions. See parent and
subagent responses together and spot when a subagent's recorded model differs
from its explicit launch request.

```text
agent-review #1  sonnet → claude-haiku-4-5-20251001  (42 input, 16 output)  MISMATCH
```

The example comes from the bundled synthetic demo.

## Try it

Requires Node.js 22.18 or newer. From a checkout:

```sh
node cli.ts --demo
node cli.ts
node cli.ts /path/to/session.jsonl --json
```

Use `npx whichmodel --demo` for a synthetic example. It shows the report format, not a real session.

With no path, the CLI opens the most recently modified session under
`~/.claude/projects`. It honors `CLAUDE_CONFIG_DIR` and reads sibling
`<session>/subagents/agent-*.jsonl` files. It runs locally without sending
transcript contents over the network or printing prompts and tool output.

## How to read the report

Each row represents one recorded assistant response. Streaming fragments with
the same message ID count once within a transcript. The breakdown measures
response count. Token columns show the input and output counters recorded in
the transcript. Cached input uses separate counters, and some Claude Code
versions may omit final usage totals.

Mismatch checks compare an explicit Agent or Task launch model with
`message.model` in the linked child transcript. A family request such as
`sonnet` matches a versioned Sonnet ID. A question mark means that model field
is unavailable. The launch request is the comparison baseline for later
responses in the same agent trace. The recorded ID is Claude Code's account
of the response, with no independent provider verification.

- [Reported subagent model override](https://github.com/anthropics/claude-code/issues/57718)
- [Reported missing final usage](https://github.com/anthropics/claude-code/issues/100830)
- [Transcript linkage reference](https://github.com/frederick-douglas-pearce/claude-code-sessions/blob/main/reference/subagent-traces.md)

## Develop

```sh
node --test
node build.mjs
node dist/cli.js --demo
```
