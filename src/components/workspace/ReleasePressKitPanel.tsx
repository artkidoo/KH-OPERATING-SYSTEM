import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Save,
} from "lucide-react";
import { api } from "../../services/api";
import type { Release, ReleasePressKitConfig } from "../../types";

export const ReleasePressKitPanel: React.FC<{
  workspaceId: string;
  release: Release;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  onUpdated?: () => Promise<void> | void;
}> = ({ workspaceId, release, onNotify, onUpdated }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publicReleaseEnabled, setPublicReleaseEnabled] = useState(false);
  const [publicSlug, setPublicSlug] = useState<string | null>(null);
  const [availableAssets, setAvailableAssets] = useState<
    Array<{ key: string; label: string; url: string; width?: number; height?: number }>
  >([]);
  const [form, setForm] = useState<ReleasePressKitConfig>({
    enabled: false,
    headlineNote: "",
    approvedContactName: "",
    approvedContactEmail: "",
    approvedContactRole: "",
    approvedAssetUrls: [],
    showArtistBio: true,
    showSongStory: true,
    showTracklist: true,
    showCredits: true,
    showSocialLinks: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.releaseDistribution.getPressKit(workspaceId, release.id);
      setPublicReleaseEnabled(res.publicReleaseEnabled);
      setPublicSlug(res.publicSlug);
      setAvailableAssets(res.availablePromoAssets || []);
      setForm({
        enabled: Boolean(res.config?.enabled),
        headlineNote: res.config?.headlineNote || "",
        approvedContactName: res.config?.approvedContactName || "",
        approvedContactEmail: res.config?.approvedContactEmail || "",
        approvedContactRole: res.config?.approvedContactRole || "",
        approvedAssetUrls: Array.isArray(res.config?.approvedAssetUrls)
          ? res.config.approvedAssetUrls
          : (res.availablePromoAssets || []).map((a) => a.url),
        showArtistBio: res.config?.showArtistBio !== false,
        showSongStory: res.config?.showSongStory !== false,
        showTracklist: res.config?.showTracklist !== false,
        showCredits: res.config?.showCredits !== false,
        showSocialLinks: res.config?.showSocialLinks !== false,
      });
    } catch (err: any) {
      onNotify(err?.message || "Failed to load press kit settings.", "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, release.id, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.releaseDistribution.updatePressKit(workspaceId, release.id, form);
      onNotify("Release press kit settings saved.", "success");
      await load();
      await onUpdated?.();
    } catch (err: any) {
      onNotify(err?.message || "Could not save press kit settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleAsset = (url: string) => {
    setForm((prev) => {
      const current = prev.approvedAssetUrls || [];
      return {
        ...prev,
        approvedAssetUrls: current.includes(url)
          ? current.filter((u) => u !== url)
          : [...current, url],
      };
    });
  };

  const pressKitPath = publicSlug ? `/r/${encodeURIComponent(publicSlug)}/press-kit` : null;
  const fullUrl =
    pressKitPath && typeof window !== "undefined"
      ? `${window.location.origin}${pressKitPath}`
      : pressKitPath || "";

  if (loading) {
    return (
      <div className="bento-card p-5 flex items-center gap-2 text-xs text-[var(--bento-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[#FF1E1E]" />
        <span>Loading release press kit...</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="bento-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#FF1E1E] font-bold inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Shareable Release Press Kit
          </p>
          <p className="text-xs text-[var(--bento-muted)] max-w-xl">
            Built solely from Artist DNA, approved release metadata, release-owned approved promo images, and optional contact details you approve below. Never exposes master audio or splits.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(form.enabled)}
            onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
          />
          <span>Publish Press Kit</span>
        </label>
      </div>

      {!publicReleaseEnabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Enable the public release smart link page first before the public URL <span className="font-mono">/r/:slug/press-kit</span> can be viewed by press or curators.
        </div>
      )}

      {publicReleaseEnabled && form.enabled && pressKitPath && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono text-emerald-200 truncate">{pressKitPath}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(fullUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                } catch {
                  // ignore
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 px-2.5 py-1 text-[11px] font-bold text-emerald-100 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? "Copied" : "Copy Link"}</span>
            </button>
            <a
              href={pressKitPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              <span>Open</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
            Approved One-Line Press Note (optional)
          </label>
          <input
            type="text"
            maxLength={240}
            value={form.headlineNote || ""}
            onChange={(e) => setForm((p) => ({ ...p, headlineNote: e.target.value }))}
            placeholder="Short factual note about this release for press/curators"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
            Approved Contact Name (optional)
          </label>
          <input
            type="text"
            value={form.approvedContactName || ""}
            onChange={(e) => setForm((p) => ({ ...p, approvedContactName: e.target.value }))}
            placeholder="Management or PR contact"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
            Approved Contact Email (optional)
          </label>
          <input
            type="email"
            value={form.approvedContactEmail || ""}
            onChange={(e) => setForm((p) => ({ ...p, approvedContactEmail: e.target.value }))}
            placeholder="press@yourdomain.com"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
            Contact Role (optional)
          </label>
          <input
            type="text"
            value={form.approvedContactRole || ""}
            onChange={(e) => setForm((p) => ({ ...p, approvedContactRole: e.target.value }))}
            placeholder="Manager / Publicist / Direct"
            className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-[var(--bento-text)]">
        {[
          { key: "showArtistBio" as const, label: "Artist Bio" },
          { key: "showSongStory" as const, label: "Release Story" },
          { key: "showTracklist" as const, label: "Tracklist" },
          { key: "showCredits" as const, label: "Credits" },
          { key: "showSocialLinks" as const, label: "Social Links" },
        ].map((item) => (
          <label key={item.key} className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form[item.key])}
              onChange={(e) => setForm((p) => ({ ...p, [item.key]: e.target.checked }))}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      {availableAssets.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[var(--bento-border)]">
          <p className="text-[11px] font-bold text-[var(--bento-text)]">
            Approved Release Promo Images ({(form.approvedAssetUrls || []).length}/{availableAssets.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {availableAssets.map((a) => {
              const selected = (form.approvedAssetUrls || []).includes(a.url);
              return (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => toggleAsset(a.url)}
                  className={`text-left rounded-xl border p-1.5 space-y-1 transition-all cursor-pointer ${
                    selected
                      ? "border-[#FF1E1E] bg-[#FF1E1E]/10"
                      : "border-[var(--bento-border)] bg-[var(--bento-bg)] opacity-60 hover:opacity-100"
                  }`}
                >
                  <div className="aspect-square rounded-lg overflow-hidden bg-zinc-900">
                    <img src={a.url} alt={a.label} className="w-full h-full object-cover" />
                  </div>
                  <p className="text-[10px] font-semibold text-[var(--bento-text)] truncate">{a.label}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-[var(--bento-border)]">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF1E1E] hover:bg-red-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{saving ? "Saving..." : "Save Press Kit"}</span>
        </button>
      </div>
    </form>
  );
};
