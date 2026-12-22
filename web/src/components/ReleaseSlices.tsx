import { useState } from "react";
import { AlertOctagon, ChevronDown, ChevronRight, Copy, Check, Gavel, Users, Lightbulb, Flag, Info } from "lucide-react";
import { fmtHours } from "../lib/format";
import { Markdown } from "./Markdown";
import { Badge, Card, Stat, cn } from "./ui";
import { RELEASE_LABEL } from "./AgentOutput";

const range = (a: number | null | undefined, b: number | null | undefined, unit: (x: number) => string) =>
  a == null || b == null ? null : a === b ? unit(a) : `${unit(a).replace(/[a-z ]+$/i, "")}–${unit(b)}`;

/** The release-slices section of the guideline: headline numbers, the ordered slices, backlog and the client message. */
export function ReleaseSlices({ report }: { report: any }) {
  const sl = report.slicing;
  const titles = new Map<string, string>((report.items ?? []).map((i: any) => [i.id, i.title]));
  const fu = sl.firstUsers;
  const all = sl.allSlices;
  const fuWeeks = fu && range(fu.weeksP50, fu.weeksP80, (x) => `${x} wk`);
  const allWeeks = all && range(all.weeksP50, all.weeksP80, (x) => `${x} wk`);
  const notes = [...sl.warnings, ...sl.issues.filter((i: any) => i.code !== "unassigned").map((i: any) => i.message)];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="First users" tone="accent"
          value={fu ? (fuWeeks ?? `${fmtHours(fu.p50)}–${fmtHours(fu.p80)}`) : "Not defined"}
          sub={fu ? `${fu.sliceId} · P50 ${fmtHours(fu.p50)} · P80 ${fmtHours(fu.p80)}` : "every slice is a shadow release"} />
        <Stat label="All slices"
          value={all ? (allWeeks ?? `${fmtHours(all.p50)}–${fmtHours(all.p80)}`) : "—"}
          sub={all ? `${sl.slices.length} slices · P50 ${fmtHours(all.p50)} · P80 ${fmtHours(all.p80)}` : undefined} />
        <Stat label="Cost of slicing" value={fmtHours(sl.slicingCost.hours)}
          sub={`${sl.slicingCost.pct}% on top of the build · ${sl.release.fixedHours}h + ${sl.release.pct}% per slice`} />
      </div>
      <p className="flex gap-2 text-[12px] leading-5 text-ink-3">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        {sl.capacity
          ? <span>Weeks assume {sl.capacity.teamSize} engineer(s) × {sl.capacity.focusedHoursPerWeek} focused h/week working in parallel. Client gates and approvals add calendar time on top. Slicing adds release work but puts real users in front of the product much earlier; that's the trade being chosen. The headline estimate covers every estimated item (these slices plus the backlog{sl.unassigned.length ? " and unplaced items" : ""}) with the release work included.</span>
          : <span>Set team size and focused hours per week in Settings to see calendar weeks. Slicing adds release work but puts real users in front of the product much earlier. The headline estimate covers every estimated item (these slices plus the backlog{sl.unassigned.length ? " and unplaced items" : ""}) with the release work included.</span>}
      </p>

      {notes.map((w: string, i: number) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[13px] text-ink-2"><AlertOctagon className="mt-0.5 size-4 shrink-0 text-warn" />{w}</div>
      ))}

      <ol className="relative space-y-3 border-l border-line pl-5">
        {sl.slices.map((s: any, i: number) => <SliceCard key={s.id} s={s} index={i} titles={titles} />)}
      </ol>

      {(sl.backlog.length > 0 || sl.unassigned.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {sl.backlog.length > 0 && (
            <Card className="p-4">
              <div className="text-[13px] font-semibold">Backlog <span className="font-normal text-ink-3">· {fmtHours(sl.backlogHours)} P50, not in any slice</span></div>
              <ul className="mt-2 space-y-1 text-[12.5px] text-ink-2">{sl.backlog.map((b: any) => <li key={b.itemId}><span className="font-mono text-[11px] text-ink-3">{b.itemId}</span> {titles.get(b.itemId)}{b.reason && <span className="text-ink-3">: {b.reason}</span>}</li>)}</ul>
            </Card>
          )}
          {sl.unassigned.length > 0 && (
            <Card className="border-warn/30 p-4">
              <div className="text-[13px] font-semibold text-warn">Not placed in any slice <span className="font-normal text-ink-3">· {fmtHours(sl.unassignedHours)} P50</span></div>
              <ul className="mt-2 space-y-1 text-[12.5px] text-ink-2">{sl.unassigned.map((id: string) => <li key={id}><span className="font-mono text-[11px] text-ink-3">{id}</span> {titles.get(id)}</li>)}</ul>
              <p className="mt-2 text-[12px] text-ink-3">These are estimated but not counted in any slice total. Place them before presenting the plan.</p>
            </Card>
          )}
        </div>
      )}

      {(sl.rulingMd?.trim() || sl.challenges.length > 0) && (
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold"><Gavel className="size-4 text-accent" />How the chair ruled on the slices</div>
          {sl.rulingMd?.trim() && <div className="mt-2 text-[13px]"><Markdown>{sl.rulingMd}</Markdown></div>}
          {sl.challenges.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[12.5px] text-ink-3">{sl.challenges.map((c: any, i: number) => <li key={i}><span className="text-ink-2">Red team on {c.slice_id}:</span> {c.issue} → {c.suggestion}</li>)}</ul>
          )}
        </Card>
      )}

      {sl.clientMessageMd?.trim() && <ClientMessage md={sl.clientMessageMd} />}
    </div>
  );
}

function SliceCard({ s, index, titles }: { s: any; index: number; titles: Map<string, string> }) {
  const [open, setOpen] = useState(false);
  const tone = s.releaseType === "shadow" ? "neutral" : s.releaseType === "live_pilot" ? "info" : "ok";
  const cum = range(s.cumWeeksP50, s.cumWeeksP80, (x) => `${x} wk`);
  return (
    <li className="relative">
      <span className={cn("absolute -left-[29px] top-4 grid size-4 place-items-center rounded-full border text-[9px] font-semibold", s.releaseType === "shadow" ? "border-line bg-panel text-ink-3" : "border-accent bg-accent text-white")}>{index + 1}</span>
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-ink">{s.name}</span>
          <Badge tone={tone}>{RELEASE_LABEL[s.releaseType] ?? s.releaseType}</Badge>
          {s.reorderable && <Badge title="Its position isn't forced by dependencies, contracts or safety; feedback can move it">can move</Badge>}
          <span className="ml-auto text-right text-[12px] tabular-nums text-ink-3">
            <span className="text-ink">{fmtHours(s.p50)}</span> P50 · {fmtHours(s.p80)} P80
            {cum && <span className="block">by {cum} cumulative</span>}
          </span>
        </div>
        <p className="mt-2 text-[13.5px] leading-6 text-ink-2">{s.outcome}</p>
        <div className="mt-3 grid gap-2 text-[12.5px] md:grid-cols-3">
          <div className="flex gap-2"><Users className="mt-0.5 size-3.5 shrink-0 text-ink-3" /><span className="text-ink-2">{s.users || "—"}</span></div>
          <div className="flex gap-2"><Lightbulb className="mt-0.5 size-3.5 shrink-0 text-ink-3" /><span className="text-ink-2">{s.learningGoal || <i className="text-warn">no learning goal</i>}</span></div>
          <div className="flex gap-2"><Flag className="mt-0.5 size-3.5 shrink-0 text-ink-3" /><span className="text-ink-2">{s.successSignal || "—"}</span></div>
        </div>
        {s.clientDecisions?.length > 0 && (
          <div className="mt-3 text-[12.5px]"><span className="font-medium text-ink">Client decides first: </span><span className="text-ink-2">{s.clientDecisions.map((d: any) => `${d.decision} (by ${d.needed_by})`).join("; ")}</span></div>
        )}
        <button onClick={() => setOpen(!open)} className="no-print mt-3 inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink">
          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          {s.itemIds.length} work items · build {fmtHours(s.build.p50)} + release {fmtHours(s.release)}
        </button>
        {open && (
          <ul className="mt-2 space-y-0.5 text-[12.5px]">
            {s.itemIds.map((id: string) => <li key={id} className="text-ink-2"><span className="font-mono text-[11px] text-ink-3">{id}</span> {titles.get(id)}</li>)}
            {s.whyHere && <li className="pt-1 text-ink-3">Why here: {s.whyHere}</li>}
          </ul>
        )}
      </Card>
    </li>
  );
}

function ClientMessage({ md }: { md: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(md.trim()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-semibold">Message to the client's product owner</span>
        <button onClick={copy} className="no-print ml-auto inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[12px] text-ink-2 hover:bg-panel-2">
          {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="mt-2 text-[13px]"><Markdown>{md}</Markdown></div>
    </Card>
  );
}
