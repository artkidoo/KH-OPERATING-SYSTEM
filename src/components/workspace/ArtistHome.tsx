import React, { useState, useEffect } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import {
  Sparkles,
  Disc3,
  Calendar,
  Layers,
  ArrowRight,
  CheckCircle2,
  Plus,
  Music,
  FolderKanban,
  FileText,
  Palette,
  Lock,
  Unlock,
} from "lucide-react";
import { ArtistReleasePlan } from "../../types";
import { RequestCoverArtworkModal } from "./RequestCoverArtworkModal";
import { WorkspaceCulturePulse } from "../culture/WorkspaceCulturePulse";

export function ArtistHome({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (section: string) => void;
}) {
  const {
    releases,
    projects,
    creativeRequests,
    assets,
    loadArtistDNA,
  } = useWorkspace();
  const { activeWorkspace } = useAuth();

  const [artistDNA, setArtistDNA] = useState<any>(null);
  const [activePlan, setActivePlan] = useState<ArtistReleasePlan | null>(null);
  const [isCoverArtworkModalOpen, setIsCoverArtworkModalOpen] = useState(false);

  const activeReleases = releases.filter((r) => r.status !== "cancelled");
  const currentRelease = activeReleases[0] || releases[0] || null;
  const upcomingRelease = activeReleases[1] || currentRelease;

  useEffect(() => {
    let mounted = true;
    const fetchDNAAndPlan = async () => {
      if (!activeWorkspace?.id) return;
      try {
        const dna = await loadArtistDNA();
        if (mounted && dna) {
          setArtistDNA(dna);
        }
      } catch {
        // ignore fallback
      }

      if (currentRelease?.id) {
        try {
          const res = await api.releases.getPlan(activeWorkspace.id, currentRelease.id);
          if (mounted) {
            setActivePlan(res.plan);
          }
        } catch {
          if (mounted) setActivePlan(null);
        }
      } else if (mounted) {
        setActivePlan(null);
      }
    };
    fetchDNAAndPlan();
    return () => {
      mounted = false;
    };
  }, [activeWorkspace?.id, currentRelease?.id, currentRelease?.updatedAt]);

  // Derive Artist Identity from canonical Artist DNA
  const artistName = artistDNA?.artistName || activeWorkspace?.name || "Artist";
  const stageName = artistDNA?.stageName || "";
  const genre = artistDNA?.genre || "Genre Pending";
  const subgenre = artistDNA?.subgenre || artistDNA?.soundDescription || "";
  const location = artistDNA?.location || "";
  const bio = artistDNA?.bio || artistDNA?.story || "";
  const dnaPrimaryColor =
    artistDNA?.preferredColours?.primary ||
    artistDNA?.preferences?.preferredColours?.primary ||
    "";
  const dnaAccentColor =
    artistDNA?.preferredColours?.accent ||
    artistDNA?.preferredColours?.secondary ||
    artistDNA?.preferences?.preferredColours?.accent ||
    "";
  const visualDirectionSummary =
    artistDNA?.visualPersonality ||
    artistDNA?.visualDirection ||
    artistDNA?.preferences?.visualPersonality ||
    "";
  const activeCoverUrl = activePlan?.coverMilestone?.coverUrl || currentRelease?.coverUrl || "";

  // Calculate Profile Completion from genuine Artist DNA fields
  const profileFields = [
    { name: "Artist Name", filled: !!artistDNA?.artistName },
    { name: "Stage Name", filled: !!stageName },
    { name: "Bio / Story", filled: !!bio },
    { name: "Genre", filled: !!artistDNA?.genre },
    { name: "Streaming Links", filled: !!(artistDNA?.streamingLinks?.spotify || artistDNA?.streamingLinks?.appleMusic) },
    { name: "Social Handles", filled: !!(artistDNA?.socialLinks?.instagram || artistDNA?.socialLinks?.tiktok) },
    { name: "Visual Personality", filled: !!visualDirectionSummary },
    { name: "Color Palette", filled: !!dnaPrimaryColor },
  ];
  const filledCount = profileFields.filter((f) => f.filled).length;
  const completionPct = Math.round((filledCount / profileFields.length) * 100);

  // Active Projects
  const activeProjects = projects.filter((p) => p.status !== "completed").slice(0, 3);

  // Outstanding Requests
  const outstandingRequests = creativeRequests.filter(
    (r) => r.status !== "completed" && r.status !== "cancelled"
  );

  // Real counts from server Release Plan (0 when none exists)
  const deliveredCount = activePlan
    ? activePlan.stats.delivered + activePlan.stats.approved
    : 0;
  const inProductionCount = activePlan
    ? activePlan.stats.inProduction + activePlan.stats.awaitingReview + activePlan.stats.revisionRequested
    : 0;
  const requestedOrSuggestedCount = activePlan
    ? activePlan.stats.requested + activePlan.stats.suggested
    : 0;

  const keyDeliverables = (activePlan?.deliverables || []).slice(0, 4);
  const recentDeliveries = assets.slice(0, 4);
  const nextUnlockedDeliverable = (activePlan?.deliverables || []).find(
    (d) => d.unlocked && d.status === "suggested_opportunity"
  );

  const recommendedNextStep =
    !currentRelease
      ? "Register your next release to initialize a cover-first rollout plan"
      : activePlan?.coverMilestone?.status === "awaiting_review"
      ? `Review & approve cover artwork proof for "${activePlan.releaseTitle}"`
      : activePlan?.coverMilestone?.status === "not_requested"
      ? `Commission Milestone 1 Cover Artwork for "${activePlan.releaseTitle}"`
      : nextUnlockedDeliverable
      ? `Commission ${nextUnlockedDeliverable.title} (${nextUnlockedDeliverable.offsetLabel})`
      : completionPct < 100
      ? `Complete ${profileFields.find((f) => !f.filled)?.name || "Artist DNA"} for tighter studio calibration`
      : `Track active rollout deliverables for "${activePlan?.releaseTitle || currentRelease.title}"`;

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      {/* Hero Banner */}
      <div
        className="bento-card-highlight relative overflow-hidden p-4 sm:p-6 md:p-8"
        style={
          dnaPrimaryColor
            ? { borderColor: `${dnaPrimaryColor}55` }
            : undefined
        }
      >
        {activeCoverUrl && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-20">
            <img
              src={activeCoverUrl}
              alt=""
              className="w-full h-full object-cover blur-2xl scale-110"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--bento-card)] via-[var(--bento-card)]/90 to-[var(--bento-card)]/75" />
          </div>
        )}
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-wider text-[var(--accent-pill-text)] uppercase">
              <span
                className="h-[2px] w-4 shrink-0"
                style={{ backgroundColor: dnaPrimaryColor || "var(--accent-color)" }}
              />
              <span>Artist Release OS</span>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
              {stageName ? `${stageName} (${artistName})` : artistName}
            </h1>
            <p className="text-xs text-[var(--bento-muted)] max-w-xl">
              {activePlan
                ? `Active release "${activePlan.releaseTitle}" · ${activePlan.coverMilestone.label}`
                : "Register your next release, complete Artist DNA preferences, and commission your Milestone 1 Cover Artwork with KeedoHub Studio."}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 shrink-0">
            {currentRelease && currentRelease.status !== "cancelled" && (
              activePlan?.coverMilestone?.status === "awaiting_review" ? (
                <button
                  onClick={() => onNavigateSection("releases")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-3 sm:px-4 py-2.5 text-xs font-bold text-purple-600 dark:text-purple-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400 shrink-0" />
                  <span>Review Cover</span>
                </button>
              ) : (!activePlan || activePlan.coverMilestone.status === "not_requested") ? (
                <button
                  onClick={() => setIsCoverArtworkModalOpen(true)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] hover:bg-[var(--bento-elevated)] px-3 sm:px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Palette className="w-4 h-4 text-[var(--accent-pill-text)] shrink-0" />
                  <span>Cover Art</span>
                </button>
              ) : null
            )}
            <button
              onClick={() => onNavigateSection("releases")}
              className="bg-theme-accent flex items-center justify-center gap-1.5 rounded-xl px-4 sm:px-5 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{currentRelease ? "Releases" : "New Release"}</span>
            </button>
          </div>
        </div>

        {/* Identity, DNA Tokens & Profile Readiness Bar */}
        <div className="relative z-10 mt-6 pt-5 border-t border-[var(--bento-border)] grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-1 space-y-1.5">
            <span className="text-[10px] font-bold tracking-wider text-[var(--bento-subtle)] uppercase">
              Sonic &amp; Visual DNA
            </span>
            <p className="text-xs font-bold text-[var(--bento-text)]">
              {genre} {subgenre ? `· ${subgenre}` : ""}
            </p>
            {(dnaPrimaryColor || dnaAccentColor || visualDirectionSummary) && (
              <div className="flex items-center gap-2 pt-0.5">
                {dnaPrimaryColor && (
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-white/20 shrink-0"
                    style={{ backgroundColor: dnaPrimaryColor }}
                    title={`Primary DNA: ${dnaPrimaryColor}`}
                  />
                )}
                {dnaAccentColor && (
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-white/20 shrink-0"
                    style={{ backgroundColor: dnaAccentColor }}
                    title={`Accent DNA: ${dnaAccentColor}`}
                  />
                )}
                {visualDirectionSummary && (
                  <span className="text-[11px] text-[var(--bento-muted)] truncate">
                    {visualDirectionSummary}
                  </span>
                )}
              </div>
            )}
            {location && <p className="text-[11px] text-[var(--bento-muted)]">{location}</p>}
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--bento-text)]">
                Artist Profile Completion (Artist DNA)
              </span>
              <button
                onClick={() => onNavigateSection("profile")}
                className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
              >
                <span>Edit Profile</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  completionPct >= 80
                    ? "bg-emerald-500"
                    : completionPct >= 50
                    ? "bg-amber-500"
                    : "bg-red-500"
                }`}
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bento-muted)] tabular-nums">
              <span>{completionPct}% Ready for Studio Calibration</span>
              <span className="text-[var(--bento-text)] font-medium">
                Next action: {recommendedNextStep}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Current Release & Rollout Gate */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Current Release Card */}
        <div className="bento-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Current Active Release</h3>
            </div>
            {currentRelease && (
              <span className="rounded-md bg-[var(--accent-light)] border border-[var(--accent-border)] px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--accent-pill-text)] uppercase">
                {String(currentRelease.status || "planning").replace(/_/g, " ")}
              </span>
            )}
          </div>

          {currentRelease ? (
            <div className="flex gap-4 items-start">
              <div className="w-24 h-24 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] overflow-hidden shrink-0 relative">
                {activePlan?.coverMilestone?.coverUrl || currentRelease.coverUrl ? (
                  <img
                    src={activePlan?.coverMilestone?.coverUrl || currentRelease.coverUrl}
                    alt={currentRelease.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[var(--bento-subtle)] bg-[var(--bento-elevated)]">
                    <Disc3 className="w-8 h-8" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <span className="rounded-md bg-[var(--bento-elevated)] px-2 py-0.5 text-[9px] font-bold text-[var(--bento-muted)] uppercase">
                  {currentRelease.releaseType || "Single"}
                </span>
                <h4 className="text-base font-bold text-[var(--bento-text)] truncate">
                  {currentRelease.title}
                </h4>
                <p className="text-xs text-[var(--bento-muted)]">
                  Target Date:{" "}
                  <span className="text-[var(--bento-text)] font-medium">
                    {currentRelease.releaseDate || "Not set"}
                  </span>
                </p>
                <div className="pt-2 flex items-center gap-2">
                  <button
                    onClick={() => onNavigateSection("releases")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-light)] border border-[var(--accent-border)] px-3 py-1 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-90 cursor-pointer"
                  >
                    <span>Open Release Plan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2">
              <p className="text-xs text-[var(--bento-muted)]">No active release registered yet.</p>
              <button
                onClick={() => onNavigateSection("releases")}
                className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer"
              >
                + Register First Release
              </button>
            </div>
          )}
        </div>

        {/* Upcoming Rollout & Cover Gate Card */}
        <div className="bento-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Rollout Gate & Schedule</h3>
            </div>
            {activePlan && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono font-bold border ${
                  activePlan.coverMilestone.coverUnlocked
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                }`}
              >
                {activePlan.coverMilestone.coverUnlocked ? (
                  <>
                    <Unlock className="w-3 h-3" /> Unlocked
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Cover Req.
                  </>
                )}
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--bento-bg)] border border-[var(--bento-border)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--bento-muted)]">Next Release Date:</span>
              <span className="text-xs font-bold text-[var(--bento-text)]">
                {upcomingRelease?.releaseDate || "No release scheduled"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--bento-muted)]">Cover Milestone Status:</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {activePlan ? activePlan.coverMilestone.label : "Pending Release"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--bento-muted)]">Plan Revision Allowance:</span>
              <span className="text-xs font-bold text-[var(--bento-text)] tabular-nums">
                {activePlan ? `${activePlan.entitlementContext.revisionLimit} cycles / request` : "2–5 cycles"}
              </span>
            </div>

            <div className="pt-2 border-t border-[var(--bento-border)] flex items-center justify-between">
              <span className="text-[11px] text-[var(--bento-subtle)]">
                Need artwork review or rollout assets?
              </span>
              <button
                onClick={() => onNavigateSection("requests")}
                className="text-[11px] font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer"
              >
                Open Studio Requests
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Asset Kit Status, Active Projects, Outstanding Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="bento-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Release Deliverable Status</h3>
            </div>
            <button
              onClick={() => onNavigateSection("releases")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>Release Plan</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3">
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{deliveredCount}</p>
              <p className="text-[10px] font-bold text-[var(--bento-muted)] uppercase mt-0.5">Ready</p>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3">
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{inProductionCount}</p>
              <p className="text-[10px] font-bold text-[var(--bento-muted)] uppercase mt-0.5">Active</p>
            </div>
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
              <p className="text-xl font-bold text-[var(--bento-text)]">{requestedOrSuggestedCount}</p>
              <p className="text-[10px] font-bold text-[var(--bento-muted)] uppercase mt-0.5">Planned</p>
            </div>
          </div>

          {keyDeliverables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-4 text-center text-xs text-[var(--bento-subtle)]">
              Create a release to track cover and rollout deliverables here.
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              {keyDeliverables.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-[var(--bento-border)] last:border-0"
                >
                  <span className="text-[var(--bento-text)] truncate pr-2">{item.title}</span>
                  <span
                    className={`text-[11px] font-bold capitalize shrink-0 ${
                      item.status === "delivered" || item.status === "approved"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : item.status === "awaiting_review" || item.status === "in_production"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-[var(--bento-muted)]"
                    }`}
                  >
                    {item.status.replace(/_/g, " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Projects */}
        <div className="bento-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-blue-500 dark:text-blue-400" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Active Projects</h3>
            </div>
            <button
              onClick={() => onNavigateSection("projects")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>All Projects</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {activeProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-6 text-center text-xs text-[var(--bento-muted)]">
              No active projects in progress.
            </div>
          ) : (
            <div className="space-y-3">
              {activeProjects.map((project) => {
                const totalTasks = project.tasks?.length || 0;
                const doneTasks = project.tasks?.filter((t) => t.completed)?.length || 0;
                const calcPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
                return (
                  <div
                    key={project.id}
                    className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">
                        {project.name || project.title}
                      </h4>
                      <span className="rounded-md bg-blue-500/10 border border-blue-500/30 px-2 py-0.5 text-[9px] font-mono font-bold text-blue-600 dark:text-blue-300 capitalize shrink-0">
                        {project.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bento-elevated)] overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${calcPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--bento-subtle)] tabular-nums">
                      <span>Target: {project.deadline || "TBA"}</span>
                      <span>{doneTasks}/{totalTasks} Tasks</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Outstanding Requests */}
        <div className="bento-card p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-500 dark:text-purple-400" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Outstanding Requests</h3>
            </div>
            <button
              onClick={() => onNavigateSection("requests")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {outstandingRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-6 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="text-xs text-[var(--bento-muted)]">No open studio requests.</p>
              {currentRelease &&
                currentRelease.status !== "cancelled" &&
                (!activePlan || activePlan.coverMilestone.status === "not_requested") && (
                  <button
                    onClick={() => setIsCoverArtworkModalOpen(true)}
                    className="text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer"
                  >
                    + Request Cover Artwork
                  </button>
                )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {outstandingRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">
                      {req.title || req.serviceName}
                    </h4>
                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 capitalize shrink-0">
                      {req.lifecycleStatus ? req.lifecycleStatus.replace(/_/g, " ") : req.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--bento-subtle)]">
                    Service: {req.serviceName || "Creative Production"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Deliveries */}
      <div className="bento-card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Recent Studio Deliveries</h3>
            <p className="text-xs text-[var(--bento-muted)]">
              Completed master assets uploaded directly to your workspace Library.
            </p>
          </div>
          <button
            onClick={() => onNavigateSection("library")}
            className="flex items-center gap-1 text-xs font-bold text-[var(--accent-pill-text)] hover:opacity-80 cursor-pointer shrink-0"
          >
            <span>Browse Library</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDeliveries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--bento-border)] p-6 sm:p-8 text-center text-xs text-[var(--bento-muted)]">
            Completed artwork and visual assets will appear here once delivered by KeedoHub Studio.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
            {recentDeliveries.map((asset) => (
              <div
                key={asset.id}
                className="group rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-2.5 sm:p-3 space-y-2 hover:border-[var(--accent-border)] transition-colors"
              >
                <div className="w-full aspect-square rounded-xl bg-[var(--bento-elevated)] overflow-hidden relative">
                  {asset.url ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--bento-subtle)]">
                      <Music className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-[var(--bento-text)] truncate">{asset.name}</h4>
                  <p className="text-[10px] text-[var(--bento-subtle)] capitalize">
                    {asset.category || "Master Asset"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <WorkspaceCulturePulse
        identity="artist"
        workspaceId={activeWorkspace?.id}
        placement="workspace_contextual"
        onNavigateSection={onNavigateSection}
      />

      {/* Cover Artwork Request Modal */}
      <RequestCoverArtworkModal
        isOpen={isCoverArtworkModalOpen}
        onClose={() => setIsCoverArtworkModalOpen(false)}
        releaseTitle={currentRelease?.title}
        releaseId={currentRelease?.id}
        onNotify={onNotify}
      />
    </div>
  );
}
