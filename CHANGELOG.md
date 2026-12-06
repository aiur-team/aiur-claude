# Changelog

## Unreleased

- Run `claude` with `--setting-sources project,local --strict-mcp-config`, so
  user-scope hooks, plugins and MCP servers stay out of orchestrated turns.
  `AIUR_CLAUDE_SETTING_SOURCES` overrides the sources.
- A turn completes at claude's `result` event. A claude still running
  `AIUR_CLAUDE_RESULT_GRACE_MS` (default 10 s) later is killed instead of
  holding the turn open until the orchestrator's stall timeout.
- A `claude` that exits before it reads its prompt fails that turn instead of
  crashing the server with an unhandled `write EPIPE`. A failed start always
  logs the exit code, signal and the last 4 KiB of claude's stderr, and every
  start logs its `CLAUDE_CONFIG_DIR` (the path only).

## 1.3.1

- The Claude MCP bridge socket can live in `AIUR_MCP_SOCKET_DIR`, keeping the
  AF_UNIX path under 108 bytes. The directory is created with mode 0700. When
  the variable is unset, the socket stays in `os.tmpdir()`.

## 1.3.0

First npm release since 1.0.0. Versions 1.1.0 (git tag only) and 1.2.0 were
never published to npm, so their changes ship here.

- Opt-in native `AskUserQuestion` forwarding via `item/tool/requestUserInput`,
  with stable question IDs, deferred-session resume, release and interruption.
- Preserve aggregate token usage and exact decimal costs across native resumes.
- `turn/steer` queues non-empty text for the next turn on the thread instead of
  injecting it into the running turn (1.2.0).
- Forward CLI provider-error provenance on `turn/failed` (1.2.0).
- Read quota utilization from `/api/oauth/usage` (1.1.0).
- Forward sanitized `rate_limit/update` events; add `cost_usd_raw` with the
  exact decimal cost (1.1.0).
- Serve engine `dynamicTools` to Claude through an in-process MCP bridge (1.1.0).
- Rename the package and binary to `aiur-claude` (1.1.0).
