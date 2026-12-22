import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, FileText, MessagesSquare, Users2, Calculator, Swords, Crown, Sparkles, Ruler } from "lucide-react";
import { api } from "../lib/api";
import { useAsync } from "../lib/live";
import { Page } from "../components/Shell";
import { Button, Card, Empty, SectionTitle } from "../components/ui";
import { RunCard } from "../components/RunCard";
import { useConnection } from "../components/Connection";
import { planLabel } from "../lib/format";

const FLOW = [
  { icon: FileText, title: "Intake", body: "Requirements, NFRs and ambiguities pulled from your scope" },
  { icon: MessagesSquare, title: "Clarify", body: "Only questions that move the estimate, each with a default" },
  { icon: Users2, title: "Specialists", body: "Architect, data, security, SRE, leads and QA in parallel" },
  { icon: Calculator, title: "Delphi estimate", body: "Independent estimators, then a reconciliation" },
  { icon: Swords, title: "Red team", body: "Pre-mortem, blockers, optimism and missing work" },
  { icon: Crown, title: "Chair", body: "Settles conflicts and writes the final guideline" },
];

export function Home() {
  const nav = useNavigate();
  const { status } = useConnection();
  const runs = useAsync(() => api.runs(), []);
  const calibration = useAsync(() => api.calibration(), []);
  const council = useAsync(() => api.council(), []);
  const recent = (runs.data ?? []).slice(0, 6);

  return (
    <Page title={<>Good to see you. <span className="text-gradient">Let's scope something.</span></>}
      subtitle={status?.loggedIn ? `Running on your Claude Code ${planLabel(status.planTier, status.subscriptionType)} subscription` : "Connect Claude Code to start"}>
      <Card className="relative overflow-hidden p-0">
        <div className="absolute -right-24 -top-24 size-72 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 size-72 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative grid gap-8 p-8 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent"><Sparkles className="size-3.5" />{council.data ? `${council.data.roles.length} senior roles · ${council.data.skills.length} knowledge packs` : "Senior review panel"}</div>
            <h2 className="mt-4 text-[22px] font-semibold leading-snug tracking-tight">Drop in a scope document. Get a technical guideline, an hourly estimate and the blockers, from a panel that argues before it agrees.</h2>
            <p className="mt-3 text-[14px] leading-6 text-ink-3">Each role is a separate Claude Code agent with its own model, method and checklists. Estimates come from independent estimators reconciled Wideband Delphi style, then attacked by a red team.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" size="lg" onClick={() => nav("/new")}>Start a review <ArrowRight className="size-4" /></Button>
              <Button size="lg" variant="ghost" onClick={() => nav("/council")}>Meet the council</Button>
            </div>
          </div>
          <ol className="relative grid grid-cols-2 gap-3">
            {FLOW.map((f, i) => (
              <li key={f.title} className="rounded-xl border border-line bg-panel-2/60 p-3.5">
                <div className="flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-md bg-panel text-[11px] font-semibold text-ink-3 border border-line">{i + 1}</span>
                  <f.icon className="size-4 text-accent" strokeWidth={1.9} />
                  <span className="text-[13px] font-semibold">{f.title}</span>
                </div>
                <p className="mt-1.5 text-[12px] leading-5 text-ink-3">{f.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </Card>

      {calibration.data && calibration.data.length === 0 && (
        <Link to="/calibration" className="mt-4 flex items-center gap-3 rounded-2xl border border-warn/25 bg-warn/5 px-5 py-3.5 text-[13px] transition hover:bg-warn/10">
          <Ruler className="size-4 text-warn" />
          <span className="flex-1"><span className="font-semibold text-ink">Calibrate the estimators.</span> <span className="text-ink-2">Add a few past projects with estimated vs actual hours. It's the single biggest accuracy boost.</span></span>
          <ArrowRight className="size-4 text-ink-3" />
        </Link>
      )}

      <div className="mt-10">
        <SectionTitle title="Recent reviews" subtitle="Everything stays on this machine" right={runs.data && runs.data.length > 6 && <Link to="/reviews" className="text-[13px] text-accent">View all</Link>} />
        {runs.loading && !runs.data ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-[150px] animate-pulse rounded-2xl border border-line bg-panel" />)}</div>
        ) : recent.length ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{recent.map((r) => <RunCard key={r.id} run={r} />)}</div>
        ) : (
          <Card><Empty icon={<FileText className="size-5" />} title="No reviews yet" body="A quick read takes about 25–40 minutes; the full panel 45–75. You can close the tab. It keeps running and saves progress." action={<Button variant="primary" onClick={() => nav("/new")}>Start a review</Button>} /></Card>
        )}
      </div>
    </Page>
  );
}
