import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import type { ArtistFan, Release } from "../../types";
import {
  Bell,
  Download,
  Mail,
  Plus,
  Search,
  Send,
  Tag,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  AlertCircle,
} from "lucide-react";

interface AudienceProvenanceSummary {
  identifiedConsentedSubscribers: number;
  anonymousFollowers: number;
  measuredPageVisitors30d: number;
  measuredSmartLinkClicks30d: number;
  unavailableExternalPlatforms: Array<{ platform: string; reason: string }>;
}

export const ArtistFanRelationshipPanel: React.FC<{
  workspaceId: string;
  releases: Release[];
  onNotify?: (message: string, type?: "success" | "info" | "error") => void;
  onNavigateTarget?: (section: string, subTab?: string) => void;
}> = ({ workspaceId, releases, onNotify, onNavigateTarget }) => {
  const [fans, setFans] = useState<ArtistFan[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalActive, setTotalActive] = useState(0);
  const [totalUnsubscribed, setTotalUnsubscribed] = useState(0);
  const [followerCount, setFollowerCount] = useState(0);
  const [distinctTags, setDistinctTags] = useState<Array<{ tag: string; count: number }>>([]);
  const [sourceBreakdown, setSourceBreakdown] = useState<Array<{ source: string; count: number }>>([]);
  const [provenance, setProvenance] = useState<AudienceProvenanceSummary | null>(null);
  const [freeLimit, setFreeLimit] = useState(250);
  const [hasPaidEntitlement, setHasPaidEntitlement] = useState(false);

  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [includeUnsubscribed, setIncludeUnsubscribed] = useState(false);

  // Add subscriber state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newTags, setNewTags] = useState("");
  const [newConsent, setNewConsent] = useState(true);
  const [savingFan, setSavingFan] = useState(false);

  // Tag editor state
  const [editingTagsFanId, setEditingTagsFanId] = useState<string | null>(null);
  const [tagsDraft, setTagsDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Release alert composer
  const [showAlertComposer, setShowAlertComposer] = useState(false);
  const [alertReleaseId, setAlertReleaseId] = useState("");
  const [alertTagFilter, setAlertTagFilter] = useState("");
  const [alertSubject, setAlertSubject] = useState("");
  const [alertMessage, setAlertMessage] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);
  const [exporting, setExporting] = useState(false);

  const notify = useCallback(
    (msg: string, type: "success" | "info" | "error" = "info") => {
      onNotify?.(msg, type);
    },
    [onNotify]
  );

  const loadFans = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const res = await api.fans.list(workspaceId, {
        search: search.trim() || undefined,
        tag: selectedTag || undefined,
        includeUnsubscribed,
      });
      setFans(res.fans || []);
      setTotalActive(res.totalActive || 0);
      setTotalUnsubscribed(res.totalUnsubscribed || 0);
      setFollowerCount(res.followerCount || 0);
      setDistinctTags(res.distinctTags || []);
      setSourceBreakdown(res.sourceBreakdown || []);
      setProvenance(res.audienceProvenance || null);
      setFreeLimit(res.freeLimit || 250);
      setHasPaidEntitlement(Boolean(res.hasPaidEntitlement));
    } catch (err: any) {
      notify(err?.message || "Unable to load fan CRM records", "error");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, search, selectedTag, includeUnsubscribed, notify]);

  useEffect(() => {
    void loadFans();
  }, [loadFans]);

  const handleAddFan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newConsent) return;
    setSavingFan(true);
    try {
      await api.fans.create(workspaceId, {
        email: newEmail.trim(),
        name: newName.trim() || undefined,
        city: newCity.trim() || undefined,
        phone: newPhone.trim() || undefined,
        consentMarketing: newConsent,
        tags: newTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        sourcePage: "workspace_entry",
      });
      setNewEmail("");
      setNewName("");
      setNewCity("");
      setNewPhone("");
      setNewTags("");
      setShowAddForm(false);
      await loadFans();
      notify("Consented subscriber added to your fan CRM.", "success");
    } catch (err: any) {
      notify(err?.message || "Failed to add subscriber", "error");
    } finally {
      setSavingFan(false);
    }
  };

  const handleSaveTags = async (fan: ArtistFan) => {
    try {
      await api.fans.update(workspaceId, fan.id, {
        tags: tagsDraft
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setEditingTagsFanId(null);
      await loadFans();
      notify("Subscriber tags updated.", "success");
    } catch (err: any) {
      notify(err?.message || "Unable to update subscriber tags", "error");
    }
  };

  const handleToggleSubscription = async (fan: ArtistFan) => {
    const currentlyActive = fan.status !== "unsubscribed" && fan.consentMarketing;
    try {
      await api.fans.update(workspaceId, fan.id, {
        status: currentlyActive ? "unsubscribed" : "subscribed",
      });
      await loadFans();
      notify(
        currentlyActive
          ? `Marked ${fan.email} as unsubscribed.`
          : `Restored subscription status for ${fan.email}.`,
        "info"
      );
    } catch (err: any) {
      notify(err?.message || "Unable to update subscription status", "error");
    }
  };

  const handleDeleteFan = async (fanId: string) => {
    try {
      await api.fans.remove(workspaceId, fanId);
      setConfirmDeleteId(null);
      await loadFans();
      notify("Fan contact permanently removed.", "info");
    } catch (err: any) {
      notify(err?.message || "Unable to remove fan contact", "error");
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const csv = await api.fans.exportCsv(workspaceId);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `keedohub-fans-${workspaceId}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      notify("Consented fan list CSV exported.", "success");
    } catch (err: any) {
      const message = err?.message || "Export requires a Pro membership.";
      notify(message, "error");
      if (/pro|upgrade/i.test(message) && onNavigateTarget) {
        onNavigateTarget("membership");
      }
    } finally {
      setExporting(false);
    }
  };

  const handleSendAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertSubject.trim() || !alertMessage.trim()) return;
    setSendingAlert(true);
    try {
      const res = await api.fans.sendReleaseAlert(workspaceId, {
        subject: alertSubject.trim(),
        message: alertMessage.trim(),
        releaseId: alertReleaseId || undefined,
        tagFilter: alertTagFilter || undefined,
      });
      setAlertSubject("");
      setAlertMessage("");
      setShowAlertComposer(false);
      notify(
        `Queued release alert for ${res.queuedCount} consented subscribers. ${res.deliveryNote}`,
        "success"
      );
    } catch (err: any) {
      notify(err?.message || "Unable to queue release alert", "error");
    } finally {
      setSendingAlert(false);
    }
  };

  const activeReleases = releases.filter((r) => !r.archived && r.status !== "cancelled");

  return (
    <div className="space-y-4">
      {/* Audience Provenance Breakdown */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
              Audience Development &amp; Fan Ownership
            </p>
            <h2 className="text-lg font-bold text-[var(--bento-text)]">
              Direct Fan Relationships &amp; Source Attribution
            </h2>
            <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
              Direct subscribers, public followers, measured visits, and smart-link clicks are tracked separately so you always know who has opted into updates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[var(--accent-border)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Subscriber</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAlertComposer((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 text-xs font-bold text-white cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Send Release Alert</span>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportCsv()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? "Exporting..." : hasPaidEntitlement ? "Export CSV" : "Export CSV (Pro)"}</span>
            </button>
          </div>
        </div>

        {/* 4 Provenance KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
              Identified Subscribers
            </p>
            <p className="text-2xl font-bold text-[var(--bento-text)]">
              {provenance?.identifiedConsentedSubscribers ?? totalActive}
            </p>
            <p className="text-[11px] text-emerald-400">
              Opted-in email / SMS {!hasPaidEntitlement ? `· ${totalActive}/${freeLimit} Starter` : ""}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
              Public Followers
            </p>
            <p className="text-2xl font-bold text-[var(--bento-text)]">
              {provenance?.anonymousFollowers ?? followerCount}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">Anonymous Artist Page follows</p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
              Page Visitors (30d)
            </p>
            <p className="text-2xl font-bold text-[var(--bento-text)]">
              {provenance?.measuredPageVisitors30d ?? 0}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">KeedoHub measured views</p>
          </div>
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--bento-subtle)]">
              Smart-Link Clicks (30d)
            </p>
            <p className="text-2xl font-bold text-[var(--bento-text)]">
              {provenance?.measuredSmartLinkClicks30d ?? 0}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">Measured outbound DSP clicks</p>
          </div>
        </div>

        {provenance?.unavailableExternalPlatforms && provenance.unavailableExternalPlatforms.length > 0 && (
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[var(--bento-muted)]">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              External DSP listener profiles (Spotify, Apple Music, Audiomack) are unavailable because streaming platforms do not share individual fan contacts with third-party platforms. Only fans who opt in directly appear below.
            </span>
          </div>
        )}

        {sourceBreakdown.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
            <span className="font-mono text-[10px] uppercase text-[var(--bento-subtle)]">Top Signup Sources:</span>
            {sourceBreakdown.slice(0, 5).map((src) => (
              <span
                key={src.source}
                className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-2.5 py-1 font-mono text-[var(--bento-text)] tabular-nums"
              >
                {src.source}: {src.count}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Add Consented Subscriber Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddFan}
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Add Opted-In Subscriber</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Fan email address *"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name (optional)"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="City (e.g. Lagos, London)"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone / SMS (optional)"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="Tags (comma-separated, e.g. vip, merch)"
              className="sm:col-span-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--bento-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={newConsent}
                onChange={(e) => setNewConsent(e.target.checked)}
                required
              />
              <span>I confirm this fan explicitly opted in to receive music &amp; show updates.</span>
            </label>
            <button
              type="submit"
              disabled={savingFan}
              className="min-h-[40px] rounded-xl bg-theme-accent px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {savingFan ? "Saving..." : "Save Subscriber"}
            </button>
          </div>
        </form>
      )}

      {/* Release Alert Composer */}
      {showAlertComposer && (
        <form
          onSubmit={handleSendAlert}
          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                Send Release Alert to Consented Subscribers ({totalActive})
              </h3>
              <p className="text-[11px] text-[var(--bento-muted)]">
                Only active subscribers who have given marketing consent and have not unsubscribed will be included.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAlertComposer(false)}
              className="text-xs font-semibold text-[var(--bento-muted)] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <select
              value={alertReleaseId}
              onChange={(e) => {
                const val = e.target.value;
                setAlertReleaseId(val);
                const rel = activeReleases.find((r) => r.id === val);
                if (rel && !alertSubject.trim()) {
                  setAlertSubject(`New Music: ${rel.title}`);
                }
              }}
              aria-label="Select release for fan alert"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            >
              <option value="">General artist announcement (no single release)</option>
              {activeReleases.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.releaseType})
                </option>
              ))}
            </select>
            <select
              value={alertTagFilter}
              onChange={(e) => setAlertTagFilter(e.target.value)}
              aria-label="Segment tag filter"
              className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-[var(--bento-text)]"
            >
              <option value="">All consented subscribers ({totalActive})</option>
              {distinctTags.map((item) => (
                <option key={item.tag} value={item.tag}>
                  Segment tag: #{item.tag} ({item.count})
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            maxLength={140}
            value={alertSubject}
            onChange={(e) => setAlertSubject(e.target.value)}
            placeholder="Email subject line *"
            className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
          />
          <textarea
            required
            rows={3}
            maxLength={2000}
            value={alertMessage}
            onChange={(e) => setAlertMessage(e.target.value)}
            placeholder="Share your release link, story, or ticket note for your direct supporters *"
            className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] p-3 text-xs text-[var(--bento-text)]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingAlert}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingAlert ? "Queueing..." : "Queue Release Alert"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Segment Filters + Subscriber List */}
      <section className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--bento-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscribers by email, name, city, or source..."
              className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] pl-9 pr-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {distinctTags.length > 0 && (
              <select
                value={selectedTag}
                onChange={(e) => setSelectedTag(e.target.value)}
                aria-label="Filter subscribers by tag"
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3 py-2 text-xs text-[var(--bento-text)]"
              >
                <option value="">All Tags ({distinctTags.length})</option>
                {distinctTags.map((item) => (
                  <option key={item.tag} value={item.tag}>
                    #{item.tag} ({item.count})
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--bento-muted)] cursor-pointer px-2">
              <input
                type="checkbox"
                checked={includeUnsubscribed}
                onChange={(e) => setIncludeUnsubscribed(e.target.checked)}
              />
              <span>Show unsubscribed ({totalUnsubscribed})</span>
            </label>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-[var(--bento-muted)] py-6 text-center">Loading fan records...</p>
        ) : fans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--bento-border)] bg-[var(--bento-elevated)] p-6 text-center space-y-2">
            <Users className="w-6 h-6 text-[var(--bento-muted)] mx-auto" />
            <p className="text-sm font-bold text-[var(--bento-text)]">No matching subscribers yet</p>
            <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
              Share your public Artist Page or Release Smart Link to collect consented fans directly, or add contacts you already own.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {fans.map((fan) => {
              const linkedReleaseTitle = fan.releaseId
                ? releases.find((r) => r.id === fan.releaseId)?.title
                : undefined;
              const isSubscribed = fan.status !== "unsubscribed" && fan.consentMarketing;
              return (
              <div
                key={fan.id}
                className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[var(--bento-subtle)] shrink-0" />
                    <span className="font-bold text-[var(--bento-text)]">{fan.email}</span>
                    {fan.name && <span className="text-[var(--bento-muted)]">· {fan.name}</span>}
                    {fan.city && <span className="text-[var(--bento-subtle)]">· {fan.city}</span>}
                    <span
                      className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded border ${
                        isSubscribed
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-zinc-600/40 bg-zinc-500/10 text-[var(--bento-subtle)]"
                      }`}
                    >
                      {isSubscribed ? "Consented" : "Unsubscribed"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--bento-subtle)]">
                    <span>Source: {fan.utmSource || fan.sourcePage || "artist_profile"}</span>
                    {fan.utmCampaign && <span>· Campaign: {fan.utmCampaign}</span>}
                    {linkedReleaseTitle && <span>· Release: {linkedReleaseTitle}</span>}
                    {fan.tags && fan.tags.length > 0 && (
                      <span className="text-[var(--bento-muted)]">
                        · Tags: {fan.tags.map((t) => `#${t}`).join(" ")}
                      </span>
                    )}
                  </div>

                  {editingTagsFanId === fan.id && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      <input
                        type="text"
                        value={tagsDraft}
                        onChange={(e) => setTagsDraft(e.target.value)}
                        placeholder="Comma-separated tags"
                        className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-input)] px-2.5 py-1 text-xs text-[var(--bento-text)]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveTags(fan)}
                        className="rounded-lg bg-theme-accent px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Save Tags
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTagsFanId(null)}
                        className="text-[11px] text-[var(--bento-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTagsFanId(fan.id);
                      setTagsDraft((fan.tags || []).join(", "));
                    }}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Tag className="w-3 h-3" /> Tags
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleSubscription(fan)}
                    className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {fan.status !== "unsubscribed" ? (
                      <>
                        <UserMinus className="w-3 h-3" /> Unsubscribe
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3 h-3" /> Resubscribe
                      </>
                    )}
                  </button>
                  {confirmDeleteId === fan.id ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteFan(fan.id)}
                      className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Confirm Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(fan.id)}
                      className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] p-1.5 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                      aria-label={`Remove ${fan.email}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
