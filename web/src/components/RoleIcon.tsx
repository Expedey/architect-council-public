import {
  FileSearch, Building2, Database, ShieldCheck, ServerCog, Braces, MonitorSmartphone, Plug, BrainCircuit,
  FlaskConical, ListChecks, Calculator, Gauge, ScanSearch, Swords, Crown, Scale, User, PenLine, Milestone, type LucideIcon,
} from "lucide-react";
import { cn } from "./ui";

const MAP: Record<string, LucideIcon> = {
  FileSearch, Building2, Database, ShieldCheck, ServerCog, Braces, MonitorSmartphone, Plug, BrainCircuit,
  FlaskConical, ListChecks, Calculator, Gauge, ScanSearch, Swords, Crown, Scale, User, PenLine, Milestone,
};

const HUES: Record<string, string> = {
  intake: "from-sky-500/20 to-sky-500/5 text-sky-400",
  specialist: "from-indigo-500/20 to-violet-500/5 text-violet-400",
  specialists: "from-indigo-500/20 to-violet-500/5 text-violet-400",
  consolidation: "from-teal-500/20 to-teal-500/5 text-teal-400",
  estimation: "from-amber-500/20 to-amber-500/5 text-amber-400",
  reconcile: "from-teal-500/20 to-teal-500/5 text-teal-400",
  slicing: "from-emerald-500/20 to-emerald-500/5 text-emerald-400",
  redteam: "from-rose-500/20 to-rose-500/5 text-rose-400",
  synthesis: "from-fuchsia-500/20 to-fuchsia-500/5 text-fuchsia-400",
};

export function RoleIcon({ icon, phase, size = "md" }: { icon: string; phase?: string; size?: "sm" | "md" | "lg" }) {
  const I = MAP[icon] ?? User;
  return (
    <span className={cn(
      "grid shrink-0 place-items-center rounded-xl bg-gradient-to-br border border-white/5",
      HUES[phase ?? ""] ?? "from-ink-3/20 to-transparent text-ink-2",
      size === "sm" && "size-7 rounded-lg", size === "md" && "size-9", size === "lg" && "size-11",
    )}>
      <I className={cn(size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-[18px]")} strokeWidth={1.8} />
    </span>
  );
}
