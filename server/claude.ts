// Thin, careful wrapper around the user's own installed `claude` CLI.
// - Never reads, stores or forwards credentials. Login state comes only from `claude auth status`.
// - Strips API-key variables so headless runs always use the subscription login.
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const CANDIDATES = [
  path.join(homedir(), ".local/bin/claude"),
  path.join(homedir(), ".claude/local/claude"),
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
];

let cachedBin: string | null = null;
export function claudeBin(): string | null {
  if (cachedBin && existsSync(cachedBin)) return cachedBin;
  const fromEnv = process.env.COUNCIL_CLAUDE_BIN;
  if (fromEnv && existsSync(fromEnv)) return (cachedBin = fromEnv);
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    const p = path.join(dir, "claude");
    if (dir && existsSync(p)) return (cachedBin = p);
  }
  for (const p of CANDIDATES) if (existsSync(p)) return (cachedBin = p);
  return null;
}

/** Environment for child processes: subscription auth only, no nested-session markers. */
export function childEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const k of [
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_BASE_URL",
    "CLAUDECODE",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_SSE_PORT",
  ]) delete env[k];
  // GUI-launched processes often have a thin PATH; make sure common bin dirs are present.
  const extra = [path.join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  env.PATH = [...new Set([...(env.PATH || "").split(path.delimiter), ...extra])].filter(Boolean).join(path.delimiter);
  env.CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS = "1";
  return env;
}

export interface AuthStatus {
  installed: boolean;
  version?: string;
  loggedIn: boolean;
  authMethod?: string;
  subscriptionType?: string;
  planTier?: string;
  email?: string;
  orgName?: string;
  loginExpiresAt?: string;
  usingApiKey?: boolean;
  error?: string;
}

function run(bin: string, args: string[], timeoutMs = 20000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    execFile(bin, args, { env: childEnv(), timeout: timeoutMs, maxBuffer: 1 << 20 }, (error, stdout, stderr) => {
      resolve({ code: error ? ((error as any).code ?? 1) : 0, out: String(stdout), err: String(stderr) });
    });
  });
}

let statusCache: { at: number; value: AuthStatus } | null = null;
let inflight: Promise<AuthStatus> | null = null;
/** Fast path: answer from cache instantly and refresh in the background when stale. */
export async function authStatus(force = false): Promise<AuthStatus> {
  if (!force && statusCache) {
    if (Date.now() - statusCache.at > 15000 && !inflight) inflight = readAuthStatus().finally(() => (inflight = null));
    return statusCache.value;
  }
  if (inflight) return inflight;
  inflight = readAuthStatus().finally(() => (inflight = null));
  return inflight;
}
async function readAuthStatus(): Promise<AuthStatus> {
  const bin = claudeBin();
  if (!bin) return { installed: false, loggedIn: false, error: "Claude Code CLI not found. Install it from https://claude.com/claude-code" };
  const [ver, st] = await Promise.all([run(bin, ["--version"]), run(bin, ["auth", "status", "--json"])]);
  const version = ver.out.trim().split(" ")[0] || undefined;
  let value: AuthStatus = { installed: true, version, loggedIn: false };
  try {
    const j = JSON.parse(st.out);
    // Copy only display fields. Nothing secret is present in this output, and we keep it that way.
    value = {
      installed: true,
      version,
      loggedIn: !!j.loggedIn,
      authMethod: j.authMethod,
      subscriptionType: j.subscriptionType,
      planTier: j.planTier,
      email: j.email,
      orgName: j.orgName,
      loginExpiresAt: j.loginExpiresAt,
      usingApiKey: j.authMethod && j.authMethod !== "claude.ai",
    };
  } catch {
    value.error = (st.err || st.out || "Could not read auth status").slice(0, 400);
  }
  statusCache = { at: Date.now(), value };
  return value;
}
export function invalidateAuthCache() { statusCache = null; }

// ---------------------------------------------------------------- headless agent runs

/** Every claude process we started and that is still alive, so nothing is orphaned. */
const live = new Set<ChildProcess>();
function stopChild(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode) return;
  child.kill("SIGTERM");
  const t = setTimeout(() => { if (child.exitCode === null) child.kill("SIGKILL"); }, 5000);
  t.unref();
}
export function stopAllChildren() { for (const c of live) stopChild(c); }
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.once(sig, () => {
    for (const c of live) { try { c.kill("SIGTERM"); } catch { /* gone */ } }
    setTimeout(() => process.exit(0), 300).unref();
  });
}

export type AgentEvent =
  | { kind: "init"; model: string; sessionId?: string }
  | { kind: "thinking" }
  | { kind: "text"; text: string }
  | { kind: "tool"; name: string; detail: string }
  | { kind: "tool_result"; ok: boolean }
  | { kind: "retry"; attempt: number; error?: string }
  | { kind: "rate_limit"; info: any }
  | { kind: "stderr"; text: string }
  | { kind: "progress"; chars: number };

export interface AgentResult {
  ok: boolean;
  structured?: any;
  text?: string;
  error?: string;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number };
  durationMs: number;
  turns?: number;
  model?: string;
  denials?: any[];
}

export interface AgentRunOptions {
  cwd: string;
  prompt: string;
  appendSystemPromptFile?: string;
  model: string;
  effort?: string;
  jsonSchema?: object;
  tools?: string[];
  onEvent?: (e: AgentEvent) => void;
  onRaw?: (line: string) => void;
  signal?: AbortSignal;
}

function toolDetail(name: string, input: any): string {
  if (!input || typeof input !== "object") return "";
  if (name === "Read") return String(input.file_path || "").split("/").slice(-2).join("/");
  if (name === "WebSearch") return String(input.query || "");
  if (name === "WebFetch") return String(input.url || "");
  if (name === "Grep") return String(input.pattern || "");
  if (name === "Glob") return String(input.pattern || "");
  if (name === "StructuredOutput") return "submitting structured output";
  return "";
}

export function runAgent(opts: AgentRunOptions): { promise: Promise<AgentResult>; child: ChildProcess | null } {
  const bin = claudeBin();
  if (!bin) {
    return { child: null, promise: Promise.resolve({ ok: false, error: "claude CLI not found", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, durationMs: 0 }) };
  }
  const tools = opts.tools ?? ["Read", "Glob", "Grep", "WebSearch", "WebFetch"];
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--model", opts.model,
    "--safe-mode",                 // ignore the user's own hooks/CLAUDE.md/plugins so roles stay clean
    "--strict-mcp-config",         // no MCP servers
    "--no-session-persistence",
    "--tools", tools.join(","),
    "--allowedTools", tools.join(","),
    "--disallowedTools", "Bash,Write,Edit,NotebookEdit",
    "--permission-mode", "dontAsk",
    "--permission-prompts", "none",
  ];
  if (opts.effort) args.push("--effort", opts.effort);
  if (opts.appendSystemPromptFile) args.push("--append-system-prompt-file", opts.appendSystemPromptFile);
  if (opts.jsonSchema) args.push("--json-schema", JSON.stringify(opts.jsonSchema));

  const started = Date.now();
  const child = spawn(bin, args, { cwd: opts.cwd, env: childEnv(), stdio: ["pipe", "pipe", "pipe"] });
  live.add(child);
  child.stdin!.end(opts.prompt);

  const promise = new Promise<AgentResult>((resolve) => {
    let result: any = null;
    let lastText = "";
    let model: string | undefined;
    let stderr = "";
    const onAbort = () => stopChild(child);
    opts.signal?.addEventListener("abort", onAbort, { once: true });

    let streamed = 0;
    let lastReported = 0;
    createInterface({ input: child.stdout! }).on("line", (line) => {
      if (!line.trim()) return;
      let e: any;
      try { e = JSON.parse(line); } catch { return; }
      const emit = opts.onEvent ?? (() => {});
      if (e.type === "stream_event") {
        // Token deltas: count them for a progress readout, but keep them out of the log file.
        const d = e.event?.delta;
        if (d?.type === "text_delta") streamed += d.text?.length ?? 0;
        else if (d?.type === "input_json_delta") streamed += d.partial_json?.length ?? 0;
        if (streamed - lastReported > 1500) { lastReported = streamed; emit({ kind: "progress", chars: streamed }); }
        return;
      }
      opts.onRaw?.(line);
      if (e.type === "system" && e.subtype === "init") { model = e.model; emit({ kind: "init", model: e.model, sessionId: e.session_id }); }
      else if (e.type === "system" && e.subtype === "api_retry") emit({ kind: "retry", attempt: e.attempt, error: e.error_status ? String(e.error_status) : undefined });
      else if (e.type === "rate_limit_event") emit({ kind: "rate_limit", info: e.rate_limit_info ?? e });
      else if (e.type === "assistant") {
        for (const c of e.message?.content ?? []) {
          if (c.type === "thinking") emit({ kind: "thinking" });
          else if (c.type === "text" && c.text?.trim()) { lastText = c.text; emit({ kind: "text", text: c.text.slice(0, 600) }); }
          else if (c.type === "tool_use") emit({ kind: "tool", name: c.name, detail: toolDetail(c.name, c.input) });
        }
      } else if (e.type === "user") {
        for (const c of e.message?.content ?? []) if (c.type === "tool_result") emit({ kind: "tool_result", ok: !c.is_error });
      } else if (e.type === "result") result = e;
    });
    child.stderr!.on("data", (d) => { stderr += String(d); if (stderr.length > 8000) stderr = stderr.slice(-8000); });
    child.on("close", (code) => {
      live.delete(child);
      opts.signal?.removeEventListener("abort", onAbort);
      const u = result?.usage ?? {};
      const usage = {
        input: u.input_tokens ?? 0,
        output: u.output_tokens ?? 0,
        cacheRead: u.cache_read_input_tokens ?? 0,
        cacheWrite: u.cache_creation_input_tokens ?? 0,
      };
      const durationMs = Date.now() - started;
      if (opts.signal?.aborted) return resolve({ ok: false, error: "cancelled", usage, durationMs, model });
      if (!result) return resolve({ ok: false, error: (stderr.trim() || `claude exited with code ${code}`).slice(0, 1500), usage, durationMs, model });
      const ok = !result.is_error && result.subtype === "success" && (!opts.jsonSchema || result.structured_output != null);
      resolve({
        ok,
        structured: result.structured_output,
        text: typeof result.result === "string" ? result.result : lastText,
        error: ok ? undefined : String(result.result || result.subtype || "agent failed").slice(0, 1500),
        usage,
        durationMs: result.duration_ms ?? durationMs,
        turns: result.num_turns,
        model,
        denials: result.permission_denials,
      });
    });
    child.on("error", (err) => resolve({ ok: false, error: err.message, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, durationMs: Date.now() - started }));
  });
  return { promise, child };
}
