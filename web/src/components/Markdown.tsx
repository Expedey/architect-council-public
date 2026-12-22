import { memo, useEffect, useId, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

let mermaidPromise: Promise<any> | null = null;
function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((m) => {
      const dark = document.documentElement.classList.contains("dark");
      m.default.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: dark ? "dark" : "neutral",
        fontFamily: "Inter, ui-sans-serif, system-ui",
        themeVariables: dark
          ? { background: "transparent", primaryColor: "#1d1730", primaryBorderColor: "#7c3aed", primaryTextColor: "#ececf3", lineColor: "#6c6f82", secondaryColor: "#171923", tertiaryColor: "#111219" }
          : { primaryColor: "#f1eafe", primaryBorderColor: "#7c3aed", lineColor: "#8a8a9a" },
      });
      return m.default;
    });
  }
  return mermaidPromise;
}

function Mermaid({ code }: { code: string }) {
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((m) => m.render(id, code))
      .then(({ svg }: { svg: string }) => { if (!cancelled && ref.current) { ref.current.innerHTML = svg; setError(null); } })
      .catch((e: any) => { if (!cancelled) setError(String(e?.message ?? e).split("\n")[0]); document.getElementById("d" + id)?.remove(); });
    return () => { cancelled = true; };
  }, [code, id]);
  if (error) {
    return (
      <div className="my-4 rounded-xl border border-line bg-panel-2">
        <div className="border-b border-line px-4 py-2 text-[12px] text-ink-3">Diagram couldn't render. Showing its source.</div>
        <pre className="!m-0 !border-0 overflow-x-auto p-4 text-[12px]"><code>{code}</code></pre>
      </div>
    );
  }
  return <div ref={ref} className="my-5 flex justify-center overflow-x-auto rounded-xl border border-line bg-panel-2/50 p-4 [&_svg]:max-w-full [&_svg]:h-auto" />;
}

export const Markdown = memo(function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={"prose-council " + (className ?? "")}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const lang = /language-(\w+)/.exec(className || "")?.[1];
            const text = String(children).replace(/\n$/, "");
            if (lang === "mermaid") return <Mermaid code={text} />;
            return <code className={className} {...props}>{children}</code>;
          },
          pre({ children }) {
            const child: any = Array.isArray(children) ? children[0] : children;
            if (child?.props?.className?.includes("language-mermaid")) return <>{children}</>;
            return <pre>{children}</pre>;
          },
          a({ href, children }) { return <a href={href} target="_blank" rel="noreferrer">{children}</a>; },
          table({ children }) { return <div className="overflow-x-auto"><table>{children}</table></div>; },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});
