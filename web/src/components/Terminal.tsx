import { useEffect, useRef } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

/** A real terminal attached to the local `claude` CLI through the server's pseudo-terminal. */
export function Terminal({ command, onExit }: { command: "login" | "status" | "doctor"; onExit?: (code: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  useEffect(() => {
    const dark = document.documentElement.classList.contains("dark");
    const term = new XTerm({
      fontFamily: '"JetBrains Mono", "SF Mono", Menlo, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      cursorBlink: true,
      convertEol: false,
      theme: dark
        ? { background: "#0d0e14", foreground: "#e6e6ef", cursor: "#a78bfa", selectionBackground: "#3b2f63", black: "#1b1d27", brightBlack: "#5b5e72" }
        : { background: "#fbfbfd", foreground: "#1c1c24", cursor: "#7c3aed", selectionBackground: "#e4d9fd" },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current!);
    fit.fit();
    term.focus();

    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws/terminal?cmd=${command}`);
    ws.onopen = () => ws.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === "output") term.write(m.data);
      if (m.type === "exit") {
        term.write(`\r\n\x1b[2m[process exited with code ${m.code}]\x1b[0m\r\n`);
        exitRef.current?.(m.code);
      }
    };
    ws.onclose = () => term.options.cursorBlink = false;
    const sub = term.onData((d) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ type: "input", data: d })));
    const ro = new ResizeObserver(() => {
      try { fit.fit(); } catch { /* ignore */ }
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
    });
    ro.observe(host.current!);
    return () => { ro.disconnect(); sub.dispose(); ws.close(); term.dispose(); };
  }, [command]);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[#fbfbfd] dark:bg-[#0d0e14]">
      <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-2 font-mono text-[11.5px] text-ink-3">claude {command === "login" ? "auth login" : command === "status" ? "auth status" : "doctor"}</span>
      </div>
      <div ref={host} className="h-[360px]" />
    </div>
  );
}
