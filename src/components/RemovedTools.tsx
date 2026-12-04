// RemovedTools.tsx
// Canonical "this tool has been removed from KeedoHub" wall.
// Old bookmarks, deep links, command-palette entries, and legacy paths that
// used to target retired DIY tools now land here cleanly with Light/Dark support.
import React from "react";
import { Trash2, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { hasAdminAccess } from "../utils/adminAccess";

export function RemovedTools() {
  const { user } = useAuth();
  const role = user?.systemRole;

  return (
    <div className="min-h-[70vh] bg-[var(--bento-bg)] text-[var(--bento-text)]">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12">
        {/* Identity header */}
        <div className="mb-8 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]">
            <Trash2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[var(--accent-pill-text)]">
              Tool retired
            </p>
            <h1 className="font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--bento-text)]">
              This tool is no longer part of KeedoHub
            </h1>
          </div>
        </div>

        <p className="mb-6 text-[15px] leading-relaxed text-[var(--bento-muted)]">
          The experience you are looking for has been removed from KeedoHub. It is no
          longer available as a customer-facing DIY tool.
        </p>

        <div className="bento-card rounded-2xl p-5 text-sm text-[var(--bento-muted)] mb-6">
          <p className="mb-2 font-semibold text-[var(--bento-text)]">
            Why it was retired
          </p>
          <p className="leading-relaxed">
            Customers submit structured creative requests inside their workspace, KeedoHub
            Studio handles production, and approved deliverables arrive inside your
            Library and Documents hub. Standalone DIY editors sit outside that managed
            workflow.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 mb-8">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Where this fits now
          </h2>
          <p className="text-sm text-[var(--bento-text)]">
            Submit requests from Creative Dept or My Work in your workspace, track review
            proofs and revisions cleanly, and manage operations in the Admin console if you
            are an operator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {hasAdminAccess(role) ? (
            <>
              <a
                href="/admin"
                className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-sm font-bold shadow-sm transition-colors"
              >
                Open Operations
                <ArrowLeft className="h-4 w-4 rotate-180" />
              </a>
              <span className="text-sm text-[var(--bento-subtle)]">
                Admin: the production queue and requests live here.
              </span>
            </>
          ) : user ? (
            <>
              <a
                href="/workspace"
                className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-sm font-bold transition-colors"
              >
                Return to your workspace
              </a>
              <span className="text-sm text-[var(--bento-subtle)]">
                Studio work is requested through Creative Dept and My Work.
              </span>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-sm font-bold transition-colors"
              >
                Sign in
              </a>
              <span className="text-sm text-[var(--bento-subtle)]">
                Existing customers can sign in to their workspace.
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
