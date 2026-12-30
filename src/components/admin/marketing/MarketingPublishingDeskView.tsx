import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingContentItemRecord,
  MarketingIntegrationStatusItem,
  MarketingPlatformFormat,
  MarketingPublishChannel,
  MarketingPublishJobRecord,
  MarketingPublishJobStatus,
} from "../../../types";
import { ALL_FORMAT_ORDER, FORMAT_SHORT } from "./marketingHelpers";

interface MarketingPublishingDeskViewProps {
  items: MarketingContentItemRecord[];
  canMutate: boolean;
  onOpenWorkshop: (itemId: string) => void;
  onFlash: (msg: string) => void;
}

const CHANNELS: Array<{ id: MarketingPublishChannel; label: string }> = [
  { id: "facebook_page", label: "Facebook Page" },
  { id: "instagram_business", label: "Instagram Business" },
  { id: "whatsapp_status", label: "WhatsApp Status" },
  { id: "x", label: "X (Twitter)" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
];

const JOB_STATUS_ORDER: MarketingPublishJobStatus[] = [
  "draft",
  "ready_for_review",
  "approved",
  "scheduled",
  "manual_share",
  "published",
  "failed",
];

const JOB_STATUS_STYLE: Record<MarketingPublishJobStatus, string> = {
  draft: "text-theme-muted border-theme-main",
  ready_for_review: "text-amber-500 border-amber-500/40",
  approved: "text-emerald-500 border-emerald-500/40",
  scheduled: "text-sky-500 border-sky-500/40",
  manual_share: "text-amber-400 border-amber-400/40",
  published: "text-emerald-400 border-emerald-500/50",
  failed: "text-[#FF1E1E] border-[#FF1E1E]/50",
};

export const MarketingPublishingDeskView: React.FC<MarketingPublishingDeskViewProps> = ({
  items,
  canMutate,
  onOpenWorkshop,
  onFlash,
}) => {
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<MarketingPublishJobRecord[]>([]);
  const [integrations, setIntegrations] = useState<MarketingIntegrationStatusItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [newContentId, setNewContentId] = useState<string>(items[0]?.id || "");
  const [newChannel, setNewChannel] = useState<MarketingPublishChannel>("facebook_page");
  const [newFormat, setNewFormat] = useState<MarketingPlatformFormat>("fb_feed_1x1");
  const [newSchedule, setNewSchedule] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.khMarketing.getPublishing();
      setJobs(res.jobs || []);
      setIntegrations(res.integrations || []);
    } catch (err: any) {
      onFlash(err?.message || "Failed to load Publishing Desk");
    } finally {
      setLoading(false);
    }
  }, [onFlash]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !newContentId) return;
    setCreating(true);
    try {
      await api.khMarketing.createPublishJob({
        contentItemId: newContentId,
        channel: newChannel,
        format: newFormat,
        scheduledFor: newSchedule || undefined,
      });
      setNewSchedule("");
      await load();
      onFlash("Queued publishing job for review.");
    } catch (err: any) {
      onFlash(err?.message || "Could not create publishing job.");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateStatus = async (
    jobId: string,
    status: MarketingPublishJobStatus,
    confirmedManuallyPublished = false
  ) => {
    try {
      await api.khMarketing.updatePublishJob(jobId, { status, confirmedManuallyPublished });
      await load();
      onFlash(
        confirmedManuallyPublished
          ? "Confirmed as manually published."
          : `Updated job to ${status.replace(/_/g, " ")}.`
      );
    } catch (err: any) {
      onFlash(err?.message || "Failed to update job.");
    }
  };

  const handlePublishAttempt = async (job: MarketingPublishJobRecord) => {
    try {
      await api.khMarketing.publishJob(job.id);
      await load();
      onFlash(`Published "${job.contentTitle}" via connected API.`);
    } catch (err: any) {
      await load();
      onFlash(err?.message || "Channel not connected — switched to Manual Share.");
    }
  };

  const handleCopyCaption = async (job: MarketingPublishJobRecord) => {
    const text = [job.caption, (job.hashtags || []).join(" ")].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      onFlash("Copied caption and hashtags.");
    } catch {
      onFlash("Clipboard blocked — copy manually.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.khMarketing.deletePublishJob(id);
      await load();
      onFlash("Removed publish job.");
    } catch (err: any) {
      onFlash(err?.message || "Could not delete job.");
    }
  };

  const filteredJobs =
    statusFilter === "all" ? jobs : jobs.filter((j) => j.status === statusFilter);

  const shareUrlFor = (job: MarketingPublishJobRecord) => {
    const text = encodeURIComponent(
      [job.caption, (job.hashtags || []).join(" ")].filter(Boolean).join("\n\n")
    );
    if (job.channel === "whatsapp_status") return `https://api.whatsapp.com/send?text=${text}`;
    if (job.channel === "x") return `https://twitter.com/intent/tweet?text=${text}`;
    if (job.channel === "facebook_page") {
      return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent("https://keedohub.com.ng")}&quote=${text}`;
    }
    if (job.channel === "instagram_business") return "https://www.instagram.com/";
    if (job.channel === "tiktok") return "https://www.tiktok.com/upload";
    return "https://studio.youtube.com/";
  };

  return (
    <div className="space-y-5">
      {/* Honest Integration Posture Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold tracking-tight text-theme-main">
              Channel Connection Status
            </h3>
            <p className="text-xs text-theme-muted mt-0.5">
              Nothing is silently marked Published without a confirmed API post ID or explicit manual confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-theme-main bg-theme-card text-theme-muted hover:text-theme-main inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {integrations.map((intg) => (
            <div
              key={intg.id}
              className="bg-theme-card border border-theme-main rounded-xl p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-theme-main">{intg.label}</span>
                <span
                  className={`text-[10px] font-mono uppercase tracking-wider ${
                    intg.connected
                      ? "text-emerald-500"
                      : intg.mode === "manual_handoff"
                      ? "text-amber-500"
                      : "text-theme-muted"
                  }`}
                >
                  {intg.connected
                    ? "Connected"
                    : intg.mode === "manual_handoff"
                    ? "Manual Handoff"
                    : "Not Connected"}
                </span>
              </div>
              <p className="text-[11px] text-theme-muted leading-snug">{intg.capabilityNote}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Queue New Publish Job */}
      {canMutate && (
        <form
          onSubmit={handleCreate}
          className="bg-theme-card border border-theme-main rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs"
        >
          <label className="md:col-span-4 space-y-1">
            <span className="font-semibold text-theme-main">Marketing Post</span>
            <select
              value={newContentId}
              onChange={(e) => setNewContentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>{it.title}</option>
              ))}
            </select>
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-semibold text-theme-main">Channel</span>
            <select
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value as MarketingPublishChannel)}
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {CHANNELS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-semibold text-theme-main">Format</span>
            <select
              value={newFormat}
              onChange={(e) => setNewFormat(e.target.value as MarketingPlatformFormat)}
              className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            >
              {ALL_FORMAT_ORDER.map((f) => (
                <option key={f} value={f}>{FORMAT_SHORT[f]}</option>
              ))}
            </select>
          </label>
          <label className="md:col-span-2 space-y-1">
            <span className="font-semibold text-theme-main">Schedule (optional)</span>
            <input
              type="date"
              value={newSchedule}
              onChange={(e) => setNewSchedule(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            />
          </label>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={creating || !newContentId}
              className="w-full px-3 py-2 rounded-lg bg-[#FF1E1E] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Queue Job</span>
            </button>
          </div>
        </form>
      )}

      {/* Status Filter + Jobs Queue */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums ${
              statusFilter === "all"
                ? "bg-[#FF1E1E] text-white"
                : "bg-theme-card border border-theme-main text-theme-muted hover:text-theme-main"
            }`}
          >
            All ({jobs.length})
          </button>
          {JOB_STATUS_ORDER.map((st) => {
            const count = jobs.filter((j) => j.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer tabular-nums capitalize ${
                  statusFilter === st
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-theme-card border border-theme-main text-theme-muted hover:text-theme-main"
                }`}
              >
                {st.replace(/_/g, " ")} ({count})
              </button>
            );
          })}
        </div>

        {filteredJobs.length === 0 ? (
          <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
            No publishing jobs in this queue yet. Queue a post above to route it through human approval.
          </div>
        ) : (
          <div className="divide-y divide-theme-main border border-theme-main rounded-xl bg-theme-card overflow-hidden">
            {filteredJobs.map((job) => (
              <div
                key={job.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase">
                    <span className={`px-1.5 py-0.5 border rounded ${JOB_STATUS_STYLE[job.status]}`}>
                      {job.status.replace(/_/g, " ")}
                    </span>
                    <span className="text-theme-muted">{job.channel.replace(/_/g, " ")}</span>
                    <span className="text-theme-muted">· {FORMAT_SHORT[job.format] || job.format}</span>
                    {job.scheduledFor && (
                      <span className="text-theme-muted tabular-nums">· {job.scheduledFor}</span>
                    )}
                    {job.externalPostId && (
                      <span className="text-emerald-500">· ID: {job.externalPostId}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenWorkshop(job.contentItemId)}
                    className="text-sm font-bold text-theme-main hover:text-[#FF1E1E] text-left cursor-pointer"
                  >
                    {job.contentTitle}
                  </button>
                  <p className="text-xs text-theme-muted line-clamp-1">{job.caption}</p>
                  {(job.errorMessage || job.notes) && (
                    <p className="text-[11px] text-amber-500">
                      {job.errorMessage || job.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => handleCopyCaption(job)}
                    className="px-2.5 py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </button>
                  <a
                    href={shareUrlFor(job)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </a>
                  {canMutate && (job.status === "draft" || job.status === "ready_for_review") && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(job.id, "approved")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  )}
                  {canMutate && (job.status === "approved" || job.status === "scheduled") && (
                    <button
                      type="button"
                      onClick={() => handlePublishAttempt(job)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FF1E1E] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish</span>
                    </button>
                  )}
                  {canMutate && job.status === "manual_share" && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(job.id, "published", true)}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-500/50 text-emerald-500 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Posted</span>
                    </button>
                  )}
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => handleDelete(job.id)}
                      className="p-1.5 text-theme-muted hover:text-[#FF1E1E] cursor-pointer"
                      aria-label="Delete publish job"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
