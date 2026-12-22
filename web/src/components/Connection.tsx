import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, TerminalSquare, RefreshCw, Stethoscope, ShieldCheck, LogIn } from "lucide-react";
import { api, type AuthStatus } from "../lib/api";
import { planLabel } from "../lib/format";
import { Button, Modal, Badge, cn } from "./ui";
import { Terminal } from "./Terminal";

interface Ctx { status: AuthStatus | null; refresh: (force?: boolean) => Promise<void>; openPanel: () => void }
const ConnectionContext = createContext<Ctx>({ status: null, refresh: async () => {}, openPanel: () => {} });
export const useConnection = () => useContext(ConnectionContext);

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [open, setOpen] = useState(false);
  const refresh = useCallback(async (force = false) => {
    try { setStatus(await api.auth(force)); } catch (e: any) { setStatus({ installed: false, loggedIn: false, error: String(e.message ?? e) }); }
  }, []);
  useEffect(() => {
    refresh(true);
    const t = setInterval(() => refresh(), 60_000);
    return () => clearInterval(t);
  }, [refresh]);
  useEffect(() => { if (status && !status.loggedIn) setOpen(true); }, [status?.loggedIn]); // eslint-disable-line
  return (
    <ConnectionContext.Provider value={{ status, refresh, openPanel: () => setOpen(true) }}>
      {children}
      <ConnectionPanel open={open} onClose={() => setOpen(false)} status={status} refresh={refresh} />
    </ConnectionContext.Provider>
  );
}

export function ConnectionPill({ compact }: { compact?: boolean }) {
  const { status, openPanel } = useConnection();
  const ok = status?.loggedIn && !status.usingApiKey;
  return (
    <button onClick={openPanel}
      className={cn("group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
        ok ? "border-line bg-panel hover:border-line-strong" : "border-warn/30 bg-warn/5 hover:bg-warn/10")}>
      <span className="relative flex size-2.5">
        {ok && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-40" />}
        <span className={cn("relative inline-flex size-2.5 rounded-full", status == null ? "bg-ink-3" : ok ? "bg-ok" : "bg-warn")} />
      </span>
      {!compact && (
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-medium text-ink">{status == null ? "Checking Claude Code…" : ok ? "Claude Code connected" : status.installed ? "Sign in required" : "Claude Code not found"}</span>
          <span className="block truncate text-[11.5px] text-ink-3">{ok ? `${planLabel(status!.planTier, status!.subscriptionType)} · v${status!.version}` : "Open to connect"}</span>
        </span>
      )}
    </button>
  );
}

function ConnectionPanel({ open, onClose, status, refresh }: { open: boolean; onClose: () => void; status: AuthStatus | null; refresh: (f?: boolean) => Promise<void> }) {
  const [term, setTerm] = useState<null | "login" | "doctor">(null);
  const [busy, setBusy] = useState(false);
  const ok = !!status?.loggedIn && !status.usingApiKey;
  const recheck = async () => { setBusy(true); await refresh(true); setBusy(false); };

  return (
    <Modal open={open} onClose={onClose} wide={!!term} title="Claude Code connection"
      subtitle="Architect Council runs on your own Claude Code CLI and your subscription. No API keys are used.">
      <div className="space-y-5">
        <div className={cn("flex items-start gap-4 rounded-xl border p-4", ok ? "border-ok/25 bg-ok/5" : "border-warn/30 bg-warn/5")}>
          {ok ? <CheckCircle2 className="mt-0.5 size-5 text-ok" /> : <AlertTriangle className="mt-0.5 size-5 text-warn" />}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">
              {status == null ? "Checking…" : !status.installed ? "Claude Code CLI not found" : ok ? "Signed in and ready" : status.usingApiKey ? "Signed in with an API key" : "Not signed in"}
            </div>
            {status?.installed && (
              <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12.5px]">
                <Row k="CLI version" v={status.version ?? "—"} />
                <Row k="Plan" v={status.loggedIn ? planLabel(status.planTier, status.subscriptionType) : "—"} />
                <Row k="Account" v={status.email ?? "—"} />
                <Row k="Login method" v={status.authMethod ?? "—"} />
                {status.loginExpiresAt && <Row k="Session renews by" v={new Date(status.loginExpiresAt).toLocaleDateString()} />}
              </div>
            )}
            {status?.usingApiKey && <p className="mt-2 text-[12.5px] text-warn">This login bills an API account. Sign in with your Claude subscription instead.</p>}
            {status?.error && !ok && <p className="mt-2 text-[12.5px] text-ink-3">{status.error}</p>}
          </div>
        </div>

        {term ? (
          <div className="space-y-3">
            <Terminal command={term} onExit={() => { setTimeout(recheck, 400); }} />
            <p className="text-[12.5px] text-ink-3">
              {term === "login"
                ? "A browser tab opens for sign-in. If claude.ai shows a code instead, paste it into the terminal above and press Enter. Your login stays inside Claude Code; this app never sees it."
                : "Claude Code's built-in health check."}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setTerm(null)}>Close terminal</Button>
              <Button onClick={recheck} loading={busy} icon={<RefreshCw className="size-4" />}>Re-check status</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {!ok && status?.installed && <Button variant="primary" onClick={() => setTerm("login")} icon={<LogIn className="size-4" />}>Sign in with Claude</Button>}
            <Button onClick={recheck} loading={busy} icon={<RefreshCw className="size-4" />}>Re-check</Button>
            {status?.installed && <Button variant="ghost" onClick={() => setTerm("doctor")} icon={<Stethoscope className="size-4" />}>Run doctor</Button>}
            {ok && <Button variant="ghost" onClick={() => setTerm("login")} icon={<TerminalSquare className="size-4" />}>Switch account</Button>}
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2/50 p-3 text-[12px] leading-5 text-ink-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink-2" />
          <span>Local only: the server listens on 127.0.0.1 and rejects other websites. Each agent runs as <span className="font-mono">claude -p</span> with read-only tools (no shell, no file writes). API-key variables are removed from every run, so usage always comes from your subscription. <Badge className="ml-1">personal use</Badge></span>
        </div>
      </div>
    </Modal>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex min-w-0 gap-2"><span className="shrink-0 text-ink-3">{k}</span><span className="truncate font-medium text-ink">{v}</span></div>
);
