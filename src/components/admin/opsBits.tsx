import React from "react";

export function OpsEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="rounded-xl border border-dashed border-theme-main bg-theme-card/60 p-8 text-center">
      <p className="text-sm font-bold text-theme-main">{title}</p>
      <p className="mt-1 text-xs text-theme-muted">{hint}</p>
    </div>
  );
}

export function OpsPill({ v }: { v: string }) {
  return (
    <span className="inline-flex items-center rounded border border-theme-main bg-theme-elevated px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-theme-main">
      {String(v || "-").replace(/_/g, " ")}
    </span>
  );
}
