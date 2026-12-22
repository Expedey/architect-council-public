import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Ruler, Save, TrendingUp } from "lucide-react";
import { api, type CalibrationProject } from "../lib/api";
import { useAsync } from "../lib/live";
import { Page } from "../components/Shell";
import { Button, Card, Empty, Input, Stat, cn } from "../components/ui";

const blank = (): CalibrationProject => ({ id: Math.random().toString(36).slice(2, 10), name: "", type: "", stack: "", estimatedHours: 0, actualHours: 0, notes: "" });

export function CalibrationPage() {
  const remote = useAsync(() => api.calibration(), []);
  const [rows, setRows] = useState<CalibrationProject[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (remote.data) setRows(remote.data); }, [remote.data]);

  const valid = rows.filter((r) => r.estimatedHours > 0 && r.actualHours > 0);
  const ratios = valid.map((r) => r.actualHours / r.estimatedHours).sort((a, b) => a - b);
  const median = ratios.length ? ratios[Math.floor(ratios.length / 2)] : null;
  const within = valid.filter((r) => Math.abs(r.actualHours / r.estimatedHours - 1) <= 0.2).length;

  const update = (i: number, patch: Partial<CalibrationProject>) => { setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r))); setDirty(true); };
  const save = async () => { setSaving(true); await api.saveCalibration(rows.filter((r) => r.name.trim())); setSaving(false); setDirty(false); remote.reload(); };
  const byType = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const r of valid) m.set(r.type || "Other", [...(m.get(r.type || "Other") ?? []), r.actualHours / r.estimatedHours]);
    return [...m.entries()];
  }, [valid]);

  return (
    <Page title="Calibration" subtitle="Your agency's past projects: what you estimated and what it actually took. Tick 'AI-built' for projects delivered with AI agents; AI-mode estimates are calibrated only against those."
      actions={<>
        <Button icon={<Plus className="size-4" />} onClick={() => { setRows([...rows, blank()]); setDirty(true); }}>Add project</Button>
        <Button variant="primary" icon={<Save className="size-4" />} disabled={!dirty} loading={saving} onClick={save}>Save</Button>
      </>}>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Projects" value={valid.length} sub="with both numbers" />
        <Stat label="Median actual ÷ estimate" value={median ? `${median.toFixed(2)}×` : "—"} tone={median && median > 1.2 ? "warn" : "accent"} sub={median ? (median > 1 ? `${Math.round((median - 1) * 100)}% typical overrun` : "on or under budget") : "add projects"} />
        <Stat label="Within ±20%" value={valid.length ? `${within}/${valid.length}` : "—"} sub="estimate accuracy" />
        <Stat label="Worst overrun" value={ratios.length ? `${ratios[ratios.length - 1].toFixed(2)}×` : "—"} />
      </div>

      {rows.length === 0 ? (
        <Card><Empty icon={<Ruler className="size-5" />} title="No past projects yet" body="Five to ten finished projects is enough to start. Rough numbers are fine; use the original estimate and the final logged hours." action={<Button variant="primary" onClick={() => { setRows([blank()]); setDirty(true); }}>Add the first one</Button>} /></Card>
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-[13px]">
            <thead className="bg-panel-2 text-left text-[12px] text-ink-3">
              <tr><th className="px-3 py-2.5 font-medium">Project</th><th className="px-3 py-2.5 font-medium">Type</th><th className="px-3 py-2.5 font-medium">Stack</th><th className="w-28 px-3 py-2.5 font-medium">Estimated h</th><th className="w-28 px-3 py-2.5 font-medium">Actual h</th><th className="w-20 px-3 py-2.5 text-right font-medium">Ratio</th><th className="w-16 px-3 py-2.5 text-center font-medium" title="Built mostly with AI coding agents/assistants">AI-built</th><th className="px-3 py-2.5 font-medium">What drove the difference</th><th className="w-10" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => {
                const ratio = r.estimatedHours > 0 && r.actualHours > 0 ? r.actualHours / r.estimatedHours : null;
                return (
                  <tr key={r.id}>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent" value={r.name} placeholder="Client portal v1" onChange={(e) => update(i, { name: e.target.value })} /></td>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent" value={r.type} placeholder="Web app / Mobile / AI" onChange={(e) => update(i, { type: e.target.value })} /></td>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent" value={r.stack} placeholder="Next.js, Postgres" onChange={(e) => update(i, { stack: e.target.value })} /></td>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent tabular-nums" type="number" min={0} value={r.estimatedHours || ""} onChange={(e) => update(i, { estimatedHours: Number(e.target.value) })} /></td>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent tabular-nums" type="number" min={0} value={r.actualHours || ""} onChange={(e) => update(i, { actualHours: Number(e.target.value) })} /></td>
                    <td className={cn("px-3 text-right font-semibold tabular-nums", ratio && ratio > 1.3 ? "text-warn" : ratio && ratio < 0.9 ? "text-info" : "text-ink")}>{ratio ? `${ratio.toFixed(2)}×` : "—"}</td>
                    <td className="text-center"><input type="checkbox" checked={!!r.aiAssisted} onChange={(e) => update(i, { aiAssisted: e.target.checked })} className="size-4 accent-[var(--accent)]" /></td>
                    <td className="p-1.5"><Input className="h-9 border-transparent bg-transparent" value={r.notes ?? ""} placeholder="Integration delays, scope creep…" onChange={(e) => update(i, { notes: e.target.value })} /></td>
                    <td className="pr-2"><button onClick={() => { setRows(rows.filter((_, j) => j !== i)); setDirty(true); }} className="rounded p-1.5 text-ink-3 hover:bg-panel-2 hover:text-bad"><Trash2 className="size-3.5" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {byType.length > 1 && (
        <Card className="mt-6 p-5">
          <div className="flex items-center gap-2 text-[13px] font-semibold"><TrendingUp className="size-4 text-accent" />Overrun by project type</div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {byType.map(([type, rs]) => { const m = rs.sort((a, b) => a - b)[Math.floor(rs.length / 2)]; return (
              <div key={type} className="rounded-xl border border-line p-3"><div className="text-[12px] text-ink-3">{type} · {rs.length}</div><div className="mt-1 text-lg font-semibold tabular-nums">{m.toFixed(2)}×</div></div>
            ); })}
          </div>
        </Card>
      )}
    </Page>
  );
}
