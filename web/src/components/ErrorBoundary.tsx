import { Component, type ReactNode } from "react";

/** Catches a crash in one page so the app shows what went wrong instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  componentDidCatch(error: Error) { console.error("Page crashed:", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto mt-16 max-w-xl rounded-2xl border border-bad/30 bg-bad/5 p-6 text-[13.5px]">
        <div className="text-[15px] font-semibold text-bad">This page hit an error</div>
        <p className="mt-2 text-ink-2">{this.state.error.message}</p>
        <p className="mt-3 text-ink-3">If the app was just updated, reload the page. If the server was updated too, restart it with <code>./start.sh</code>.</p>
        <button onClick={() => location.reload()} className="mt-4 rounded-lg border border-line px-3 py-1.5 text-[12.5px] font-medium hover:bg-panel-2">Reload</button>
      </div>
    );
  }
}
