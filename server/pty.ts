// Embedded terminal for signing in. It runs the real, unmodified `claude` binary in a pseudo-terminal.
// The browser only relays keystrokes and screen output; credentials stay inside Claude Code's own store.
import * as pty from "node-pty";
import type { WebSocket } from "ws";
import { claudeBin, childEnv, invalidateAuthCache } from "./claude.js";
import { homedir } from "node:os";

const ALLOWED: Record<string, string[]> = {
  login: ["auth", "login"],
  status: ["auth", "status", "--text"],
  doctor: ["doctor"],
};

export function attachTerminal(ws: WebSocket, command: string, onExit: () => void) {
  const bin = claudeBin();
  const args = ALLOWED[command];
  if (!bin || !args) {
    ws.send(JSON.stringify({ type: "output", data: "\r\n\x1b[31mClaude Code CLI not found or command not allowed.\x1b[0m\r\n" }));
    ws.close();
    return;
  }
  const term = pty.spawn(bin, args, {
    name: "xterm-256color",
    cols: 100,
    rows: 28,
    cwd: homedir(),
    env: { ...childEnv(), TERM: "xterm-256color", COLORTERM: "truecolor" } as Record<string, string>,
  });
  ws.send(JSON.stringify({ type: "output", data: `\x1b[2m$ claude ${args.join(" ")}\x1b[0m\r\n` }));
  term.onData((data) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "output", data })); });
  term.onExit(({ exitCode }) => {
    invalidateAuthCache();
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: "exit", code: exitCode }));
      ws.close();
    }
    onExit();
  });
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === "input" && typeof msg.data === "string") term.write(msg.data);
      else if (msg.type === "resize") term.resize(Math.max(20, Math.min(300, msg.cols | 0)), Math.max(5, Math.min(120, msg.rows | 0)));
    } catch { /* ignore */ }
  });
  ws.on("close", () => { try { term.kill(); } catch { /* already gone */ } });
}
