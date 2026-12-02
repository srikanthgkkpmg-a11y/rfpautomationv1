import type { ReactNode } from "react";

type StructuredData = Record<string, unknown>;

function formatLabel(key: string) {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function renderPrimitive(value: string | number | boolean) {
  const text = String(value);
  const isLong = text.includes("\n") || text.length > 180;

  if (isLong) {
    return (
      <pre className="whitespace-pre-wrap rounded-md bg-background/70 px-3 py-2 text-xs leading-relaxed text-foreground/95 border border-border/60 font-sans">
        {text}
      </pre>
    );
  }

  return <p className="text-sm leading-relaxed text-foreground/95">{text}</p>;
}

function renderObjectRows(value: Record<string, unknown>) {
  const rows = Object.entries(value).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");

  if (rows.length === 0) {
    return <p className="text-xs text-muted-foreground">No details available.</p>;
  }

  return (
    <div className="rounded-md border border-border/70 overflow-hidden bg-background/60">
      {rows.map(([key, v], idx) => (
        <div key={key} className={`grid grid-cols-[140px_1fr] gap-3 px-3 py-2 ${idx > 0 ? "border-t border-border/60" : ""}`}>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
            {formatLabel(key)}
          </div>
          <div className="text-xs text-foreground/95 leading-relaxed break-words">
            {String(v)}
          </div>
        </div>
      ))}
    </div>
  );
}

function renderArray(value: unknown[]) {
  if (value.length === 0) {
    return <p className="text-xs text-muted-foreground">No items available.</p>;
  }

  const allPrimitive = value.every((item) => ["string", "number", "boolean"].includes(typeof item));

  if (allPrimitive) {
    const hasLongText = value.some((item) => String(item).length > 42 || String(item).includes("\n"));

    if (hasLongText) {
      return (
        <ol className="space-y-1.5 list-decimal pl-4">
          {value.map((item, idx) => (
            <li key={`${String(item)}-${idx}`} className="text-xs text-foreground/95 leading-relaxed pl-1">
              {String(item)}
            </li>
          ))}
        </ol>
      );
    }

    return (
      <div className="flex flex-wrap gap-1.5">
        {value.map((item, idx) => (
          <span
            key={`${String(item)}-${idx}`}
            className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs text-primary"
          >
            {String(item)}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {value.map((item, idx) => (
        <div key={idx} className="rounded-md border border-border/70 bg-background/70 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Item {idx + 1}</div>
          <OutputValue value={item} />
        </div>
      ))}
    </div>
  );
}

function OutputValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <p className="text-xs text-muted-foreground">No value</p>;
  }

  if (["string", "number", "boolean"].includes(typeof value)) {
    return renderPrimitive(value as string | number | boolean);
  }

  if (Array.isArray(value)) {
    return renderArray(value);
  }

  if (typeof value === "object") {
    return renderObjectRows(value as Record<string, unknown>);
  }

  return <p className="text-sm text-foreground/95">{String(value)}</p>;
}

export function StructuredOutputView({
  data,
  skipKeys,
  emptyState,
}: {
  data: StructuredData | null;
  skipKeys?: Set<string>;
  emptyState?: ReactNode;
}) {
  if (!data) return null;

  const items = Object.entries(data).filter(([key, value]) => {
    if (skipKeys?.has(key)) return false;
    if (value === null || value === undefined) return false;
    if (typeof value === "string" && !value.trim()) return false;
    if (Array.isArray(value) && value.length === 0) return false;
    if (typeof value === "object" && !Array.isArray(value) && Object.keys(value as Record<string, unknown>).length === 0) return false;
    return true;
  });

  if (items.length === 0) {
    return emptyState ? <>{emptyState}</> : null;
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {items.map(([key, value], index) => (
        <article
          key={key}
          className="rounded-md border border-border/70 bg-gradient-to-b from-card to-secondary/20 px-3.5 py-3 shadow-[0_8px_30px_-20px_hsl(var(--foreground)/0.4)]"
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <h4 className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground font-semibold">
              {formatLabel(key)}
            </h4>
            <span className="inline-flex items-center rounded-full border border-border bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground">
              {index + 1}
            </span>
          </div>
          <OutputValue value={value} />
        </article>
      ))}
    </div>
  );
}
