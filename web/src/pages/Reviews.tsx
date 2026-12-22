import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, FileText, Plus } from "lucide-react";
import { api } from "../lib/api";
import { useAsync } from "../lib/live";
import { Page } from "../components/Shell";
import { Button, Card, Empty, Input, Tabs } from "../components/ui";
import { RunCard } from "../components/RunCard";

export function Reviews() {
  const nav = useNavigate();
  const runs = useAsync(() => api.runs(), []);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const list = useMemo(() => (runs.data ?? []).filter((r) =>
    (filter === "all" || (filter === "done" ? r.status === "done" : r.status !== "done")) &&
    (!q || r.title.toLowerCase().includes(q.toLowerCase()))), [runs.data, q, filter]);

  return (
    <Page title="Reviews" subtitle="Every scope the council has looked at" actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => nav("/new")}>New review</Button>}>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reviews" className="pl-9" />
        </div>
        <Tabs value={filter} onChange={setFilter} items={[
          { value: "all", label: "All", count: runs.data?.length },
          { value: "active", label: "In progress", count: runs.data?.filter((r) => r.status !== "done").length },
          { value: "done", label: "Complete", count: runs.data?.filter((r) => r.status === "done").length },
        ]} />
      </div>
      {list.length ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{list.map((r) => <RunCard key={r.id} run={r} />)}</div>
      ) : (
        <Card><Empty icon={<FileText className="size-5" />} title={runs.loading ? "Loading…" : "Nothing here yet"} /></Card>
      )}
    </Page>
  );
}
