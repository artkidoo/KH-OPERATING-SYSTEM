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

  // Calculate Profile Completion from genuine Artist DNA fields
  const profileFields = [
    { name: "Artist Name", filled: !!artistDNA?.artistName },
    { name: "Stage Name", filled: !!stageName },
    { name: "Bio / Story", filled: !!bio },
    { name: "Genre", filled: !!artistDNA?.genre },
    { name: "Streaming Links", filled: !!(artistDNA?.streamingLinks?.spotify || artistDNA?.streamingLinks?.appleMusic) },
    { name: "Social Handles", filled: !!(artistDNA?.socialLinks?.instagram || artistDNA?.socialLinks?.tiktok) },
    { name: "Visual Personality", filled: !!(artistDNA?.visualPersonality || artistDNA?.visualDirection) },
    { name: "Color Palette", filled: !!artistDNA?.preferredColours?.primary },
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

  return (
    <div className="workspace-page space-y-6 max-w-6xl mx-auto">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950/30 p-6 md:p-8">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-0.5 text-[10px] font-bold tracking-wider text-red-400 uppercase">
              <Sparkles className="w-3 h-3" />
              <span>KEEDOHUB ARTIST RELEASE OS</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              {stageName ? `${stageName} (${artistName})` : artistName}
            </h1>
            <p className="text-xs text-zinc-400 max-w-xl">
              {activePlan
                ? `Active release "${activePlan.releaseTitle}" • ${activePlan.coverMilestone.label}`
                : "Register your next release, complete Artist DNA preferences, and commission your Milestone 1 Cover Artwork with KeedoHub Studio."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {currentRelease && currentRelease.status !== "cancelled" && (
              activePlan?.coverMilestone?.status === "awaiting_review" ? (
                <button
                  onClick={() => onNavigateSection("releases")}
                  className="flex items-center gap-2 rounded-xl border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-4 py-2.5 text-xs font-bold text-purple-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Review Cover Artwork</span>
                </button>
              ) : (!activePlan || activePlan.coverMilestone.status === "not_requested") ? (
                <button
                  onClick={() => setIsCoverArtworkModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-red-400" />
                  <span>Request Cover Artwork</span>
                </button>
              ) : null
            )}
            <button
              onClick={() => onNavigateSection("releases")}
              className="flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-950/60 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{currentRelease ? "Manage Releases" : "New Release"}</span>
            </button>
          </div>
        </div>

        {/* Identity & Profile Readiness Bar */}
        <div className="mt-6 pt-5 border-t border-zinc-800/80 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-1 space-y-1">
            <span className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
              Sonic Identity
            </span>
            <p className="text-xs font-bold text-zinc-200">
              {genre} {subgenre ? `• ${subgenre}` : ""}
            </p>
            {location && <p className="text-[11px] text-zinc-400">{location}</p>}
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-zinc-300">
                Artist Profile Completion (Artist DNA)
              </span>
              <button
                onClick={() => onNavigateSection("profile")}
                className="text-[11px] font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
              >
                <span>Edit Profile</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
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
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>{completionPct}% Ready for Studio Calibration</span>
              {completionPct < 100 && (
                <span className="text-zinc-500">
                  Add {profileFields.find((f) => !f.filled)?.name || "details"} in Profile
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Current Release & Rollout Gate */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Current Release Card */}
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-red-500" />
              <h3 className="text-sm font-bold text-white">Current Active Release</h3>
            </div>
            {currentRelease && (
              <span className="rounded-full bg-red-500/10 border border-red-500/30 px-2.5 py-0.5 text-[10px] font-bold text-red-400 uppercase">
                {String(currentRelease.status || "planning").replace(/_/g, " ")}
              </span>
            )}
          </div>

          {currentRelease ? (
            <div className="flex gap-4 items-start">
              <div className="w-24 h-24 rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden shrink-0 relative">
                {activePlan?.coverMilestone?.coverUrl || currentRelease.coverUrl ? (
                  <img
                    src={activePlan?.coverMilestone?.coverUrl || currentRelease.coverUrl}
                    alt={currentRelease.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-600 bg-zinc-900">
                    <Disc3 className="w-8 h-8" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-300 uppercase">
                  {currentRelease.releaseType || "Single"}
                </span>
                <h4 className="text-base font-bold text-white truncate">
                  {currentRelease.title}
                </h4>
                <p className="text-xs text-zinc-400">
                  Target Date:{" "}
                  <span className="text-zinc-200 font-medium">
                    {currentRelease.releaseDate || "Not set"}
                  </span>
                </p>
                <div className="pt-2 flex items-center gap-2">
                  <button
                    onClick={() => onNavigateSection("releases")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/20 border border-red-500/30 px-3 py-1 text-xs font-bold text-red-300 hover:bg-red-600/30 cursor-pointer"
                  >
                    <span>Open Release Plan</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center space-y-2">
              <p className="text-xs text-zinc-400">No active release registered yet.</p>
              <button
                onClick={() => onNavigateSection("releases")}
                className="text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
              >
                + Register First Release
              </button>
            </div>
          )}
        </div>

        {/* Upcoming Rollout & Cover Gate Card */}
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold text-white">Rollout Gate & Schedule</h3>
            </div>
            {activePlan && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                  activePlan.coverMilestone.coverUnlocked
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-400"
                }`}
              >
                {activePlan.coverMilestone.coverUnlocked ? (
                  <>
                    <Unlock className="w-3 h-3" /> Cover Unlocked
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Cover Required
                  </>
                )}
              </span>
            )}
          </div>

          <div className="rounded-2xl bg-zinc-900/50 border border-zinc-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Next Release Date:</span>
              <span className="text-xs font-bold text-white">
                {upcomingRelease?.releaseDate || "No release scheduled"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Cover Milestone Status:</span>
              <span className="text-xs font-bold text-emerald-400">
                {activePlan ? activePlan.coverMilestone.label : "Pending Release"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Plan Revision Allowance:</span>
              <span className="text-xs font-bold text-zinc-300">
                {activePlan ? `${activePlan.entitlementContext.revisionLimit} cycles / request` : "2–5 cycles"}
              </span>
            </div>

            <div className="pt-2 border-t border-zinc-800/60 flex items-center justify-between">
              <span className="text-[11px] text-zinc-500">
                Need artwork review or rollout assets?
              </span>
              <button
                onClick={() => onNavigateSection("requests")}
                className="text-[11px] font-bold text-red-400 hover:text-red-300 cursor-pointer"
              >
                Open Studio Requests
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Asset Kit Status, Active Projects, Outstanding Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-red-500" />
              <h3 className="text-sm font-bold text-white">Release Deliverable Status</h3>
            </div>
            <button
              onClick={() => onNavigateSection("releases")}
              className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
            >
              <span>Release Plan</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3">
              <p className="text-xl font-bold text-emerald-400">{deliveredCount}</p>
              <p className="text-[10px] font-bold text-zinc-400 uppercase mt-0.5">Ready</p>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3">
              <p className="text-xl font-bold text-amber-400">{inProductionCount}</p>
              <p className="text-[10px] font-bold text-zinc-400 uppercase mt-0.5">Active</p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
              <p className="text-xl font-bold text-zinc-300">{requestedOrSuggestedCount}</p>
              <p className="text-[10px] font-bold text-zinc-400 uppercase mt-0.5">Planned</p>
            </div>
          </div>

          {keyDeliverables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
              Create a release to track cover and rollout deliverables here.
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              {keyDeliverables.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-800/60 last:border-0"
                >
                  <span className="text-zinc-300 truncate pr-2">{item.title}</span>
                  <span
                    className={`text-[11px] font-bold capitalize shrink-0 ${
                      item.status === "delivered" || item.status === "approved"
                        ? "text-emerald-400"
                        : item.status === "awaiting_review" || item.status === "in_production"
                        ? "text-amber-400"
                        : "text-zinc-400"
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
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-bold text-white">Active Projects</h3>
            </div>
            <button
              onClick={() => onNavigateSection("projects")}
              className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
            >
              <span>All Projects</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {activeProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-400">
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
                    className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white truncate">
                        {project.name || project.title}
                      </h4>
                      <span className="rounded-full bg-blue-500/10 border border-blue-500/30 px-2 py-0.2 text-[9px] font-bold text-blue-300 capitalize">
                        {project.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${calcPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-500">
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
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-white">Outstanding Requests</h3>
            </div>
            <button
              onClick={() => onNavigateSection("requests")}
              className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {outstandingRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
              <p className="text-xs text-zinc-400">No open studio requests.</p>
              {currentRelease &&
                currentRelease.status !== "cancelled" &&
                (!activePlan || activePlan.coverMilestone.status === "not_requested") && (
                  <button
                    onClick={() => setIsCoverArtworkModalOpen(true)}
                    className="text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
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
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white truncate">
                      {req.title || req.serviceName}
                    </h4>
                    <span className="text-[10px] font-bold text-amber-400 capitalize">
                      {req.lifecycleStatus ? req.lifecycleStatus.replace(/_/g, " ") : req.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-500">
                    Service: {req.serviceName || "Creative Production"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Deliveries */}
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Recent Studio Deliveries</h3>
            <p className="text-xs text-zinc-400">
              Completed master assets uploaded directly to your workspace Library.
            </p>
          </div>
          <button
            onClick={() => onNavigateSection("library")}
            className="flex items-center gap-1 text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
          >
            <span>Browse Library</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentDeliveries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-400">
            Completed artwork and visual assets will appear here once delivered by KeedoHub Studio.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {recentDeliveries.map((asset) => (
              <div
                key={asset.id}
                className="group rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-2 hover:border-zinc-700 transition-colors"
              >
                <div className="w-full aspect-square rounded-xl bg-zinc-800 overflow-hidden relative">
                  {asset.url ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-600">
                      <Music className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white truncate">{asset.name}</h4>
                  <p className="text-[10px] text-zinc-500 capitalize">
                    {asset.category || "Master Asset"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
