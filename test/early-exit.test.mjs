import test from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { ClaudeAppServer } from "../dist/server.js";
import { fakeConn, waitFor } from "./helpers.mjs";

// A claude that exits before it reads its prompt makes the stdin write fail
// with EPIPE asynchronously. Unhandled, that 'error' event killed the whole
// server (and every turn on the port). The turn must fail instead, with the
// exit and claude's stderr logged even without --debug.

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const FAKE_CLAUDE = path.join(FIXTURES, "fake-claude.mjs");
const noUtilization = async () => undefined;
// Larger than a pipe buffer, so the write is still pending when claude exits.
const BIG_PROMPT = "x".repeat(1 << 20);

async function turn(server, conn, id, content) {
  const started = await server.handleMessage(
    { jsonrpc: "2.0", id, method: "thread/start", params: { cwd: "/tmp" } },
    conn,
  );
  const res = await server.handleMessage(
    { jsonrpc: "2.0", id: id + 1, method: "turn/start", params: { threadId: started.result.thread.id, content } },
    conn,
  );
  const turnId = res.result.turn.id;
  return () => conn.sent.find((m) => (m.method === "turn/failed" || m.method === "turn/completed") && m.params.turn_id === turnId);
}

test("claude exiting before it reads stdin fails the turn, logs stderr, and the server survives", async () => {
  const logged = [];
  const realWrite = process.stderr.write.bind(process.stderr);
  process.stderr.write = (chunk, ...rest) => { logged.push(String(chunk)); return realWrite(chunk, ...rest); };
  Object.assign(process.env, {
    FAKE_CLAUDE_FIXTURE: path.join(FIXTURES, "legacy-turn.ndjson"),
    FAKE_CLAUDE_EXIT_EARLY: "1",
    CLAUDE_CONFIG_DIR: "/tmp/aiur-claude-test-login",
  });
  try {
    const server = new ClaudeAppServer(FAKE_CLAUDE, false, noUtilization);
    const conn = fakeConn();
    await server.handleMessage(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "aiur-orchestrator", version: "0.0.0" } } },
      conn,
    );

    const failed = await waitFor(await turn(server, conn, 2, BIG_PROMPT), { timeoutMs: 5000 });
    assert.equal(failed.method, "turn/failed");
    assert.match(failed.params.error, /claude exited with code 1/);
    assert.match(failed.params.error, /fake-claude: fatal startup error/);

    const log = logged.join("");
    assert.match(log, /claude start: turn=\S+ config_dir=\/tmp\/aiur-claude-test-login/);
    assert.match(log, /claude failed: turn=\S+ code=1 signal=null/);
    assert.match(log, /--- claude stderr[^\n]*\nfake-claude: fatal startup error\n--- end claude stderr ---/);

    // Same server, next turn: still serving.
    delete process.env.FAKE_CLAUDE_EXIT_EARLY;
    const completed = await waitFor(await turn(server, conn, 4, "hello"), { timeoutMs: 5000 });
    assert.equal(completed.method, "turn/completed");
  } finally {
    process.stderr.write = realWrite;
    for (const key of ["FAKE_CLAUDE_FIXTURE", "FAKE_CLAUDE_EXIT_EARLY", "CLAUDE_CONFIG_DIR"]) delete process.env[key];
  }
});
