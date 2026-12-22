import { useState } from "react";
import { MessageSquareQuote, Lock, Sparkles } from "lucide-react";
import { api, type Run } from "../lib/api";
import { Badge, Button, Card, Textarea, cn } from "./ui";

export function QuestionsPanel({ run, intake, onDone }: { run: Run; intake: any; onDone: () => void }) {
  const qs: any[] = intake?.questions ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const answered = Object.values(answers).filter((v) => v.trim()).length;
  const submit = async () => { setBusy(true); try { await api.answer(run.id, answers); onDone(); } finally { setBusy(false); } };

  return (
    <Card className="ring-gradient overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line bg-gradient-to-r from-indigo-500/10 to-cyan-500/5 px-6 py-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-white"><MessageSquareQuote className="size-5" /></span>
          <div>
            <h3 className="text-[16px] font-semibold">The analyst has {qs.length} question{qs.length === 1 ? "" : "s"} before the specialists start</h3>
            <p className="mt-0.5 text-[13px] text-ink-3">Answer what you can. Anything you skip uses the default shown, and is listed as an assumption in the final guideline.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={submit} loading={busy} variant="ghost">Use all defaults</Button>
          <Button onClick={submit} loading={busy} variant="primary">Continue with {answered} answer{answered === 1 ? "" : "s"}</Button>
        </div>
      </div>
      {intake?.project_summary && <div className="border-b border-line px-6 py-4 text-[13.5px] leading-6 text-ink-2"><span className="mr-2 inline-flex items-center gap-1 text-[12px] font-semibold text-accent"><Sparkles className="size-3.5" />Understood as</span>{intake.project_summary}</div>}
      <ol className="divide-y divide-line">
        {qs.map((q) => (
          <li key={q.id} className="grid gap-4 px-6 py-5 lg:grid-cols-[1fr_420px]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] text-ink-3">{q.id}</span>
                {q.blocking && <Badge tone="warn"><Lock className="size-3" />Blocking</Badge>}
                <Badge>{q.owner_role}</Badge>
              </div>
              <p className="mt-2 text-[14.5px] font-medium leading-6">{q.question}</p>
              <p className="mt-1.5 text-[12.5px] leading-5 text-ink-3"><span className="text-ink-2">Why it matters:</span> {q.why_it_matters}</p>
            </div>
            <div>
              <Textarea rows={3} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Your answer (optional)" className={cn(answers[q.id]?.trim() && "border-ok/40")} />
              <p className="mt-1.5 text-[12px] leading-5 text-ink-3"><span className="font-medium text-ink-2">Default if skipped:</span> {q.default_assumption}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
