import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Square, RotateCcw, Trash2, Download, Printer, Cpu, Clock, Activity as ActivityIcon, CircleAlert, FileText, Users2, BookOpenCheck, Wrench, Check } from "lucide-react";
import { api, type AgentState, type Activity, type Run } from "../lib/api";
import { useAsync, useLiveRun, useTick } from "../lib/live";
import { fmtDuration, fmtTokens, totalTokens, modelLabel } from "../lib/format";
import { Badge, Button, Card, Drawer, Empty, StatusDot, Tabs, cn } from "../components/ui";
import { RoleIcon } from "../components/RoleIcon";
import { STATUS } from "../components/RunCard";
import { QuestionsPanel } from "../components/QuestionsPanel";
import { AgentOutput } from "../components/AgentOutput";
import { Report } from "../components/Report";

export function RunPage() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const initial = useAsync(() => api.run(id), [id]);
  const { run, feed } = useLiveRun(id, initial.data ? { run: initial.data.run, activity: initial.data.activity } : null, initial.reload);
  const [tab, setTab] = useState<"guideline" | "panel" | "inputs">("panel");
  const [agentKey, setAgentKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const live = run?.status === "running";
  useTick(1000, live);

  useEffect(() => { if (run?.status === "done") setTab("guideline"); }, [run?.status]);
  useEffect(() => { if (run?.status === "awaiting_answers") initial.reload(); }, [run?.status]); // refresh intake  // eslint-disable-line

  if (initial.error) return <div className="p-10"><Empty icon={<CircleAlert className="size-5" />} title="Review not found" body={initial.error} action={<Button onClick={() => nav("/")}>Back</Button>} /></div>;
  if (!run) return <div className="p-10 text-ink-3">Loading…</div>;

  const started = run.createdAt;
  const end = run.status === "running" ? Date.now() : run.updatedAt;
  const act = async (name: string, fn: () => Promise<any>) => { setBusy(name); try { await fn(); } finally { setBusy(null); initial.reload(); } };
  const st = STATUS[run.status];

  return (
    <div className="mx-auto max-w-[1400px] px-8 py-7">
      <div className="no-print mb-5 flex items-center justify-between">
        <Link to="/reviews" className="inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink"><ArrowLeft className="size-4" />All reviews</Link>
        <div className="flex items-center gap-2">
          {run.status === "done" && <>
            <a href={`/api/runs/${run.id}/report.md`}><Button size="sm" icon={<Download className="size-3.5" />}>Markdown</Button></a>
            <Button size="sm" icon={<Printer className="size-3.5" />} onClick={() => { setTab("guideline"); setTimeout(() => window.print(), 300); }}>PDF</Button>
          </>}
          {(run.status === "running") && <Button size="sm" variant="danger" loading={busy === "cancel"} icon={<Square className="size-3.5" />} onClick={() => act("cancel", () => api.cancel(run.id))}>Stop</Button>}
          {["failed", "interrupted", "cancelled"].includes(run.status) && <Button size="sm" variant="primary" loading={busy === "resume"} icon={<RotateCcw className="size-3.5" />} onClick={() => act("resume", () => api.resume(run.id))}>Resume</Button>}
          {run.status !== "running" && <Button size="sm" variant="ghost" loading={busy === "delete"} icon={<Trash2 className="size-3.5" />} onClick={async () => { if (confirmDelete()) { await api.remove(run.id); nav("/reviews"); } }}>Delete</Button>}
        </div>
      </div>

      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={st.tone} dot>{st.label}</Badge>
          <Badge>{run.mode === "quick" ? "Quick read" : "Full panel"}</Badge>
          <span className="flex items-center gap-1.5 text-[12px] text-ink-3"><Clock className="size-3.5" />{fmtDuration(end - started)}</span>
          <span className="flex items-center gap-1.5 text-[12px] text-ink-3"><Cpu className="size-3.5" />{fmtTokens(totalTokens(run.usage))} tokens</span>
        </div>
        <h1 className="mt-3 text-[28px] font-semibold tracking-tight">{run.title}</h1>
      </header>

      <PhaseStepper run={run} />

      {run.error && run.status !== "done" && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-bad/30 bg-bad/5 p-4 text-[13px]">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" />
          <div className="flex-1"><div className="font-semibold text-bad">The run stopped</div><div className="mt-1 text-ink-2">{run.error}</div><div className="mt-2 text-ink-3">Resume picks up where it stopped. Finished agents are not re-run.</div></div>
        </div>
      )}
      {run.status === "interrupted" && <div className="mt-5 rounded-xl border border-warn/30 bg-warn/5 p-4 text-[13px] text-ink-2">The server restarted while this review was running. Press <b>Resume</b> to continue from the last finished agent.</div>}

      {run.status === "awaiting_answers" && initial.data?.intake && (
        <div className="mt-6"><QuestionsPanel run={run} intake={initial.data.intake} onDone={() => initial.reload()} /></div>
      )}

      <div className="no-print mt-7 mb-5">
        <Tabs value={tab} onChange={setTab} items={[
          ...(run.status === "done" ? [{ value: "guideline" as const, label: <><BookOpenCheck className="size-3.5" />Guideline</> }] : []),
          { value: "panel" as const, label: <><Users2 className="size-3.5" />Panel</>, count: Object.keys(run.agents).length },
          { value: "inputs" as const, label: <><FileText className="size-3.5" />Inputs</>, count: run.inputs.length },
        ]} />
      </div>

      {tab === "guideline" && run.status === "done" && <Report runId={run.id} />}
      {tab === "panel" && <PanelView run={run} feed={feed} onOpen={setAgentKey} />}
      {tab === "inputs" && <InputsView run={run} />}

      <AgentDrawer run={run} agentKey={agentKey} feed={feed} onClose={() => setAgentKey(null)} />
    </div>
  );
}

const confirmDelete = () => window.confirm("Delete this review and all its files?");

function PhaseStepper({ run }: { run: Run }) {
  return (
    <Card className="no-print overflow-x-auto p-2">
      <ol className="flex min-w-max items-center">
        {run.phases.map((p, i) => {
          const active = p.status === "active" && run.status === "running";
          const waiting = p.key === "questions" && run.status === "awaiting_answers";
          return (
            <li key={p.key} className="flex items-center">
              <div className={cn("flex items-center gap-2.5 rounded-xl px-3.5 py-2.5", (active || waiting) && "bg-panel-2")}>
                <span className={cn("grid size-6 place-items-center rounded-full border text-[11px] font-semibold",
                  p.status === "done" ? "border-ok/40 bg-ok/10 text-ok" : active ? "border-accent bg-accent text-white" : waiting ? "border-warn bg-warn/15 text-warn" : p.status === "skipped" ? "border-line text-ink-3 line-through" : "border-line text-ink-3")}>
                  {p.status === "done" ? <Check className="size-3.5" /> : i + 1}
                </span>
                <div className="leading-tight">
                  <div className={cn("text-[13px] font-medium", p.status === "pending" || p.status === "skipped" ? "text-ink-3" : "text-ink")}>{p.label}</div>
                  <div className="text-[11px] text-ink-3">
                    {waiting ? "Waiting for you" : active ? <span className="text-accent">In progress</span> : p.status === "done" && p.startedAt && p.endedAt ? fmtDuration(p.endedAt - p.startedAt) : p.status === "skipped" ? "Skipped" : "—"}
                  </div>
                </div>
              </div>
              {i < run.phases.length - 1 && <div className={cn("mx-1 h-px w-6", p.status === "done" ? "bg-ok/40" : "bg-line")} />}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

const GROUPS: { key: string; label: string }[] = [
  { key: "intake", label: "Intake" },
  { key: "specialists", label: "Specialists" },
  { key: "consolidation", label: "Work breakdown" },
  { key: "estimation", label: "Delphi estimators" },
  { key: "reconcile", label: "Reconciliation" },
  { key: "slicing", label: "Product owner" },
  { key: "redteam", label: "Red team" },
  { key: "synthesis", label: "Chair & editors" },
];

function PanelView({ run, feed, onOpen }: { run: Run; feed: Activity[]; onOpen: (k: string) => void }) {
  const agents = Object.values(run.agents);
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
      <div className="space-y-6">
        {agents.length === 0 && <Card className="p-6 text-[13px] text-ink-3">Starting the first agent…</Card>}
        {GROUPS.map((g) => {
          const list = agents.filter((a) => a.phase === g.key);
          if (!list.length) return null;
          return (
            <section key={g.key}>
              <h3 className="mb-2.5 text-[12px] font-semibold uppercase tracking-wider text-ink-3">{g.label}</h3>
              <div className="grid gap-3 md:grid-cols-2">{list.map((a) => <AgentCard key={a.key} a={a} onClick={() => onOpen(a.key)} />)}</div>
            </section>
          );
        })}
      </div>
      <ActivityFeed run={run} feed={feed} />
    </div>
  );
}

function AgentCard({ a, onClick }: { a: AgentState; onClick: () => void }) {
  const elapsed = a.startedAt ? (a.endedAt ?? Date.now()) - a.startedAt : 0;
  return (
    <button onClick={onClick} className={cn("group relative w-full overflow-hidden rounded-2xl border bg-panel p-4 text-left transition hover:border-line-strong",
      a.status === "running" ? "border-accent/40" : a.status === "failed" ? "border-bad/40" : "border-line")}>
      {a.status === "running" && <div className="shimmer absolute inset-x-0 top-0 h-px" />}
      <div className="flex items-start gap-3">
        <RoleIcon icon={a.icon} phase={a.phase} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13.5px] font-semibold">{a.title}</span>
            <StatusDot status={a.status} />
          </div>
          <div className="truncate text-[12px] text-ink-3">{a.task}</div>
        </div>
        <Badge className="font-mono !text-[10.5px]">{modelLabel(a.model)}</Badge>
      </div>
      <div className={cn("mt-3 truncate rounded-lg bg-panel-2/70 px-2.5 py-1.5 font-mono text-[11.5px]", a.status === "failed" ? "text-bad" : "text-ink-2")}>
        {a.status === "failed" ? (a.error ?? "Failed") : a.status === "pending" ? "Queued" : a.activity ?? "…"}
      </div>
      <div className="mt-2.5 flex items-center gap-3 text-[11px] text-ink-3">
        <span className="flex items-center gap-1"><Clock className="size-3" />{elapsed ? fmtDuration(elapsed) : "—"}</span>
        <span className="flex items-center gap-1"><Wrench className="size-3" />{a.toolCalls} tool calls</span>
        <span className="flex items-center gap-1"><Cpu className="size-3" />{fmtTokens(totalTokens(a.usage))}</span>
        <span className="ml-auto">effort {a.effort}</span>
      </div>
    </button>
  );
}

function ActivityFeed({ run, feed }: { run: Run; feed: Activity[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [stick, setStick] = useState(true);
  useEffect(() => { if (stick && box.current) box.current.scrollTop = box.current.scrollHeight; }, [feed.length, stick]);
  const items = feed.filter((f) => f.type !== "text" || f.text.length > 3);
  return (
    <Card className="flex h-[640px] flex-col xl:sticky xl:top-6">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold"><ActivityIcon className="size-4 text-accent" />Live activity</div>
        {run.status === "running" && <span className="flex items-center gap-1.5 text-[11px] text-ink-3"><StatusDot status="running" />streaming from Claude Code</span>}
      </div>
      <div ref={box} onScroll={(e) => { const el = e.currentTarget; setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}
        className="flex-1 space-y-1 overflow-y-auto p-3 font-mono text-[11.5px] leading-5">
        {items.length === 0 && <div className="p-4 text-center font-sans text-[12.5px] text-ink-3">Activity from each agent appears here as it works.</div>}
        {items.map((f, i) => {
          const a = run.agents[f.key];
          return (
            <div key={i} className={cn("flex gap-2 rounded-md px-2 py-1", f.type === "error" && "bg-bad/5 text-bad", f.type === "done" && "text-ok", f.type === "warn" && "text-warn")}>
              <span className="shrink-0 text-ink-3">{new Date(f.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
              <span className="shrink-0 font-semibold text-accent">{a?.title.split(" ")[0] ?? f.key}</span>
              <span className={cn("min-w-0 break-words", f.type === "text" ? "text-ink-2 line-clamp-3" : f.type === "tool" ? "text-ink-2" : "")}>
                {f.type === "tool" ? "→ " : ""}{f.text}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AgentDrawer({ run, agentKey, feed, onClose }: { run: Run; agentKey: string | null; feed: Activity[]; onClose: () => void }) {
  const a = agentKey ? run.agents[agentKey] : null;
  const outName = useMemo(() => {
    if (!a) return null;
    if (a.phase === "intake") return "intake";
    if (a.phase === "specialists") return `specialist-${a.key}`;
    if (a.key === "delivery-lead:wbs") return "consolidation";
    if (a.phase === "estimation") return `estimate-${a.key}`;
    if (a.key === "delivery-lead:reconcile") return "reconcile";
    if (a.key === "product-owner") return "slicing";
    if (a.phase === "redteam") return "redteam";
    if (a.key.startsWith("guideline-editor:")) return "sections-" + a.key.split(":")[1];
    if (a.phase === "synthesis") return "synthesis";
    return null;
  }, [a]);
  const [out, setOut] = useState<any>(null);
  useEffect(() => {
    setOut(null);
    if (a?.status === "done" && outName) api.out(run.id, outName).then(setOut).catch(() => setOut(null));
  }, [a?.status, outName, run.id]);
  const mine = agentKey ? feed.filter((f) => f.key === agentKey) : [];

  return (
    <Drawer open={!!a} onClose={onClose}
      title={a && <div className="flex items-center gap-3"><RoleIcon icon={a.icon} phase={a.phase} /><div><div className="text-[15px] font-semibold">{a.title}</div><div className="text-[12px] text-ink-3">{a.task}</div></div></div>}>
      {a && (
        <div className="p-6">
          <div className="grid grid-cols-4 gap-3 text-[12px]">
            {[["Model", modelLabel(a.model)], ["Effort", a.effort], ["Time", a.startedAt ? fmtDuration((a.endedAt ?? Date.now()) - a.startedAt) : "—"], ["Tokens", fmtTokens(totalTokens(a.usage))]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line bg-panel-2/50 p-3"><div className="text-ink-3">{k}</div><div className="mt-0.5 font-semibold text-ink">{v}</div></div>
            ))}
          </div>
          {a.error && <div className="mt-4 rounded-xl border border-bad/30 bg-bad/5 p-3 text-[12.5px] text-bad">{a.error}</div>}
          {out ? <div className="mt-6"><AgentOutput kind={outName!} data={out} /></div> : (
            <div className="mt-6">
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-ink-3">Activity</div>
              <div className="space-y-1 rounded-xl border border-line bg-panel-2/40 p-3 font-mono text-[11.5px] leading-5 text-ink-2">
                {mine.length ? mine.map((f, i) => <div key={i}>{f.type === "tool" ? "→ " : ""}{f.text}</div>) : <div className="text-ink-3">{a.status === "pending" ? "Waiting for a free slot…" : "No activity yet."}</div>}
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

function InputsView({ run }: { run: Run }) {
  return (
    <Card>
      <ul className="divide-y divide-line">
        {run.inputs.map((f) => (
          <li key={f.file} className="flex items-center gap-3 px-5 py-3.5">
            <FileText className="size-4 text-ink-3" />
            <span className="flex-1 truncate text-[13.5px]">{f.name}</span>
            <Badge>{f.kind}</Badge>
            <span className="w-20 text-right text-[12px] tabular-nums text-ink-3">{(f.size / 1024).toFixed(0)} KB</span>
            <a className="text-[12.5px] text-accent" href={`/api/runs/${run.id}/inputs/${encodeURIComponent(f.file)}`} target="_blank" rel="noreferrer">Open</a>
          </li>
        ))}
      </ul>
    </Card>
  );
}
