import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "./ErrorBoundary";
import { LayoutGrid, Plus, Users2, Ruler, Settings2, Moon, Sun, History, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ConnectionPill } from "./Connection";
import { Button, cn, Kbd } from "./ui";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutGrid, end: true },
  { to: "/reviews", label: "Reviews", icon: History },
  { to: "/council", label: "The council", icon: Users2 },
  { to: "/calibration", label: "Calibration", icon: Ruler },
  { to: "/settings", label: "Settings", icon: Settings2 },
];

export function Shell() {
  const location = useLocation();
  const nav = useNavigate();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [location.pathname]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("ac-theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); nav("/new"); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [nav]);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <div className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-4 lg:hidden">
        <button onClick={() => setMenu(true)} className="rounded-md p-1.5 text-ink-2 hover:bg-panel-2" aria-label="Open menu"><Menu className="size-5" /></button>
        <img src="/logo.svg" alt="" className="size-7" />
        <span className="text-[14px] font-semibold tracking-tight">Architect Council</span>
        <Button variant="primary" size="sm" className="ml-auto" onClick={() => nav("/new")}><Plus className="size-4" />New</Button>
      </div>
      {menu && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setMenu(false)} />}
      <aside className={cn("no-print w-[248px] shrink-0 flex-col border-r border-line bg-panel lg:flex lg:static",
        menu ? "fixed inset-y-0 left-0 z-50 flex shadow-2xl" : "hidden")}>
        <button onClick={() => setMenu(false)} className="absolute right-3 top-5 rounded-md p-1.5 text-ink-3 hover:bg-panel-2 lg:hidden" aria-label="Close menu"><X className="size-4" /></button>
        <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
          <img src="/logo.svg" alt="" className="size-8" />
          <div className="leading-tight">
            <div className="text-[14px] font-semibold tracking-tight">Architect Council</div>
            <div className="text-[11.5px] text-ink-3">Senior review panel</div>
          </div>
        </div>
        <div className="px-3">
          <Button variant="primary" className="w-full justify-between" onClick={() => nav("/new")}>
            <span className="flex items-center gap-2"><Plus className="size-4" />New review</span>
            <span className="text-[11px] opacity-70">⌘K</span>
          </Button>
        </div>
        <nav className="mt-4 flex-1 space-y-0.5 px-3">
          {NAV.map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                isActive ? "bg-panel-2 text-ink border border-line" : "text-ink-2 hover:text-ink hover:bg-panel-2/60 border border-transparent")}>
              <I className="size-4" strokeWidth={1.9} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 p-3">
          <ConnectionPill />
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] text-ink-3">localhost · subscription</span>
            <button onClick={() => setDark((d) => !d)} className="rounded-md p-1.5 text-ink-3 hover:bg-panel-2 hover:text-ink" title="Toggle theme">
              {dark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>
          </div>
        </div>
      </aside>
      <main className="relative min-w-0 flex-1 overflow-y-auto">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-grid opacity-60" />
        <div className="relative"><ErrorBoundary resetKey={location.pathname}><Outlet /></ErrorBoundary></div>
      </main>
    </div>
  );
}

export function Page({ title, subtitle, actions, children, wide }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto px-4 py-6 sm:px-8 sm:py-8", wide ? "max-w-[1400px]" : "max-w-[1120px]")}>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight sm:text-[26px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[14px] text-ink-3">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
export { Kbd };
