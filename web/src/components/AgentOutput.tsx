import { Markdown } from "./Markdown";
import { Badge } from "./ui";
import { fmtNum } from "../lib/format";

export const RELEASE_LABEL: Record<string, string> = { live_all: "Live for all", live_pilot: "Live for a pilot", shadow: "Shadow" };
const H = ({ children }: { children: React.ReactNode }) => <h4 className="mb-2 mt-6 text-[12px] font-semibold uppercase tracking-wider text-ink-3 first:mt-0">{children}</h4>;
const List = ({ items }: { items?: string[] }) => items?.length ? <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="text-[13px] text-ink-3">None.</p>;

export function WorkTable({ items, showHours = true }: { items: any[]; showHours?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-[12.5px]">
        <thead className="bg-panel-2 text-left text-ink-3">
          <tr><th className="px-3 py-2 font-medium">ID</th><th className="px-3 py-2 font-medium">Item</th><th className="px-3 py-2 font-medium">Role</th>{showHours && <><th className="px-3 py-2 text-right font-medium">Best</th><th className="px-3 py-2 text-right font-medium">Likely</th><th className="px-3 py-2 text-right font-medium">Worst</th></>}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((w) => (
            <tr key={w.id} className="align-top">
              <td className="whitespace-nowrap px-3 py-2 font-mono text-[11.5px] text-ink-3">{w.id}</td>
              <td className="px-3 py-2"><div className="font-medium text-ink">{w.title ?? w.id}</div>{(w.description || w.rationale) && <div className="mt-0.5 text-ink-3">{w.description || w.rationale}</div>}{w.includes?.length > 0 && <ul className="mt-1 list-disc pl-4 text-[11.5px] text-ink-3">{w.includes.map((x: string, k: number) => <li key={k}>{x}</li>)}</ul>}{w.subtasks?.length > 0 && <ul className="mt-1 space-y-0.5 text-[11.5px] text-ink-3">{w.subtasks.map((x: any, k: number) => <li key={k} className="flex gap-2"><span className="w-3 font-mono">{String(x.kind ?? "g")[0].toUpperCase()}</span><span className="flex-1">{x.title}</span><span className="tabular-nums">{fmtNum(x.low)}–{fmtNum(x.high)}h</span></li>)}</ul>}</td>
              <td className="whitespace-nowrap px-3 py-2 text-ink-2">{w.role}</td>
              {showHours && <><td className="px-3 py-2 text-right tabular-nums">{fmtNum(w.best)}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtNum(w.likely)}</td><td className="px-3 py-2 text-right tabular-nums">{fmtNum(w.worst)}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RiskList({ risks }: { risks: any[] }) {
  if (!risks?.length) return <p className="text-[13px] text-ink-3">None.</p>;
  return (
    <div className="space-y-2">
      {risks.map((r, i) => (
        <div key={i} className="rounded-xl border border-line bg-panel-2/40 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold">{r.title}</span>
            {r.is_blocker && <Badge tone="warn">Blocker</Badge>}
            <Badge>{r.category}</Badge>
            <span className="ml-auto text-[11.5px] tabular-nums text-ink-3">L{r.likelihood} × I{r.impact}</span>
          </div>
          <p className="mt-1 text-[12.5px] text-ink-2">{r.description}</p>
          <p className="mt-1 text-[12.5px] text-ink-3"><span className="text-ink-2">Mitigation:</span> {r.mitigation}{r.owner ? ` · Owner: ${r.owner}` : ""}{r.needed_by ? ` · Needed by: ${r.needed_by}` : ""}</p>
        </div>
      ))}
    </div>
  );
}

export function AgentOutput({ kind, data }: { kind: string; data: any }) {
  if (kind === "intake") return (
    <div>
      <H>Summary</H><p className="text-[13.5px] leading-6 text-ink-2">{data.project_summary}</p>
      <H>Functional requirements</H>
      <div className="space-y-1.5">{data.functional_requirements?.map((f: any) => (
        <div key={f.id} className="flex gap-3 rounded-lg border border-line px-3 py-2 text-[12.5px]"><span className="font-mono text-ink-3">{f.id}</span><span className="flex-1"><b className="text-ink">{f.title}</b> <span className="text-ink-3">— {f.detail}</span></span><Badge tone={f.priority === "must" ? "accent" : "neutral"}>{f.priority}</Badge></div>
      ))}</div>
      <H>Non-functional</H>
      <div className="space-y-1.5">{data.non_functional_requirements?.map((n: any, i: number) => (
        <div key={i} className="flex gap-3 rounded-lg border border-line px-3 py-2 text-[12.5px]"><Badge>{n.category}</Badge><span className="flex-1 text-ink-2">{n.requirement}</span>{n.status !== "stated" && <Badge tone="warn">default</Badge>}</div>
      ))}</div>
      <H>Ambiguities</H><List items={data.ambiguities} />
      <H>Assumptions</H><List items={data.assumptions} />
    </div>
  );
  if (kind.startsWith("specialist-")) return (
    <div>
      <p className="mb-4 text-[14px] font-medium text-ink">{data.headline}</p>
      <Markdown>{data.section_markdown ?? ""}</Markdown>
      <H>{data.work_items?.some((w: any) => w.likely != null) ? "Work items" : "Non-obvious work for the module plan"}</H><WorkTable items={data.work_items ?? []} showHours={data.work_items?.some((w: any) => w.likely != null)} />
      <H>Risks</H><RiskList risks={data.risks} />
      <H>Open questions</H><List items={data.open_questions} />
      {data.notes_for_other_roles?.length > 0 && <><H>Notes for other roles</H><List items={data.notes_for_other_roles.map((n: any) => `${n.role}: ${n.note}`)} /></>}
    </div>
  );
  if (kind === "consolidation") return (
    <div>
      <H>{data.wbs?.some((w: any) => w.includes) ? "Module plan" : "Unified work breakdown"} · {data.wbs?.length} {data.wbs?.some((w: any) => w.includes) ? "modules" : "items"}</H><WorkTable items={data.wbs ?? []} showHours={false} />
      <H>Conflicts for the chair</H>
      {data.conflicts?.length ? data.conflicts.map((c: any, i: number) => <div key={i} className="mb-2 rounded-lg border border-line p-3 text-[12.5px]"><b>{c.topic}</b><p className="mt-1 text-ink-2">{c.positions}</p><p className="mt-1 text-ink-3">→ {c.recommendation}</p></div>) : <p className="text-[13px] text-ink-3">None.</p>}
      <H>Gaps added</H><List items={data.gaps_added} />
      <H>Sequencing</H><Markdown>{data.sequencing_notes ?? ""}</Markdown>
    </div>
  );
  if (kind.startsWith("estimate-") || kind === "reconcile") return (
    <div>
      {data.calibration_note && <><H>Calibration</H><p className="text-[13px] text-ink-2">{data.calibration_note}</p></>}
      {data.method_note && <><H>Method</H><p className="text-[13px] text-ink-2">{data.method_note}</p></>}
      {data.sanity_note && <><H>Sanity check</H><p className="text-[13px] text-ink-2">{data.sanity_note}</p></>}
      <H>Estimates {data.items?.[0]?.subtasks ? "(piloting hours)" : ""}</H><WorkTable items={[...(data.items ?? []), ...(data.added_items ?? [])]} />
      {(data.overheads ?? []).length > 0 && <H>Overheads</H>}<List items={(data.overheads ?? []).map((o: any) => `${o.name}: ${o.percent}% — ${o.rationale}`)} />
      {data.biggest_uncertainties && <><H>Biggest uncertainties</H><List items={data.biggest_uncertainties} /></>}
    </div>
  );
  if (kind === "slicing") return (
    <div>
      <H>Release slices</H>
      <ol className="space-y-2">
        {(data.slices ?? []).map((s: any, i: number) => (
          <li key={s.id ?? i} className="rounded-xl border border-line p-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-2"><b className="text-ink">{s.id}. {s.name}</b><Badge tone={s.release_type === "shadow" ? "neutral" : s.release_type === "live_pilot" ? "info" : "ok"}>{RELEASE_LABEL[s.release_type] ?? s.release_type}</Badge>{s.reorderable && <Badge>can move</Badge>}</div>
            <div className="mt-1 text-ink-2">{s.outcome}</div>
            <div className="mt-1 text-[12px] text-ink-3">Learning goal: {s.learning_goal} · Signal: {s.success_signal}</div>
            <div className="mt-1 font-mono text-[11px] text-ink-3">{(s.item_ids ?? []).join(", ")}</div>
          </li>
        ))}
      </ol>
      <H>Backlog</H><List items={(data.backlog ?? []).map((b: any) => `${b.item_id}: ${b.reason}`)} />
      <H>Notes for the chair</H><Markdown>{data.slicing_notes_md ?? ""}</Markdown>
      <H>Message to the client</H><Markdown>{data.client_message_md ?? ""}</Markdown>
    </div>
  );
  if (kind === "redteam") return (
    <div>
      <H>Verdict</H><Markdown>{data.verdict ?? ""}</Markdown>
      {data.showstoppers?.length > 0 && <><H>Showstoppers</H><List items={data.showstoppers} /></>}
      <H>Blockers</H><RiskList risks={data.blockers} />
      <H>Pre-mortem</H><List items={(data.pre_mortem ?? []).map((p: any) => `${p.reason} (early warning: ${p.early_warning}; mitigation: ${p.mitigation})`)} />
      <H>Estimate challenges</H><List items={(data.estimate_challenges ?? []).map((c: any) => `${c.item_id}: ${c.issue} → ${c.best}/${c.likely}/${c.worst}h`)} />
      <H>Missing work</H><List items={(data.missing_work ?? []).map((m: any) => `${m.title} (${m.role}, ${m.likely}h likely): ${m.why}`)} />
      <H>Hidden assumptions</H><List items={(data.hidden_assumptions ?? []).map((h: any) => `${h.assumption}. If wrong: ${h.if_wrong} (≈${h.impact_hours}h)`)} />
      <H>Scope-creep vectors</H><List items={data.scope_creep_vectors} />
      {Array.isArray(data.slicing_challenges) && <><H>Slicing challenges</H><List items={data.slicing_challenges.map((c: any) => `${c.slice_id}: ${c.issue} → ${c.suggestion}`)} /></>}
    </div>
  );
  if (kind.startsWith("sections-")) return <div>{Object.entries(data).map(([k, v]) => <div key={k}><H>{k.replace(/_md$/, "").replace(/_/g, " ")}</H><Markdown>{String(v)}</Markdown></div>)}</div>;
  if (kind === "synthesis") return <div><H>Executive summary</H><Markdown>{data.executive_summary_md ?? ""}</Markdown><p className="mt-4 text-[12.5px] text-ink-3">The full guideline is in the Guideline tab.</p></div>;
  return <pre className="overflow-x-auto rounded-xl bg-panel-2 p-4 text-[11.5px]">{JSON.stringify(data, null, 2)}</pre>;
}
