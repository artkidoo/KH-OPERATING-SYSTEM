import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { api } from "../../services/api";
import type { CultureRadarItem } from "../../types";
import {
  Award,
  ExternalLink,
  FileText,
  Send,
  CheckCircle2,
  Clock,
  Sparkles,
  ArrowRight,
  Package,
} from "lucide-react";

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function ArtistOpportunitiesPanel({
  onNotify,
  onNavigateSection,
  onOpenCareerKits,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (sec: string) => void;
  onOpenCareerKits?: () => void;
}) {
  const { activeWorkspace } = useAuth();
  const { artistDNA, activeRelease, releases, assets, refreshWorkspace } = useWorkspace();
  const [opportunities, setOpportunities] = useState<CultureRadarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    api.publicContent
      .getCultureRadar({ category: "opportunity", track: "artist" })
      .then((res) => {
        if (mounted) setOpportunities(res.items || []);
      })
      .catch(() => {
        if (mounted) setOpportunities([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const hasBio = Boolean(artistDNA?.bio && artistDNA.bio.trim().length >= 30);
  const hasRelease = Boolean(activeRelease || releases.length > 0);
  const hasAssets = assets.length > 0;
  const targetRelease = activeRelease || releases[0] || null;

  const handlePrepareMaterials = async (item: CultureRadarItem) => {
    if (!activeWorkspace?.id) return;
    setBusyId(item.id);
    try {
      await api.creativeRequests.create(activeWorkspace.id, {
        title: `Opportunity Pitch Pack — ${item.title}`,
        requestType: "press_epk",
        serviceName: "Career & Opportunity Materials",
        releaseId: targetRelease?.id,
        briefDetails: [
          `Opportunity: ${item.title} (${item.sourceName})`,
          item.summary,
          targetRelease ? `Featured Release: ${targetRelease.title}` : "",
          "Goal: Prepare tailored artist pitch one-sheet, bio update, and media link bundle.",
        ]
          .filter(Boolean)
          .join("\n"),
        metadata: {
          radarOpportunityId: item.id,
          sourceName: item.sourceName,
          ...(targetRelease?.id ? { releaseId: targetRelease.id } : {}),
        },
      } as never);
      await refreshWorkspace();
      onNotify(`Opportunity materials brief submitted for "${item.title}".`, "success");
      onNavigateSection("requests");
    } catch (err: any) {
      onNotify(err?.message || "Unable to submit opportunity brief", "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Header + Readiness Checklist */}
      <div className="workspace-os-stage rounded-3xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              <span className="h-[2px] w-4 bg-[var(--accent-color)]" />
              <span>Career &amp; Opportunity Intelligence</span>
            </div>
            <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
              Artist Opportunities &amp; Submission Readiness
            </h2>
            <p className="text-xs sm:text-sm text-[var(--bento-muted)] max-w-2xl">
              Discover verified showcases, grants, editorial pitches, and residencies—and pair them with your EPK, bio, and release assets before submitting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection("documents")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Open EPK &amp; Press Docs</span>
            </button>
            {onOpenCareerKits && (
              <button
                type="button"
                onClick={onOpenCareerKits}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
              >
                <Package className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
                <span>Career Kits</span>
              </button>
            )}
          </div>
        </div>

        {/* Submission Readiness Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[var(--bento-border)]">
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 p-3 flex items-center gap-2.5">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasBio ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--bento-text)]">Artist Story / Bio</p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {hasBio ? "Ready in Artist DNA" : "Add bio in Artist DNA"}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 p-3 flex items-center gap-2.5">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasRelease ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--bento-text)]">Featured Release</p>
              <p className="text-[10px] text-[var(--bento-muted)] truncate">
                {targetRelease ? targetRelease.title : "Register a release to attach"}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)]/70 p-3 flex items-center gap-2.5">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${hasAssets ? "text-emerald-500" : "text-[var(--bento-subtle)]"}`} />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--bento-text)]">Visual Assets Vault</p>
              <p className="text-[10px] text-[var(--bento-muted)]">
                {hasAssets ? `${assets.length} delivered assets` : "Press shots & artwork ready when delivered"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Live Radar Opportunities */}
      {loading ? (
        <div className="workspace-os-glass rounded-2xl p-8 text-center text-xs text-[var(--bento-muted)]">
          Loading verified artist opportunities...
        </div>
      ) : opportunities.length === 0 ? (
        <div className="workspace-os-glass rounded-2xl border border-dashed border-[var(--bento-border)] p-8 text-center space-y-3">
          <Award className="w-8 h-8 text-[var(--accent-pill-text)] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--bento-text)]">
              No active seasonal radar grants right now
            </p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              You can still prepare your evergreen EPK, booking sheet, and media kit in Career Kits or Documents so you are ready when calls open.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection("documents")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <span>Prepare EPK in Documents</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {opportunities.map((opp) => {
            const href = safeExternalUrl(opp.sourceUrl);
            return (
              <div
                key={opp.id}
                className="workspace-os-glass rounded-2xl p-5 flex flex-col justify-between gap-4 border border-[var(--bento-border)]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                      {opp.sourceName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--bento-muted)]">
                      <Clock className="w-3 h-3" />
                      {opp.urgency === "now"
                        ? "Urgent"
                        : opp.urgency === "this_week"
                        ? "This Week"
                        : "Open Window"}
                    </span>
                  </div>

                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    {opp.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{opp.summary}</p>

                  {opp.tags && opp.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {opp.tags.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          className="rounded-md bg-[var(--bento-elevated)] px-2 py-0.5 text-[10px] text-[var(--bento-subtle)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--bento-border)]">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--bento-text)] hover:text-[var(--accent-pill-text)]"
                    >
                      <span>{opp.actionLabel || "Official Call"}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-[var(--bento-subtle)]">Verified internally</span>
                  )}

                  <button
                    type="button"
                    disabled={busyId === opp.id}
                    onClick={() => handlePrepareMaterials(opp)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{busyId === opp.id ? "Sending..." : "Prepare Pitch Pack"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
