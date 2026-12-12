import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Flag,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sliders,
} from "lucide-react";
import { api, getStoredToken } from "../../services/api";
import {
  AdminArtworkStudioConfig,
  AdminArtworkStudioOverview,
  IllustratedVisualDirection,
  SystemAdminRole,
} from "../../types";
import { hasFullAdminAccess } from "../../utils/adminAccess";
import { AdminTableSkeleton } from "../skeletons/ModuleSkeletons";

function AdminRevisionThumbnail({ fileUrl, alt }: { fileUrl: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    const token = getStoredToken();
    fetch(fileUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : Promise.reject()))
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setSrc(objUrl);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [fileUrl]);

  if (!src) {
    return (
      <div className="w-16 h-16 rounded-lg bg-black/40 border border-theme-main flex items-center justify-center text-[10px] text-theme-muted shrink-0">
        Art
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="w-16 h-16 rounded-lg object-cover border border-theme-main shrink-0"
    />
  );
}

export const ArtistArtworkAdminPanel: React.FC<{
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
}> = ({ currentUserRole, onRefreshStats }) => {
  const canMutate = hasFullAdminAccess(currentUserRole);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminArtworkStudioOverview | null>(null);
  const [config, setConfig] = useState<AdminArtworkStudioConfig | null>(null);
  const [blockedTermsText, setBlockedTermsText] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [subTab, setSubTab] = useState<"directions" | "config" | "moderation" | "logs">("directions");

  // New / edit direction state
  const [editingDirId, setEditingDirId] = useState<string | null>(null);
  const [dirForm, setDirForm] = useState<{
    name: string;
    familyLabel: string;
    tagline: string;
    visualLanguage: string;
    lineworkAndShading: string;
    colorStrategy: string;
    textureNotes: string;
    avoidNotes: string;
    tierAccess: "free" | "pro";
    enabled: boolean;
    swatchHexes: string;
  }>({
    name: "",
    familyLabel: "Expressive Illustration",
    tagline: "",
    visualLanguage: "",
    lineworkAndShading: "",
    colorStrategy: "",
    textureNotes: "",
    avoidNotes: "",
    tierAccess: "free",
    enabled: true,
    swatchHexes: "#111116, #FF1E1E, #F59E0B, #E2E8F0",
  });
  const [savingDir, setSavingDir] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminArtworkStudio.getOverview();
      setOverview(res);
      setConfig(res.config);
      setBlockedTermsText((res.config.blockedTerms || []).join(", "));
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load Artist Artwork Engine data" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !config) return;
    setSavingConfig(true);
    try {
      const blockedTerms = blockedTermsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.adminArtworkStudio.updateConfig({
        ...config,
        blockedTerms,
      });
      setConfig(res.config);
      setNotice({ type: "success", text: "Artist Artwork Studio engine settings saved." });
      await loadData();
      onRefreshStats?.();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save engine settings" });
    } finally {
      setSavingConfig(false);
    }
  };

  const selectDirectionForEdit = (dir: IllustratedVisualDirection) => {
    setEditingDirId(dir.id);
    setDirForm({
      name: dir.name,
      familyLabel: dir.familyLabel,
      tagline: dir.tagline,
      visualLanguage: dir.visualLanguage,
      lineworkAndShading: dir.lineworkAndShading,
      colorStrategy: dir.colorStrategy,
      textureNotes: dir.textureNotes,
      avoidNotes: dir.avoidNotes,
      tierAccess: dir.tierAccess,
      enabled: dir.enabled,
      swatchHexes: dir.swatchHexes.join(", "),
    });
  };

  const resetDirForm = () => {
    setEditingDirId(null);
    setDirForm({
      name: "",
      familyLabel: "Expressive Illustration",
      tagline: "",
      visualLanguage: "",
      lineworkAndShading: "",
      colorStrategy: "",
      textureNotes: "",
      avoidNotes: "",
      tierAccess: "free",
      enabled: true,
      swatchHexes: "#111116, #FF1E1E, #F59E0B, #E2E8F0",
    });
  };

  const handleSaveDirection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setSavingDir(true);
    try {
      const swatchHexes = dirForm.swatchHexes
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^#[0-9a-fA-F]{3,6}$/.test(s))
        .slice(0, 4);
      const payload: Partial<IllustratedVisualDirection> = {
        name: dirForm.name,
        familyLabel: dirForm.familyLabel,
        tagline: dirForm.tagline,
        visualLanguage: dirForm.visualLanguage,
        lineworkAndShading: dirForm.lineworkAndShading,
        colorStrategy: dirForm.colorStrategy,
        textureNotes: dirForm.textureNotes,
        avoidNotes: dirForm.avoidNotes,
        tierAccess: dirForm.tierAccess,
        enabled: dirForm.enabled,
        swatchHexes: swatchHexes.length >= 2 ? swatchHexes : undefined,
      };
      if (editingDirId) {
        await api.adminArtworkStudio.updateDirection(editingDirId, payload);
        setNotice({ type: "success", text: `Updated illustrated direction "${dirForm.name}".` });
      } else {
        const res = await api.adminArtworkStudio.createDirection(payload);
        setEditingDirId(res.direction.id);
        setNotice({ type: "success", text: `Created illustrated direction "${res.direction.name}".` });
      }
      await loadData();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save direction" });
    } finally {
      setSavingDir(false);
    }
  };

  const handleModerate = async (
    projectId: string,
    revisionId: string,
    moderationStatus: "clear" | "flagged" | "approved",
    moderationNote?: string
  ) => {
    if (!canMutate) return;
    try {
      await api.adminArtworkStudio.moderateRevision(projectId, revisionId, {
        moderationStatus,
        moderationNote,
      });
      setNotice({ type: "success", text: `Revision marked as ${moderationStatus.toUpperCase()}.` });
      await loadData();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Moderation update failed" });
    }
  };

  if (loading || !overview || !config) {
    return <AdminTableSkeleton rows={5} />;
  }

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-theme-accent font-bold">
            <Palette className="w-3.5 h-3.5" />
            <span>ARTIST ILLUSTRATED ARTWORK ENGINE</span>
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-theme-main">
            Illustrated Cover Engine, Visual Directions &amp; Moderation
          </h2>
          <p className="text-xs text-theme-muted max-w-2xl">
            Manage artist-facing illustration recipes, provider readiness, generation throttles,
            blocked guardrails, and output moderation. Raw provider prompts stay server-side.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 tabular-nums">
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Provider</div>
            <div
              className={`text-xs font-bold mt-0.5 ${
                overview.capabilities.configured ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {overview.capabilities.configured ? "Configured" : "Not Configured"}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Projects</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {overview.stats.totalProjects}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Generations / Exp</div>
            <div className="font-mono text-base font-bold text-theme-main">
              {overview.stats.totalGenerations} / {overview.stats.totalExports}
            </div>
          </div>
          <div className="rounded-xl border border-theme-main bg-theme-main px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-theme-muted">Failures / Flags</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {overview.stats.totalFailures} / {overview.stats.flaggedRevisions}
            </div>
          </div>
        </div>
      </div>

      {!canMutate && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Support role has read-only access to Artist Artwork Engine configuration.</span>
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.type === "error"
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "directions", label: `Visual Directions (${overview.directions.length})` },
              { id: "config", label: "Provider & Safety Controls" },
              { id: "moderation", label: `Review & Moderation (${overview.moderationQueue.length})` },
              { id: "logs", label: `Usage & Failure Logs (${overview.recentUsageLogs.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                subTab === t.id
                  ? "bg-theme-accent text-white border-transparent"
                  : "border-theme-main bg-theme-card text-theme-muted hover:text-theme-main"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-theme-main px-3 py-1.5 text-xs font-semibold text-theme-muted hover:text-theme-main cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* VISUAL DIRECTIONS */}
      {subTab === "directions" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-5 rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
                Illustrated Directions
              </h3>
              {canMutate && (
                <button
                  type="button"
                  onClick={resetDirForm}
                  className="inline-flex items-center gap-1 rounded-lg bg-theme-accent px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Direction</span>
                </button>
              )}
            </div>
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {overview.directions.map((dir) => (
                <button
                  key={dir.id}
                  type="button"
                  onClick={() => selectDirectionForEdit(dir)}
                  className={`w-full text-left rounded-xl border p-3 space-y-1.5 cursor-pointer ${
                    editingDirId === dir.id
                      ? "border-[var(--accent-color)] bg-theme-main"
                      : "border-theme-main bg-theme-main/50 hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-theme-main">{dir.name}</span>
                    <span className="text-[10px] font-mono uppercase text-theme-muted">
                      {dir.tierAccess} · {dir.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <p className="text-[11px] text-theme-muted truncate">{dir.tagline}</p>
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSaveDirection}
            className="xl:col-span-7 rounded-2xl border border-theme-main bg-theme-card p-4 sm:p-5 space-y-3"
          >
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-theme-muted">
              {editingDirId ? `Edit Direction: ${editingDirId}` : "Create Custom Illustrated Direction"}
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={dirForm.name}
                  onChange={(e) => setDirForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Family Label</label>
                <input
                  type="text"
                  value={dirForm.familyLabel}
                  onChange={(e) => setDirForm((f) => ({ ...f, familyLabel: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">Artist-Facing Tagline</label>
              <input
                type="text"
                value={dirForm.tagline}
                onChange={(e) => setDirForm((f) => ({ ...f, tagline: e.target.value }))}
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">Visual Language Recipe</label>
              <textarea
                rows={2}
                required
                value={dirForm.visualLanguage}
                onChange={(e) => setDirForm((f) => ({ ...f, visualLanguage: e.target.value }))}
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Linework &amp; Shading</label>
                <input
                  type="text"
                  value={dirForm.lineworkAndShading}
                  onChange={(e) => setDirForm((f) => ({ ...f, lineworkAndShading: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Color Strategy</label>
                <input
                  type="text"
                  value={dirForm.colorStrategy}
                  onChange={(e) => setDirForm((f) => ({ ...f, colorStrategy: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Texture &amp; Surface</label>
                <input
                  type="text"
                  value={dirForm.textureNotes}
                  onChange={(e) => setDirForm((f) => ({ ...f, textureNotes: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-theme-muted mb-1">Swatch Hexes (comma-separated)</label>
                <input
                  type="text"
                  value={dirForm.swatchHexes}
                  onChange={(e) => setDirForm((f) => ({ ...f, swatchHexes: e.target.value }))}
                  className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-1.5 text-xs text-theme-main font-mono"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-4 text-xs text-theme-main">
                <select
                  value={dirForm.tierAccess}
                  onChange={(e) => setDirForm((f) => ({ ...f, tierAccess: e.target.value as any }))}
                  className="rounded-lg border border-theme-main bg-theme-main px-2.5 py-1.5 text-xs"
                >
                  <option value="free">Available on Artist Free &amp; Pro</option>
                  <option value="pro">Restricted to Artist Pro</option>
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dirForm.enabled}
                    onChange={(e) => setDirForm((f) => ({ ...f, enabled: e.target.checked }))}
                  />
                  <span>Enabled</span>
                </label>
              </div>
              {canMutate && (
                <button
                  type="submit"
                  disabled={savingDir}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingDir ? "Saving..." : editingDirId ? "Save Direction" : "Create Direction"}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* PROVIDER & SAFETY CONTROLS */}
      {subTab === "config" && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4 max-w-3xl"
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Active Image Model Override
              </label>
              <input
                type="text"
                value={config.preferredModel}
                onChange={(e) => setConfig((c) => (c ? { ...c, preferredModel: e.target.value } : c))}
                placeholder={overview.capabilities.model}
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Daily Workspace Throttle Limit
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={config.dailyThrottlePerWorkspace}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, dailyThrottlePerWorkspace: Number(e.target.value || 40) } : c
                  )
                }
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Max Reference Uploads per Project
              </label>
              <input
                type="number"
                min={1}
                max={8}
                value={config.maxRefUploadsPerProject}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, maxRefUploadsPerProject: Number(e.target.value || 4) } : c
                  )
                }
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-theme-muted mb-1">
                Blocked Safety / Trademark Terms (Comma-Separated)
              </label>
              <input
                type="text"
                value={blockedTermsText}
                onChange={(e) => setBlockedTermsText(e.target.value)}
                placeholder="e.g. trademarked brand names, explicit terms"
                className="w-full rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs text-theme-main"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs text-theme-main pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig((c) => (c ? { ...c, enabled: e.target.checked } : c))}
              />
              <span>Enable Artist Illustrated Artwork Engine</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.allowReferenceUpload}
                onChange={(e) =>
                  setConfig((c) => (c ? { ...c, allowReferenceUpload: e.target.checked } : c))
                }
              />
              <span>Allow Private Reference Image Uploads</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.allowFreeTierGeneration}
                onChange={(e) =>
                  setConfig((c) => (c ? { ...c, allowFreeTierGeneration: e.target.checked } : c))
                }
              />
              <span>Allow Artist Free Tier Within Monthly Cap</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireModerationBeforePublic}
                onChange={(e) =>
                  setConfig((c) =>
                    c ? { ...c, requireModerationBeforePublic: e.target.checked } : c
                  )
                }
              />
              <span>Require Admin Approval Before Applying to Public Releases</span>
            </label>
          </div>

          {canMutate && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingConfig ? "Saving..." : "Save Engine Policy"}</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* MODERATION QUEUE */}
      {subTab === "moderation" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-3">
          {overview.moderationQueue.length === 0 ? (
            <p className="text-xs text-theme-muted">No generated artwork concepts to review yet.</p>
          ) : (
            overview.moderationQueue.map((item) => (
              <div
                key={item.projectId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme-main bg-theme-main p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.latestRevision && (
                    <AdminRevisionThumbnail
                      fileUrl={item.latestRevision.fileUrl}
                      alt={item.projectTitle}
                    />
                  )}
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-theme-main truncate">
                      {item.projectTitle} · {item.artistName}
                    </p>
                    <p className="text-[11px] text-theme-muted">
                      {item.directionName} · v{item.latestRevision?.versionNumber} · Status:{" "}
                      {item.latestRevision?.moderationStatus}
                    </p>
                  </div>
                </div>
                {canMutate && item.latestRevision && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleModerate(item.projectId, item.latestRevision!.id, "approved")
                      }
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleModerate(
                          item.projectId,
                          item.latestRevision!.id,
                          "flagged",
                          "Flagged for brief or content policy review."
                        )
                      }
                      className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300 cursor-pointer"
                    >
                      Flag
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* USAGE & FAILURE LOGS */}
      {subTab === "logs" && (
        <div className="rounded-2xl border border-theme-main bg-theme-card p-4 space-y-2">
          {overview.recentUsageLogs.length === 0 ? (
            <p className="text-xs text-theme-muted">No artwork studio telemetry recorded yet.</p>
          ) : (
            overview.recentUsageLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-theme-main bg-theme-main px-3 py-2 text-xs tabular-nums"
              >
                <div>
                  <span className="font-mono font-bold uppercase text-theme-accent">{log.kind}</span>{" "}
                  <span className="text-theme-muted">
                    ws:{log.workspaceId.slice(0, 10)} · {log.model || "export"}
                  </span>
                  {log.errorMessage && (
                    <span className="text-rose-400 ml-2">({log.errorCode}: {log.errorMessage})</span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-theme-muted">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
