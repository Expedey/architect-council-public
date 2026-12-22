import { useEffect, useState } from "react";
import { Save, Building, Gauge, DollarSign, Bot, Milestone, ChevronDown, SlidersHorizontal } from "lucide-react";
import { api, type Settings } from "../lib/api";
import { useAsync } from "../lib/live";
import { Page } from "../components/Shell";
import { Button, Card, Input, Label, Select, Textarea, cn } from "../components/ui";

export function SettingsPage() {
  const remote = useAsync(() => api.settings(), []);
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => { if (remote.data) setS(remote.data); }, [remote.data]);
  if (!s) return null;
  const patch = (p: Partial<Settings>) => { setS({ ...s, ...p }); setSaved(false); };
  const save = async () => { setSaving(true); setS(await api.saveSettings(s)); setSaving(false); setSaved(true); };

  return (
    <Page title="Settings" subtitle="What every review knows about your team. Most people only need the first two cards."
      actions={<Button variant="primary" icon={<Save className="size-4" />} loading={saving} onClick={save}>{saved ? "Saved" : "Save changes"}</Button>}>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <CardTitle icon={<Bot className="size-4" />} title="How your team works" />
          <p className="mb-3 text-[12.5px] leading-5 text-ink-3">Every agent reads this. Estimates are in <b className="text-ink-2">piloting hours</b>: the time an engineer spends steering Claude Code (planning, reviewing, testing), not typing code.</p>
          <Textarea rows={12} value={s.workflowProfile} onChange={(e) => patch({ workflowProfile: e.target.value })} className="text-[12.5px]" />
        </Card>
        <Card className="p-6">
          <CardTitle icon={<Building className="size-4" />} title="About your agency" />
          <p className="mb-3 text-[12.5px] leading-5 text-ink-3">Your team, preferred stack, what you don't do and how you usually sell. This is what makes the output yours instead of generic.</p>
          <Textarea rows={12} value={s.houseContext} onChange={(e) => patch({ houseContext: e.target.value })} className="text-[12.5px]"
            placeholder={"Team: 2 senior full-stack (TS/Node/React), 1 mobile (React Native), 1 Python/AI engineer.\nPreferred stack: Next.js, FastAPI, Postgres, AWS.\nWe don't do: native iOS/Android, Kubernetes ops, on-prem.\nClients: mostly US/EU startups and SMBs; fixed price per release."} />
        </Card>
        <Card className="p-6">
          <CardTitle icon={<DollarSign className="size-4" />} title="Rates" />
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <div><Label hint="leave empty to hide cost">Blended hourly rate</Label><Input type="number" min={0} value={s.defaultRate || ""} onChange={(e) => patch({ defaultRate: Number(e.target.value) })} placeholder="45" /></div>
            <div><Label>Currency</Label><Select value={s.currency} onChange={(e) => patch({ currency: e.target.value })} className="h-10 w-full">{["USD", "EUR", "GBP", "PKR", "AED", "CAD", "AUD"].map((c) => <option key={c}>{c}</option>)}</Select></div>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-ink-3">With a rate set, reports show the price next to the hours.</p>
        </Card>
        <Card className="p-6">
          <CardTitle icon={<Milestone className="size-4" />} title="Team size" />
          <div className="grid grid-cols-2 gap-3">
            <div><Label hint="0 = hours only">Engineers on a project</Label><Input type="number" min={0} max={50} value={s.teamSize} onChange={(e) => patch({ teamSize: Number(e.target.value) })} className="h-10 tabular-nums" /></div>
            <div><Label hint="per engineer">Focused hours a week</Label><Input type="number" min={0} max={60} value={s.focusedHoursPerWeek} onChange={(e) => patch({ focusedHoursPerWeek: Number(e.target.value) })} className="h-10 tabular-nums" /></div>
          </div>
          <p className="mt-3 text-[12px] leading-5 text-ink-3">Used to turn hours into calendar weeks for each release.</p>
        </Card>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-panel">
        <button onClick={() => setAdvanced(!advanced)} className="flex w-full items-center gap-2 px-6 py-4 text-left">
          <SlidersHorizontal className="size-4 text-accent" />
          <span className="text-[14px] font-semibold">Advanced</span>
          <span className="text-[12.5px] text-ink-3">release work, estimate maths, speed of a review</span>
          <ChevronDown className={cn("ml-auto size-4 text-ink-3 transition", advanced && "rotate-180")} />
        </button>
        {advanced && (
          <div className="grid gap-6 border-t border-line p-6 lg:grid-cols-3">
            <div>
              <div className="mb-3 text-[13px] font-semibold">Release work per slice</div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label hint="hours">Fixed</Label><Input type="number" min={0} max={80} value={s.releaseFixedHours} onChange={(e) => patch({ releaseFixedHours: Number(e.target.value) })} className="h-9 tabular-nums" /></div>
                <div><Label hint="of build">Extra %</Label><Input type="number" min={0} max={50} value={s.releasePct} onChange={(e) => patch({ releasePct: Number(e.target.value) })} className="h-9 tabular-nums" /></div>
              </div>
              <p className="mt-2 text-[12px] leading-5 text-ink-3">Each live release costs a regression pass, deploy and check, release notes and a feedback review.</p>
              <div className="mt-4"><Label hint={`${Math.round(s.slice1MaxShare * 100)}%`}>Warn when the first release is bigger than</Label>
                <input type="range" min={0.1} max={0.9} step={0.05} value={s.slice1MaxShare} onChange={(e) => patch({ slice1MaxShare: Number(e.target.value) })} className="w-full accent-[var(--accent)]" /></div>
            </div>
            <div>
              <div className="mb-3 text-[13px] font-semibold">Estimate maths</div>
              <Label hint={`${Math.round(s.correlation * 100)}%`}>How much overruns move together</Label>
              <input type="range" min={0} max={0.8} step={0.05} value={s.correlation} onChange={(e) => patch({ correlation: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
              <p className="mt-1 text-[12px] leading-5 text-ink-3">30% is a sensible default: delays usually share causes (same team, same client).</p>
              <div className="mt-4"><Label hint={s.referenceFactor ? `×${s.referenceFactor}` : "auto"}>Calibration factor on totals</Label>
                <input type="range" min={0} max={2} step={0.05} value={s.referenceFactor} onChange={(e) => patch({ referenceFactor: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
                <p className="mt-1 text-[12px] leading-5 text-ink-3">Leave on auto. Once 3+ finished projects are logged on the Calibration page, their actual ÷ estimate ratio corrects every total.</p></div>
            </div>
            <div>
              <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><Gauge className="size-4 text-accent" />Speed of a review</div>
              <Label hint={`${s.concurrency} at once`}>Agents running in parallel</Label>
              <input type="range" min={1} max={6} value={s.concurrency} onChange={(e) => patch({ concurrency: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
              <p className="mt-1 text-[12px] leading-5 text-ink-3">All agents share your Claude subscription's limits. 3 is a good balance.</p>
              <div className="mt-4"><Label hint={s.currency}>AI tooling cost per engineer-month</Label>
                <Input type="number" min={0} value={s.aiToolingPerMonth} onChange={(e) => patch({ aiToolingPerMonth: Number(e.target.value) })} className="h-9" /></div>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}

const CardTitle = ({ icon, title }: { icon: React.ReactNode; title: string }) => (
  <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold"><span className="text-accent">{icon}</span>{title}</div>
);
