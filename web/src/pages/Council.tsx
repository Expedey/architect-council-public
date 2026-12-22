import { useEffect, useMemo, useState } from "react";
import { BookOpen, RotateCcw, Settings2, Save, Cpu, Gauge } from "lucide-react";
import { api, type Role, type RoleOverride, type Settings } from "../lib/api";
import { useAsync } from "../lib/live";
import { Page } from "../components/Shell";
import { Badge, Button, Card, Drawer, Label, Select, SectionTitle, Textarea, cn } from "../components/ui";
import { RoleIcon } from "../components/RoleIcon";

const PHASE_LABEL: Record<string, string> = { intake: "Intake", specialist: "Specialist", consolidation: "Module plan & reconciliation", estimation: "Delphi estimator", slicing: "Product & release slicing", redteam: "Red team", synthesis: "Chair & editors" };
const MODELS = [
  { v: "fable", label: "Fable · deepest reasoning" },
  { v: "opus", label: "Opus · strong, efficient" },
  { v: "sonnet", label: "Sonnet · fast, lighter use" },
  { v: "haiku", label: "Haiku · fastest" },
];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const modelName = (v: string) => MODELS.find((m) => m.v === v)?.label.split(" · ")[0] ?? v;

export function CouncilPage() {
  const council = useAsync(() => api.council(), []);
  const settings = useAsync(() => api.settings(), []);
  const [editing, setEditing] = useState<string | null>(null);

  const saveOverride = async (role: Role, next: RoleOverride | null) => {
    if (!settings.data) return;
    const overrides = { ...settings.data.roleOverrides };
    if (next === null) delete overrides[role.name];
    else overrides[role.name] = next;
    const s = await api.saveSettings({ roleOverrides: overrides });
    settings.setData(s as Settings);
  };

  const roles = council.data?.roles ?? [];
  const phases = ["intake", "specialist", "consolidation", "estimation", "slicing", "redteam", "synthesis"];
  const current = roles.find((r) => r.name === editing) ?? null;

  return (
    <Page title="The council" subtitle="Each role is a separate Claude Code agent with its own prompt, model, effort and knowledge packs. Open a role's settings to tune it. Changes apply to new reviews.">
      <div className="space-y-8">
        {phases.map((ph) => {
          const list = roles.filter((r) => r.phase === ph);
          if (!list.length) return null;
          return (
            <section key={ph}>
              <SectionTitle title={PHASE_LABEL[ph] ?? ph} />
              <div className="grid gap-3 lg:grid-cols-2">
                {list.map((r) => {
                  const o = settings.data?.roleOverrides[r.name];
                  const model = o?.model ?? r.model;
                  const effort = o?.effort ?? r.effort;
                  const skills = o?.skills ? ["council-standards", ...o.skills] : r.skills;
                  return (
                    <Card key={r.name} className="flex flex-col p-5">
                      <div className="flex items-start gap-3.5">
                        <RoleIcon icon={r.icon} phase={ph === "specialist" ? "specialists" : ph} size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[14.5px] font-semibold">{r.title}</h3>
                            {r.optional && <Badge tone="info">added when needed</Badge>}
                            {o?.prompt && <Badge tone="accent">prompt edited</Badge>}
                            {(o?.model || o?.effort || o?.skills) && <Badge tone="accent">tuned</Badge>}
                          </div>
                          <p className="mt-1 text-[12.5px] leading-5 text-ink-3">{r.description}</p>
                          <div className="mt-3 flex flex-wrap gap-1.5">{skills.filter((s) => s !== "council-standards").map((s) => <Badge key={s}><BookOpen className="size-3" />{s}</Badge>)}</div>
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[12px] text-ink-3">
                        <span className="inline-flex items-center gap-1"><Cpu className="size-3.5" />{modelName(model)}</span>
                        <span className="inline-flex items-center gap-1"><Gauge className="size-3.5" />effort {effort}</span>
                        <button onClick={() => setEditing(r.name)} title={`Settings for ${r.title}`} aria-label={`Settings for ${r.title}`}
                          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-medium text-ink-2 transition hover:border-accent/50 hover:text-ink">
                          <Settings2 className="size-3.5" />Settings
                        </button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}

        <section>
          <SectionTitle title="Knowledge packs" subtitle="Method and checklists loaded into the roles. Choose which packs each role loads in its settings; edit the pack files in council/skills/." />
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {council.data?.skills.map((s) => (
              <Card key={s.name} className="p-4">
                <div className="flex items-center gap-2"><BookOpen className="size-4 text-accent" /><span className="font-mono text-[12.5px] font-semibold">{s.name}</span><span className="ml-auto text-[11px] text-ink-3">{(s.chars / 1000).toFixed(1)}k chars</span></div>
                <p className="mt-2 text-[12.5px] leading-5 text-ink-3">{s.description}</p>
              </Card>
            ))}
          </div>
        </section>
      </div>
      <RoleSettings role={current} override={current ? settings.data?.roleOverrides[current.name] : undefined} allSkills={council.data?.skills ?? []}
        onClose={() => setEditing(null)} onSave={saveOverride} />
    </Page>
  );
}

function RoleSettings({ role, override, allSkills, onClose, onSave }: {
  role: Role | null; override?: RoleOverride; allSkills: { name: string; description: string }[];
  onClose: () => void; onSave: (role: Role, next: RoleOverride | null) => Promise<void>;
}) {
  const [model, setModel] = useState("");
  const [effort, setEffort] = useState("");
  const [prompt, setPrompt] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!role) return;
    setModel(override?.model ?? role.model);
    setEffort(override?.effort ?? role.effort);
    setPrompt(override?.prompt ?? role.body ?? "");
    setSkills((override?.skills ?? role.skills).filter((s) => s !== "council-standards"));
    setSaved(false);
  }, [role?.name, override]);

  const defaults = useMemo(() => role ? { skills: role.skills.filter((s) => s !== "council-standards") } : { skills: [] as string[] }, [role]);
  if (!role) return <Drawer open={false} onClose={onClose} title="">{null}</Drawer>;
  const body = role.body ?? "";

  const sameSkills = skills.length === defaults.skills.length && skills.every((s) => defaults.skills.includes(s));
  const next: RoleOverride = {
    ...(model !== role.model ? { model } : {}),
    ...(effort !== role.effort ? { effort } : {}),
    ...(prompt.trim() && prompt.trim() !== body.trim() ? { prompt } : {}),
    ...(!sameSkills ? { skills } : {}),
  };
  const dirty = JSON.stringify(next) !== JSON.stringify(override ?? {});
  const save = async () => { setSaving(true); await onSave(role, Object.keys(next).length ? next : null); setSaving(false); setSaved(true); };
  const reset = async () => { setSaving(true); await onSave(role, null); setSaving(false); setSaved(true); };
  const toggle = (k: string) => { setSkills((cur) => cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]); setSaved(false); };

  return (
    <Drawer open onClose={onClose} title={`${role.title} · settings`} subtitle={role.description}
      right={<div className="flex items-center gap-2">
        {override && <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={reset} disabled={saving}>Reset to default</Button>}
        <Button variant="primary" size="sm" icon={<Save className="size-3.5" />} loading={saving} disabled={!dirty && !saved} onClick={save}>{saved && !dirty ? "Saved" : "Save"}</Button>
      </div>}>
      <div className="space-y-6 overflow-x-hidden px-6 py-5">
        <div className="grid grid-cols-2 gap-3">
          <div><Label hint={`default ${modelName(role.model)}`}>Model</Label>
            <Select value={model} onChange={(e) => { setModel(e.target.value); setSaved(false); }} className="h-10 w-full">
              {MODELS.map((m) => <option key={m.v} value={m.v}>{m.label}{m.v === role.model ? " (default)" : ""}</option>)}
            </Select></div>
          <div><Label hint={`default ${role.effort}`}>Effort</Label>
            <Select value={effort} onChange={(e) => { setEffort(e.target.value); setSaved(false); }} className="h-10 w-full">
              {EFFORTS.map((x) => <option key={x} value={x}>{x}{x === role.effort ? " (default)" : ""}</option>)}
            </Select></div>
        </div>

        <div>
          <Label hint={prompt.trim() !== body.trim() ? <span className="text-accent">edited</span> : "default"}>Role prompt</Label>
          <Textarea rows={18} value={prompt} placeholder="Loading the role's prompt…" onChange={(e) => { setPrompt(e.target.value); setSaved(false); }} className="font-mono text-[12px] leading-5" spellCheck={false} />
          <div className="mt-1.5 flex items-start justify-between gap-4 text-[11.5px] leading-4 text-ink-3">
            <span>Who this agent is and how it works. The council standards, the knowledge packs below and each step's task instructions are added automatically.</span>
            {prompt.trim() !== body.trim() && <button onClick={() => { setPrompt(body); setSaved(false); }} className="inline-flex shrink-0 items-center gap-1 hover:text-ink"><RotateCcw className="size-3" />Restore default prompt</button>}
          </div>
        </div>

        <div>
          <Label hint={`${skills.length} loaded · council-standards always on`}>Knowledge packs</Label>
          <div className="space-y-1.5">
            {allSkills.filter((k) => k.name !== "council-standards").map((k) => (
              <label key={k.name} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition", skills.includes(k.name) ? "border-accent/40 bg-accent/5" : "border-line hover:bg-panel-2")}>
                <input type="checkbox" checked={skills.includes(k.name)} onChange={() => toggle(k.name)} className="mt-1 accent-[var(--accent)]" />
                <span className="min-w-0 flex-1 break-words"><span className="font-mono text-[12px] font-semibold text-ink">{k.name}</span>{defaults.skills.includes(k.name) && <span className="ml-2 text-[11px] text-ink-3">default</span>}<span className="mt-0.5 block text-[11.5px] leading-4 text-ink-3 line-clamp-2">{k.description}</span></span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
