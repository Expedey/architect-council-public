import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { UploadCloud, FileText, X, Zap, Layers, Check, MonitorSmartphone, Plug, BrainCircuit, AlertTriangle } from "lucide-react";
import { api } from "../lib/api";
import { Page } from "../components/Shell";
import { Button, Card, Input, Label, Textarea, cn } from "../components/ui";
import { useConnection } from "../components/Connection";

const ACCEPT = ".pdf,.md,.markdown,.txt,.docx,.png,.jpg,.jpeg,.webp,.csv,.json,.yaml,.yml";
const OPTIONAL = [
  { key: "frontend-mobile-lead", label: "Frontend & mobile", icon: MonitorSmartphone },
  { key: "integration-lead", label: "Integrations", icon: Plug },
  { key: "ai-ml-lead", label: "AI / ML", icon: BrainCircuit },
];

export function NewReview() {
  const nav = useNavigate();
  const { status, openPanel } = useConnection();
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<"full" | "quick">("full");
  const [forced, setForced] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = useCallback((list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list).filter((f) => !prev.some((p) => p.name === f.name && p.size === f.size))]);
  }, []);

  const submit = async () => {
    setError(null);
    if (!status?.loggedIn) return openPanel();
    if (!files.length && !notes.trim()) return setError("Add at least one scope document or describe the idea in the notes.");
    setBusy(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      fd.append("title", title);
      fd.append("notes", notes);
      fd.append("mode", mode);
      fd.append("specialists", forced.join(","));
      const run = await api.createRun(fd);
      nav(`/runs/${run.id}`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Page title="New review" subtitle="Give the council everything you have: scope docs, call notes, the client's emails, screenshots.">
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="p-6">
            <Label hint="optional — the analyst will name it">Project name</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Field-service booking platform for Acme" />

            <div className="mt-6">
              <Label hint="PDF, DOCX, Markdown, text, images">Scope documents</Label>
              <div
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
                onClick={() => input.current?.click()}
                className={cn("flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                  drag ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong hover:bg-panel-2/50")}>
                <div className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/10 text-accent"><UploadCloud className="size-5" /></div>
                <p className="mt-3 text-[14px] font-medium">Drop files here or <span className="text-accent">browse</span></p>
                <p className="mt-1 text-[12px] text-ink-3">Up to 20 files, 40 MB each. Word files are converted to text.</p>
                <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
              </div>
              {files.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {files.map((f, i) => (
                    <li key={f.name + i} className="flex items-center gap-3 rounded-lg border border-line bg-panel-2/50 px-3 py-2">
                      <FileText className="size-4 text-ink-3" />
                      <span className="flex-1 truncate text-[13px]">{f.name}</span>
                      <span className="text-[12px] tabular-nums text-ink-3">{(f.size / 1024).toFixed(0)} KB</span>
                      <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="rounded p-1 text-ink-3 hover:bg-panel hover:text-ink"><X className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6">
              <Label hint="the more context the better">Notes, constraints and anything you already know</Label>
              <Textarea rows={7} value={notes} onChange={(e) => setNotes(e.target.value)}
                placeholder={"Budget, deadline, the client's stack, who supplies designs, what was said on the call…\nOr describe the idea here if you don't have a document yet."} />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="text-[13px] font-semibold">Panel size</div>
            <div className="mt-3 space-y-2">
              <ModeOption active={mode === "full"} onClick={() => setMode("full")} icon={<Layers className="size-4" />} title="Full panel" meta="≈ 17 agents · 45–75 min"
                body="Every core specialist plus a contrarian architect, three independent estimators and reconciliation. The chair and red team run on Fable. Use it for real proposals." />
              <ModeOption active={mode === "quick"} onClick={() => setMode("quick")} icon={<Zap className="size-4" />} title="Quick read" meta="≈ 11 agents · 25–40 min"
                body="Two architects, data and backend leads (plus any needed specialists), one estimator, red team and chair, all on Opus. Good for first numbers." />
            </div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] font-semibold">Extra specialists</div>
            <p className="mt-1 text-[12px] text-ink-3">The analyst adds these when the scope needs them. Force them on here.</p>
            <div className="mt-3 space-y-1.5">
              {OPTIONAL.map((o) => {
                const on = forced.includes(o.key);
                return (
                  <button key={o.key} onClick={() => setForced(on ? forced.filter((x) => x !== o.key) : [...forced, o.key])}
                    className={cn("flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[13px] transition", on ? "border-accent/40 bg-accent-soft text-ink" : "border-line text-ink-2 hover:bg-panel-2")}>
                    <o.icon className="size-4" />
                    <span className="flex-1">{o.label}</span>
                    <span className={cn("grid size-4 place-items-center rounded border", on ? "border-accent bg-accent text-white" : "border-line-strong")}>{on && <Check className="size-3" />}</span>
                  </button>
                );
              })}
            </div>
          </Card>
          {error && <div className="flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/5 p-3 text-[13px] text-bad"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</div>}
          <Button variant="primary" size="lg" className="w-full" loading={busy} onClick={submit}>
            {status?.loggedIn ? "Convene the council" : "Connect Claude Code first"}
          </Button>
          <p className="text-center text-[11.5px] text-ink-3">Runs on your subscription. You can leave this page; progress is saved.</p>
        </div>
      </div>
    </Page>
  );
}

function ModeOption({ active, onClick, icon, title, meta, body }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; meta: string; body: string }) {
  return (
    <button onClick={onClick} className={cn("w-full rounded-xl border p-3.5 text-left transition", active ? "ring-gradient" : "border-line hover:border-line-strong")}>
      <div className="flex items-center gap-2">
        <span className={cn("grid size-7 place-items-center rounded-lg", active ? "bg-accent text-white" : "bg-panel-2 text-ink-2")}>{icon}</span>
        <span className="text-[13.5px] font-semibold">{title}</span>
        <span className="ml-auto text-[11px] text-ink-3">{meta}</span>
      </div>
      <p className="mt-2 text-[12px] leading-5 text-ink-3">{body}</p>
    </button>
  );
}
