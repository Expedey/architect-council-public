import { Fragment, useEffect, useMemo, useState } from "react";
import { ShieldAlert, Gavel, Target, Layers, AlertOctagon, HelpCircle, Scale, ChevronDown, ChevronRight, Info, Milestone } from "lucide-react";
import { ReleaseSlices } from "./ReleaseSlices";
import { api } from "../lib/api";
import { useAsync } from "../lib/live";
import { fmtHours, fmtMoney, fmtNum } from "../lib/format";
import { Markdown } from "./Markdown";
import { Badge, Card, Stat, cn } from "./ui";
import { RiskList } from "./AgentOutput";

const SECTIONS: { id: string; label: string; field?: string }[] = [
  { id: "summary", label: "Executive summary", field: "executive_summary_md" },
  { id: "approach", label: "Recommended approach", field: "recommended_approach_md" },
  { id: "slices", label: "Release slices" },
  { id: "architecture", label: "Architecture", field: "architecture_md" },
  { id: "data", label: "Data", field: "data_md" },
  { id: "backend", label: "APIs & backend", field: "api_and_backend_md" },
  { id: "clients", label: "Client apps", field: "client_apps_md" },
  { id: "integrations", label: "Integrations", field: "integrations_md" },
  { id: "security", label: "Security & compliance", field: "security_md" },
  { id: "platform", label: "Platform & ops", field: "platform_md" },
  { id: "quality", label: "Quality", field: "quality_md" },
  { id: "ai", label: "AI / ML", field: "ai_md" },
  { id: "pricing", label: "Presenting the price" },
  { id: "estimate", label: "Estimate" },
  { id: "risks", label: "Risks & blockers" },
  { id: "delivery", label: "Delivery plan", field: "delivery_plan_md" },
  { id: "team", label: "Team", field: "team_md" },
  { id: "decisions", label: "Decisions" },
  { id: "redteam", label: "Red-team verdict" },
  { id: "open", label: "Questions & assumptions" },
];

/** Editors sometimes open a section with its own title; the page already shows it. */
const stripHead = (md?: string) => (md ?? "").replace(/^\s*#{1,3}\s+[^\n]*\n+/, "");
const isNA = (s?: string) => !s || /^\s*_?not applicable/i.test(s.trim());

export function Report({ runId }: { runId: string }) {
  const { data: r, error } = useAsync(() => api.report(runId), [runId]);
  const [active, setActive] = useState("summary");
  const s = r?.synthesis ?? {};
  const visible = useMemo(() => SECTIONS.filter((x) => (x.id === "slices" ? !!r?.slicing : !x.field || !isNA(s[x.field]))), [s, r]);

  useEffect(() => {
    if (!r) return;
    const obs = new IntersectionObserver((entries) => {
      const v = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) setActive(v.target.id);
    }, { rootMargin: "-80px 0px -70% 0px" });
    visible.forEach((x) => { const el = document.getElementById(x.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [r, visible]);

  if (error) return <Card className="p-6 text-[13px] text-bad">{error}</Card>;
  if (!r) return <Card className="p-6 text-[13px] text-ink-3">Loading guideline…</Card>;
  const t = r.totals;
  const conf = s.confidence?.level;

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <nav className="no-print hidden lg:block">
        <div className="sticky top-6 space-y-0.5">
          {visible.map((x) => (
            <a key={x.id} href={`#${x.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(x.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
              className={cn("block rounded-lg px-3 py-1.5 text-[13px] transition", active === x.id ? "bg-panel-2 font-medium text-ink" : "text-ink-3 hover:text-ink-2")}>{x.label}</a>
          ))}
        </div>
      </nav>

      <div className="min-w-0 space-y-10">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="P50 · even odds" value={fmtHours(t.p50)} sub={t.costP50 ? fmtMoney(t.costP50, t.currency) : `${t.itemCount} ${t.method === "native" ? "modules" : "items"}`} />
          <Stat label="P80 · price fixed bids here" value={fmtHours(t.p80)} tone="accent" sub={t.costP80 ? fmtMoney(t.costP80, t.currency) : "recommended commitment"} />
          <Stat label="P90 · bad case" value={fmtHours(t.p90)} sub={`range from ${fmtHours(t.low)}`} />
          <Stat label="Blockers · risks" value={<span>{r.blockers.length}<span className="text-ink-3"> · {r.risks.length - r.blockers.length}</span></span>} tone={r.blockers.length ? "warn" : undefined} sub={conf ? `confidence: ${conf}` : undefined} />
        </div>
        {t.extras && <div className="flex items-start gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-[13px] text-ink-2"><Info className="mt-0.5 size-4 shrink-0 text-info" /><span>Headline covers {t.itemCount} {t.method === "native" ? "modules" : "items"}{t.releaseHours > 0 ? ` plus ${fmtHours(t.releaseHours)} of per-slice release work` : ""}. Not included: <b className="text-ink">{t.extras.items} {t.extras.source === "backlog" ? "backlog / option" : "optional"} module(s)</b>, priced separately at P50 {fmtHours(t.extras.p50)} · P80 {fmtHours(t.extras.p80)} ({t.extras.ids.join(", ")}).</span></div>}
        {t.modeLabel && <ScenarioStrip t={t} sliced={!!r.slicing} />}
        {t.warnings?.length > 0 && t.warnings.map((w: string, i: number) => (
          <div key={i} className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-[13px] text-ink-2"><AlertOctagon className="mt-0.5 size-4 shrink-0 text-warn" />{w}</div>
        ))}
        {String(t.referenceSource ?? "").startsWith("uncalibrated") && (
          <a href="/calibration" className="no-print flex items-center gap-3 rounded-xl border border-info/25 bg-info/5 px-4 py-3 text-[13px] transition hover:bg-info/10">
            <Info className="size-4 shrink-0 text-info" />
            <span className="text-ink-2"><b className="text-ink">Uncalibrated estimate.</b> These hours are the panel's raw view. Add 3 or more past projects (estimated vs actual) and future reports are corrected for your agency's real overrun.</span>
          </a>
        )}
        {s.readiness && <Readiness r={s.readiness} />}
        {s.confidence && (
          <div className={cn("flex items-start gap-3 rounded-xl border p-4 text-[13px]", conf === "high" ? "border-ok/25 bg-ok/5" : conf === "low" ? "border-bad/25 bg-bad/5" : "border-warn/25 bg-warn/5")}>
            <Target className={cn("mt-0.5 size-4 shrink-0", conf === "high" ? "text-ok" : conf === "low" ? "text-bad" : "text-warn")} />
            <div><span className="font-semibold capitalize">{conf} confidence.</span> <span className="text-ink-2">{s.confidence.reason}</span></div>
          </div>
        )}

        {/* Rendered in SECTIONS order; the slices section doesn't depend on any other section being present. */}
        {visible.filter((x) => x.id === "slices" || (x.field && ["summary", "approach", "architecture", "data", "backend", "clients", "integrations", "security", "platform", "quality", "ai"].includes(x.id))).map((x) => (
          x.id === "slices"
            ? <Section key={x.id} id="slices" title="Release slices" icon={<Milestone className="size-4" />}><ReleaseSlices report={r} /></Section>
            : <Section key={x.id} id={x.id} title={x.label}><Markdown>{stripHead(s[x.field!])}</Markdown></Section>
        ))}

        {(s.client_pricing_note_md || s.slice1_definition_md || s.mvp_definition_md) && (
          <Section id="pricing" title="Presenting the price" icon={<Target className="size-4" />}>
            <div className="grid gap-4 lg:grid-cols-2">
              {s.slice1_definition_md
                ? <Card className="p-5"><div className="mb-2 text-[13px] font-semibold">Slice 1: the first launch</div><Markdown>{s.slice1_definition_md}</Markdown></Card>
                : s.mvp_definition_md && <Card className="p-5"><div className="mb-2 text-[13px] font-semibold">The MVP</div><Markdown>{s.mvp_definition_md}</Markdown></Card>}
              {s.client_pricing_note_md && <Card className="p-5"><div className="mb-2 text-[13px] font-semibold">How to present it to an AI-savvy client</div><Markdown>{s.client_pricing_note_md}</Markdown></Card>}
            </div>
          </Section>
        )}

        <Section id="estimate" title="Estimate" icon={<Layers className="size-4" />}>
          <EstimateView report={r} />
        </Section>

        <Section id="risks" title="Risks & blockers" icon={<ShieldAlert className="size-4" />}>
          <RiskMatrix risks={r.risks} />
          <h4 className="mb-2 mt-6 text-[13px] font-semibold">Blockers <span className="font-normal text-ink-3">(things outside the team that stop work)</span></h4>
          <RiskList risks={r.blockers} />
          <h4 className="mb-2 mt-6 text-[13px] font-semibold">Other risks</h4>
          <RiskList risks={r.risks.filter((x: any) => !x.is_blocker).sort((a: any, b: any) => b.likelihood * b.impact - a.likelihood * a.impact)} />
        </Section>

        {!isNA(s.delivery_plan_md) && <Section id="delivery" title="Delivery plan"><Markdown>{stripHead(s.delivery_plan_md)}</Markdown></Section>}
        {!isNA(s.team_md) && <Section id="team" title="Team"><Markdown>{stripHead(s.team_md)}</Markdown></Section>}

        <Section id="decisions" title="Decisions" icon={<Gavel className="size-4" />}>
          <div className="space-y-3">{(s.decisions ?? []).map((d: any, i: number) => <Decision key={i} d={d} />)}</div>
          {s.conflicts_resolved?.length > 0 && <>
            <h4 className="mb-2 mt-6 text-[13px] font-semibold">How the chair settled disagreements</h4>
            <div className="space-y-2">{s.conflicts_resolved.map((c: any, i: number) => (
              <div key={i} className="rounded-xl border border-line bg-panel-2/40 p-3 text-[13px]"><div className="flex items-center gap-2"><Scale className="size-3.5 text-accent" /><b>{c.topic}</b><Badge className="ml-auto">sided with {c.sided_with}</Badge></div><p className="mt-1 text-ink-2">{c.ruling}</p></div>
            ))}</div>
          </>}
        </Section>

        {r.redteam && <Section id="redteam" title="Red-team verdict" icon={<AlertOctagon className="size-4" />}>
          <Markdown>{r.redteam.verdict ?? ""}</Markdown>
          {r.redteam.showstoppers?.length > 0 && <div className="mt-4 rounded-xl border border-bad/30 bg-bad/5 p-4"><div className="mb-1 text-[13px] font-semibold text-bad">Showstoppers</div><ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{r.redteam.showstoppers.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
          <h4 className="mb-2 mt-6 text-[13px] font-semibold">Pre-mortem: why this could fail</h4>
          <div className="grid gap-2 md:grid-cols-2">{(r.redteam.pre_mortem ?? []).map((p: any, i: number) => (
            <div key={i} className="rounded-xl border border-line bg-panel-2/40 p-3 text-[12.5px]"><div className="font-semibold text-ink">{p.reason}</div><div className="mt-1 text-ink-3">Early warning: {p.early_warning}</div><div className="mt-0.5 text-ink-3">Mitigation: {p.mitigation}</div></div>
          ))}</div>
          {r.redteam.scope_creep_vectors?.length > 0 && <><h4 className="mb-2 mt-6 text-[13px] font-semibold">Scope-creep vectors</h4><ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{r.redteam.scope_creep_vectors.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></>}
        </Section>}

        <Section id="open" title="Questions & assumptions" icon={<HelpCircle className="size-4" />}>
          <div className="grid gap-6 md:grid-cols-2">
            <div><h4 className="mb-2 text-[13px] font-semibold">Still open</h4><ul className="list-disc space-y-1.5 pl-5 text-[13px] text-ink-2">{(s.open_questions ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
            <div><h4 className="mb-2 text-[13px] font-semibold">Assumed</h4><ul className="list-disc space-y-1.5 pl-5 text-[13px] text-ink-2">{(s.assumptions ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
            {s.not_in_scope?.length > 0 && <div><h4 className="mb-2 text-[13px] font-semibold">Deliberately not in scope</h4><ul className="list-disc space-y-1.5 pl-5 text-[13px] text-ink-2">{s.not_in_scope.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
          </div>
          {s.minority_report?.length > 0 && <>
            <h4 className="mb-2 mt-8 text-[13px] font-semibold">Minority report <span className="font-normal text-ink-3">(dissenting views the chair overruled)</span></h4>
            <div className="space-y-2">{s.minority_report.map((m: any, i: number) => (
              <div key={i} className="rounded-xl border border-line bg-panel-2/40 p-3 text-[13px]"><div className="flex items-center gap-2"><b className="text-ink">{m.view}</b><Badge className="ml-auto">{m.held_by}</Badge></div><p className="mt-1 text-ink-3">Overruled because: {m.why_overruled}</p></div>
            ))}</div>
          </>}
        </Section>
      </div>
    </div>
  );
}

function ScenarioStrip({ t, sliced }: { t: any; sliced?: boolean }) {
  const sc = (t.scenarios ?? []) as any[];
  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{sliced ? "If the client wants to cut scope" : "Scope scenarios"}</span>
        <span className="text-[12px] text-ink-3">piloting hours: an engineer steering Claude Code</span>
      </div>
      {sc.length > 0 && (
        <div className={cn("mt-4 grid gap-3", sc.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {sc.map((x, i) => (
            <div key={x.label} className={cn("rounded-xl border p-4", i === 0 ? "ring-gradient" : "border-line")}>
              <div className="flex items-center justify-between text-[12px] text-ink-3"><span className="font-semibold text-ink">{x.label}</span><span>{x.items} {t.method === "native" ? "modules" : "items"}</span></div>
              <div className="mt-2 flex items-baseline gap-2"><span className={cn("text-xl font-semibold tabular-nums", i === 0 && "text-gradient")}>{fmtHours(x.p50)}</span><span className="text-[12px] text-ink-3">P50</span></div>
              <div className="mt-0.5 text-[12px] text-ink-3">P80 {fmtHours(x.p80)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HoursBreakdown({ t }: { t: any }) {
  const rows = Object.entries((t.byType ?? {}) as Record<string, any>).map(([k, v]) => [k, { label: v.label ?? k, hours: v.ai ?? 0, items: v.items }] as const).sort((a, b) => b[1].hours - a[1].hours);
  const max = Math.max(...rows.map(([, v]) => v.hours), 1);
  const sp = t.split as Record<string, number> | undefined;
  const total = sp ? (sp.generative ?? 0) + (sp.investigative ?? 0) + (sp.operational ?? 0) : 0;
  const KINDS = [
    { k: "generative", label: "Agent-built", hint: "agents write it; we spec, steer and review", color: "bg-gradient-to-r from-indigo-500 to-sky-500" },
    { k: "investigative", label: "Hands-on", hint: "live third-party systems, debugging, tuning", color: "bg-amber-400" },
    { k: "operational", label: "People time", hint: "client meetings, approvals, UAT", color: "bg-slate-400" },
  ];
  return (
    <Card className="p-5">
      <div className="text-[13px] font-semibold">Where the hours go</div>
      {sp && total > 0 && (
        <>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-panel-2">
            {KINDS.map((x) => <div key={x.k} className={x.color} style={{ width: `${((sp[x.k] ?? 0) / total) * 100}%` }} title={`${x.label}: ${fmtHours(sp[x.k] ?? 0)}`} />)}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {KINDS.map((x) => (
              <div key={x.k} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-2 text-[12px]"><span className={cn("size-2.5 rounded-full", x.color)} /><span className="font-semibold text-ink">{x.label}</span><span className="ml-auto tabular-nums text-ink-2">{fmtHours(sp[x.k] ?? 0)}</span></div>
                <div className="mt-1 text-[11.5px] leading-4 text-ink-3">{x.hint} · {Math.round(((sp[x.k] ?? 0) / total) * 100)}%</div>
              </div>
            ))}
          </div>
        </>
      )}
      {rows.length > 0 && (
        <div className="mt-5 space-y-2.5">
          <div className="text-[12px] font-medium text-ink-3">By kind of work</div>
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,180px)_1fr_70px] items-center gap-3 text-[12px]">
              <span className="truncate text-ink-2">{v.label}</span>
              <div className="relative h-2 rounded-full bg-panel-2"><div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-indigo-500 to-sky-500" style={{ width: `${(v.hours / max) * 100}%` }} /></div>
              <span className="text-right tabular-nums text-ink-2">{fmtHours(v.hours)}</span>
            </div>
          ))}
        </div>
      )}
      {t.toolingCost > 0 && <p className="mt-4 text-[12px] text-ink-3">AI tooling (subscriptions, bundle into the price): {fmtMoney(t.toolingCost, t.currency)}</p>}
    </Card>
  );
}

function Readiness({ r }: { r: any }) {
  const meta = ({ ready: { label: "Ready to price", tone: "border-ok/30 bg-ok/5", text: "text-ok" }, conditional: { label: "Price with conditions", tone: "border-warn/30 bg-warn/5", text: "text-warn" }, not_ready: { label: "Not ready to price", tone: "border-bad/30 bg-bad/5", text: "text-bad" } } as any)[r.verdict] ?? { label: r.verdict, tone: "border-line", text: "text-ink" };
  return (
    <div className={cn("rounded-2xl border p-5", meta.tone)}>
      <div className="flex items-center gap-2"><Gavel className={cn("size-4", meta.text)} /><span className={cn("text-[14px] font-semibold", meta.text)}>{meta.label}</span><span className="text-[12px] text-ink-3">· the chair's verdict</span></div>
      <p className="mt-2 text-[13.5px] leading-6 text-ink-2">{r.summary}</p>
      {r.conditions?.length > 0 && (
        <div className="mt-3 space-y-1.5">{r.conditions.map((c: any, i: number) => (
          <div key={i} className="flex items-start gap-2 text-[13px]"><Badge tone={c.type === "blocking" ? "bad" : "neutral"}>{c.type}</Badge><span className="flex-1 text-ink-2">{c.condition}</span><span className="text-[12px] text-ink-3">{c.owner}</span></div>
        ))}</div>
      )}
    </div>
  );
}

function Section({ id, title, icon, children }: { id: string; title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="mb-4 flex items-center gap-2 border-b border-line pb-3 text-[19px] font-semibold tracking-tight">{icon && <span className="text-accent">{icon}</span>}{title}</h2>
      {children}
    </section>
  );
}

function Decision({ d }: { d: any }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-panel">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        {open ? <ChevronDown className="size-4 text-ink-3" /> : <ChevronRight className="size-4 text-ink-3" />}
        <span className="flex-1 text-[13.5px] font-semibold">{d.title}</span>
        <span className="hidden max-w-[50%] truncate text-[12px] text-ink-3 md:block">{d.decision}</span>
      </button>
      {open && (
        <dl className="grid gap-3 border-t border-line px-4 py-4 text-[13px] md:grid-cols-[140px_1fr]">
          {[["Context", d.context], ["Decision", d.decision], ["Alternatives", d.alternatives], ["Consequences", d.consequences], ["Revisit when", d.revisit_when]].map(([k, v]) => (
            <Fragment key={k}><dt className="text-ink-3">{k}</dt><dd className="text-ink-2">{v}</dd></Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

function EstimateView({ report }: { report: any }) {
  const t = report.totals;
  const [groupBy, setGroupBy] = useState<"area" | "role">("area");
  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const i of report.items) { const k = (groupBy === "area" ? i.area : i.role) || "General"; m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m.entries()].sort((a, b) => b[1].reduce((s, i) => s + i.expected, 0) - a[1].reduce((s, i) => s + i.expected, 0));
  }, [report.items, groupBy]);
  const roleEntries = Object.entries(t.byRole as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const maxRole = Math.max(...roleEntries.map(([, v]) => v), 1);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <div className="text-[13px] font-semibold">How the number is built</div>
          <div className="mt-4 space-y-2.5 text-[13px]">
            <Line k={t.method === "native" ? "Modules (sum of expected hours)" : "Development (sum of expected hours)"} v={fmtHours(t.devExpected)} />
            {t.method !== "native" && <Line k={`Overheads (${t.overheadPct}%)`} v={fmtHours(t.overheadHours ?? 0)} />}
            {t.referenceFactor && t.referenceFactor !== 1 && <Line k={`Calibration factor (×${t.referenceFactor})`} v={fmtHours(t.referenceHours ?? 0)} />}
            {t.releaseHours > 0 && <Line k={`Release work (${report.slicing?.slices?.length ?? 0} slices)`} v={fmtHours(t.releaseHours)} />}
            <Line k="Expected total (P50)" v={fmtHours(t.p50)} strong />
            <Line k="P80 / P90" v={`${fmtHours(t.p80)} / ${fmtHours(t.p90)}`} />
          </div>
          <div className="mt-4 space-y-1.5 border-t border-line pt-4">
            {report.overheads.map((o: any, i: number) => <div key={i} className="flex gap-2 text-[12px]"><span className="w-10 shrink-0 text-right tabular-nums text-ink-2">{o.percent}%</span><span className="text-ink-3"><span className="text-ink-2">{o.name}</span> — {o.rationale}</span></div>)}
          </div>
          <p className="mt-4 flex gap-2 text-[11.5px] leading-5 text-ink-3"><Info className="mt-0.5 size-3.5 shrink-0" />PERT expected = (best + 4·likely + worst)/6 per item, with best/worst read as P10/P90. Calibration: {t.referenceSource}. The P-values assume {Math.round(t.correlation * 100)}% correlation between items, because overruns tend to move together. Estimators: {t.estimators.join(", ")}.</p>
        </Card>
        <Card className="p-5">
          <div className="text-[13px] font-semibold">Hours by role <span className="font-normal text-ink-3">{t.method === "native" ? "(lead role per module)" : "(incl. overheads)"}</span></div>
          <div className="mt-4 space-y-2.5">
            {roleEntries.map(([role, h]) => (
              <div key={role}>
                <div className="flex justify-between text-[12px]"><span className="text-ink-2">{role}</span><span className="tabular-nums text-ink-3">{fmtHours(h)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-panel-2"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-500" style={{ width: `${(h / maxRole) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {t.byType && <HoursBreakdown t={t} />}

      <div className="flex items-center justify-between">
        <div className="text-[13px] font-semibold">{t.method === "native" ? "Modules" : "Work breakdown"} <span className="font-normal text-ink-3">· {report.items.length} {t.method === "native" ? "modules" : "items"}</span></div>
        <div className="inline-flex rounded-lg border border-line p-0.5 text-[12px]">
          {(["area", "role"] as const).map((g) => <button key={g} onClick={() => setGroupBy(g)} className={cn("rounded-md px-2.5 py-1", groupBy === g ? "bg-panel-2 text-ink" : "text-ink-3")}>By {g}</button>)}
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-[12.5px]">
          <thead className="bg-panel-2 text-left text-ink-3">
            <tr>
              <th className="px-3 py-2.5 font-medium">ID</th><th className="px-3 py-2.5 font-medium">Item</th><th className="px-3 py-2.5 font-medium">{groupBy === "area" ? "Role" : "Area"}</th>
              <th className="px-3 py-2.5 text-right font-medium">Best</th><th className="px-3 py-2.5 text-right font-medium">Likely</th><th className="px-3 py-2.5 text-right font-medium">Worst</th>
              <th className="px-3 py-2.5 text-right font-medium">Expected</th><th className="px-3 py-2.5 text-center font-medium" title="Max/min ratio between independent estimators">Delphi</th>
            </tr>
          </thead>
          {groups.map(([g, items]) => (
            <tbody key={g} className="divide-y divide-line border-t border-line">
              <tr className="bg-panel"><td colSpan={6} className="px-3 py-2 text-[12px] font-semibold text-ink">{g}</td><td className="px-3 py-2 text-right text-[12px] font-semibold tabular-nums">{fmtNum(items.reduce((s, i) => s + i.expected, 0))}h</td><td /></tr>
              {items.map((i: any) => (
                <tr key={i.id} className="align-top hover:bg-panel-2/40">
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-ink-3">{i.id}</td>
                  <td className="px-3 py-2"><div className="flex flex-wrap items-center gap-1.5"><span className="text-ink">{i.title}</span>{i.tier && <Badge tone={i.tier === "mvp" ? "accent" : i.tier === "optional" ? "neutral" : "info"}>{i.tier === "mvp" ? "MVP" : i.tier}</Badge>}{i.aiClass && <Badge title={`AI class ${i.aiClass}`} tone={i.aiClass === "A" ? "ok" : i.aiClass === "C" ? "warn" : "neutral"}>{i.aiClass}</Badge>}{i.workType && <Badge>{t.typeLabels?.[i.workType] ?? i.workType}</Badge>}</div>{i.rationale && <div className="mt-0.5 text-[11.5px] text-ink-3">{i.rationale}</div>}{i.humanBound && i.humanBound !== "none" && <div className="mt-0.5 text-[11.5px] text-warn/90">Human-bound: {i.humanBound}</div>}{i.subtasks?.length > 0 && <details className="mt-1 text-[11.5px] text-ink-3"><summary className="cursor-pointer select-none">{i.subtasks.length} subtasks</summary><ul className="mt-1 space-y-0.5">{i.subtasks.map((x: any, k: number) => <li key={k} className="flex gap-2"><span className={cn("w-3 shrink-0 font-mono", x.kind === "generative" ? "text-ok" : x.kind === "investigative" ? "text-warn" : "text-bad")}>{x.kind[0].toUpperCase()}</span><span className="flex-1">{x.title}{x.risk === "high" && <span className="ml-1.5 rounded bg-bad/15 px-1 text-[10px] font-semibold uppercase text-bad">high risk</span>}</span><span className="tabular-nums">{fmtNum(x.low)}–{fmtNum(x.high)}h</span></li>)}</ul></details>}{i.adjusted && <div className="mt-1"><Badge tone="info">adjusted: {i.adjusted}</Badge></div>}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink-2">{groupBy === "area" ? i.role : i.area}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-3">{fmtNum(i.best)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmtNum(i.likely)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-3">{fmtNum(i.worst)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{(Math.round(i.expected * 10) / 10).toFixed(1)}</td>
                  <td className="px-3 py-2 text-center">{i.spread ? <span title={i.delphi?.map((d: any) => `${d.estimator}: ${d.expected}h`).join("\n")}><Badge tone={i.spread > 2 ? "bad" : i.spread > 1.5 ? "warn" : "ok"}>{i.spread}×</Badge></span> : <span className="text-ink-3">—</span>}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

const Line = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className={cn("flex justify-between", strong && "border-t border-line pt-2.5 font-semibold")}><span className={strong ? "text-ink" : "text-ink-2"}>{k}</span><span className="tabular-nums">{v}</span></div>
);

function RiskMatrix({ risks }: { risks: any[] }) {
  const cell = (l: number, i: number) => risks.filter((r) => r.likelihood === l && r.impact === i);
  const tone = (score: number) => score >= 15 ? "bg-bad/25 border-bad/30" : score >= 8 ? "bg-warn/20 border-warn/30" : "bg-ok/10 border-ok/20";
  return (
    <div className="flex gap-6">
      <div>
        <div className="grid grid-cols-[auto_repeat(5,44px)] gap-1 text-[11px]">
          {[5, 4, 3, 2, 1].map((l) => (
            <Fragment key={l}>
              <div className="flex items-center pr-2 text-ink-3">L{l}</div>
              {[1, 2, 3, 4, 5].map((i) => {
                const c = cell(l, i);
                return <div key={l + "-" + i} title={c.map((r) => r.title).join("\n")} className={cn("grid size-11 place-items-center rounded-lg border font-semibold tabular-nums", tone(l * i), c.length ? "text-ink" : "text-transparent")}>{c.length || "."}</div>;
              })}
            </Fragment>
          ))}
          <div />
          {[1, 2, 3, 4, 5].map((i) => <div key={"i" + i} className="text-center text-ink-3">I{i}</div>)}
        </div>
      </div>
      <p className="max-w-xs self-center text-[12.5px] leading-5 text-ink-3">Likelihood × impact for every risk in the final register. Hover a cell to see the risks in it. Red cells need a mitigation owner before the bid goes out.</p>
    </div>
  );
}
