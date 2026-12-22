import { Link } from "react-router-dom";
import { ArrowUpRight, Clock, ShieldAlert, Zap, Layers } from "lucide-react";
import type { Run } from "../lib/api";
import { fmtAgo, fmtHours } from "../lib/format";
import { Badge, cn, type Tone } from "./ui";

export const STATUS: Record<Run["status"], { label: string; tone: Tone }> = {
  running: { label: "Running", tone: "accent" },
  awaiting_answers: { label: "Needs your answers", tone: "warn" },
  done: { label: "Complete", tone: "ok" },
  failed: { label: "Failed", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  interrupted: { label: "Interrupted", tone: "warn" },
};

export function RunCard({ run }: { run: Run }) {
  const st = STATUS[run.status];
  const done = run.phases.filter((p) => p.status === "done" || p.status === "skipped").length;
  const pct = Math.round((done / run.phases.length) * 100);
  return (
    <Link to={`/runs/${run.id}`} className="group block rounded-2xl border border-line bg-panel p-5 transition-all hover:border-line-strong hover:-translate-y-0.5 hover:shadow-[0_12px_40px_-20px_rgba(0,0,0,.5)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone={st.tone} dot>{st.label}</Badge>
            <Badge>{run.mode === "quick" ? <><Zap className="size-3" />Quick</> : <><Layers className="size-3" />Full panel</>}</Badge>
          </div>
          <h3 className="mt-3 truncate text-[15px] font-semibold tracking-tight">{run.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-3"><Clock className="size-3" />{fmtAgo(run.createdAt)} · {run.inputs.length} input{run.inputs.length === 1 ? "" : "s"}</p>
        </div>
        <ArrowUpRight className="size-4 text-ink-3 transition group-hover:text-ink group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
      {run.status === "done" && run.summary ? (
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Mini label="P50" value={fmtHours(run.summary.p50)} />
          <Mini label="P80" value={fmtHours(run.summary.p80)} accent />
          <Mini label="Blockers" value={String(run.summary.blockers)} icon={<ShieldAlert className="size-3 text-warn" />} />
        </div>
      ) : (
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex justify-between text-[11.5px] text-ink-3"><span>{run.phases.find((p) => p.key === run.phase)?.label}</span><span>{pct}%</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-2">
            <div className={cn("h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500", run.status === "running" && "shimmer")} style={{ width: `${Math.max(pct, 4)}%` }} />
          </div>
        </div>
      )}
    </Link>
  );
}

function Mini({ label, value, accent, icon }: { label: string; value: string; accent?: boolean; icon?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1 text-[11px] text-ink-3">{icon}{label}</div>
      <div className={cn("mt-0.5 text-[15px] font-semibold tabular-nums", accent && "text-gradient")}>{value}</div>
    </div>
  );
}
