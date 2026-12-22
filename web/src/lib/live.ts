import { useEffect, useRef, useState, useCallback } from "react";
import type { Activity, Run } from "./api";

type Listener = (msg: any) => void;
let socket: WebSocket | null = null;
const listeners = new Set<Listener>();
const subscriptions = new Set<string>();
let retry = 0;

function wsUrl() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws/events`;
}
function connect() {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  socket = new WebSocket(wsUrl());
  socket.onopen = () => {
    retry = 0;
    for (const id of subscriptions) socket!.send(JSON.stringify({ type: "subscribe", runId: id }));
    listeners.forEach((l) => l({ type: "_reconnected" }));
  };
  socket.onmessage = (ev) => {
    try { const m = JSON.parse(ev.data); listeners.forEach((l) => l(m)); } catch { /* ignore */ }
  };
  socket.onclose = () => {
    socket = null;
    setTimeout(connect, Math.min(5000, 500 * 2 ** retry++));
  };
}

export function subscribe(runId: string, fn: Listener) {
  subscriptions.add(runId);
  listeners.add(fn);
  connect();
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "subscribe", runId }));
  return () => {
    listeners.delete(fn);
    subscriptions.delete(runId);
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "unsubscribe", runId }));
  };
}

/** Live run state + activity feed for one run. */
export function useLiveRun(runId: string, initial: { run: Run; activity: Activity[] } | null, refetch: () => void) {
  const [run, setRun] = useState<Run | null>(initial?.run ?? null);
  const [feed, setFeed] = useState<Activity[]>(initial?.activity ?? []);
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;
  useEffect(() => { if (initial) { setRun(initial.run); setFeed(initial.activity); } }, [initial]);
  useEffect(() => subscribe(runId, (m) => {
    if (m.type === "run" && m.run?.id === runId) setRun(m.run);
    else if (m.type === "activity" && m.runId === runId) setFeed((f) => [...f.slice(-399), m.item]);
    else if (m.type === "_reconnected") refetchRef.current();
  }), [runId]);
  return { run, feed };
}

/** Re-render every `ms` (for elapsed timers). */
export function useTick(ms = 1000, enabled = true) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms, enabled]);
}

export function useAsync<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    fn().then((d) => { setData(d); setError(null); }).catch((e) => setError(String(e.message ?? e))).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load, setData };
}
