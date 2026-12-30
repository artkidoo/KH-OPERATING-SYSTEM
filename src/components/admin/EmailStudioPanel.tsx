import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Eye,
  History,
  Lock,
  Mail,
  MailCheck,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Smartphone,
  Undo2,
} from "lucide-react";
import { api } from "../../services/api";
import type { SystemAdminRole } from "../../types";
import { AdminPanelGridSkeleton } from "../skeletons/ModuleSkeletons";

interface EmailStudioPanelProps {
  currentUserRole: SystemAdminRole;
  onRefreshStats?: () => void;
  onNotify?: (msg: string, type?: "success" | "error" | "info") => void;
}

interface TemplateDraft {
  subject: string;
  preheader: string;
  headline: string;
  body: string;
  ctaLabel: string;
  footerNote: string;
  changeNote: string;
}

type StudioSection = "templates" | "delivery";

export const EmailStudioPanel: React.FC<EmailStudioPanelProps> = ({
  currentUserRole,
  onRefreshStats,
  onNotify,
}) => {
  const canEdit = currentUserRole === "super_admin" || currentUserRole === "admin";

  const [section, setSection] = useState<StudioSection>("templates");
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Array<{ id: string; label: string; description: string }>>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [mappingAudit, setMappingAudit] = useState<any | null>(null);
  const [provider, setProvider] = useState<{
    activeProvider: string;
    mode: string;
    status: string;
    isTestMode: boolean;
    configuredTestRecipient: string | null;
    fromAddress: string | null;
    issues: string[];
  } | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);

  const [draft, setDraft] = useState<TemplateDraft>({
    subject: "",
    preheader: "",
    headline: "",
    body: "",
    ctaLabel: "",
    footerNote: "",
    changeNote: "",
  });
  const [dirty, setDirty] = useState(false);

  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewFormat, setPreviewFormat] = useState<"html" | "text">("html");
  const [preview, setPreview] = useState<{
    subject: string;
    html: string;
    text: string;
    usedOverride: boolean;
    versionNumber: number;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [testSending, setTestSending] = useState(false);
  const [testOutcome, setTestOutcome] = useState<{ tone: "ok" | "warn" | "err"; message: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Delivery monitor state
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [deliveryHealth, setDeliveryHealth] = useState<any | null>(null);
  const [outboxRecords, setOutboxRecords] = useState<any[]>([]);
  const [retryingOutbox, setRetryingOutbox] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.admin.emailStudio.listTemplates();
      setCategories(res.categories || []);
      setTemplates(res.templates || []);
      setMappingAudit(res.mappingAudit || null);
      setProvider(res.provider || null);
      setSelectedId((prev) => {
        if (prev && res.templates.some((t) => t.id === prev)) return prev;
        return res.templates[0]?.id || null;
      });
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to load Email Studio templates.", "error");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const loadDeliveryMonitor = useCallback(async () => {
    setDeliveryLoading(true);
    try {
      const res = await api.admin.emailStudio.getDeliveryHealth();
      setDeliveryHealth(res.health || null);
      setOutboxRecords(res.outboxRecords || []);
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to load email delivery monitor.", "error");
    } finally {
      setDeliveryLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadCatalog();
    void loadDeliveryMonitor();
  }, [loadCatalog, loadDeliveryMonitor]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) || null,
    [templates, selectedId]
  );

  // Sync draft and load versions + preview whenever selected template changes
  useEffect(() => {
    if (!selectedTemplate) return;
    setDraft({
      subject: selectedTemplate.activeContent?.subject || "",
      preheader: selectedTemplate.activeContent?.preheader || "",
      headline: selectedTemplate.activeContent?.headline || "",
      body: selectedTemplate.activeContent?.body || "",
      ctaLabel: selectedTemplate.activeContent?.ctaLabel || "",
      footerNote: selectedTemplate.activeContent?.footerNote || "",
      changeNote: "",
    });
    setDirty(false);
    setTestOutcome(null);
    setPreviewError(null);

    let cancelled = false;
    setLoadingVersions(true);
    setPreviewLoading(true);

    Promise.all([
      api.admin.emailStudio.getTemplate(selectedTemplate.id),
      api.admin.emailStudio.previewTemplate(selectedTemplate.id),
    ])
      .then(([detailRes, previewRes]) => {
        if (cancelled) return;
        setVersions(detailRes.versions || []);
        setPreview(previewRes.preview || null);
      })
      .catch((err: any) => {
        if (!cancelled) setPreviewError(err?.message || "Failed to render preview.");
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingVersions(false);
          setPreviewLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTemplate?.id]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (selectedCategory !== "all" && t.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.mappedEvents || []).some((e: string) => e.toLowerCase().includes(q))
      );
    });
  }, [templates, selectedCategory, searchQuery]);

  const updateDraftField = (key: keyof TemplateDraft, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const insertVariable = (token: string) => {
    updateDraftField("body", `${draft.body}${draft.body.endsWith(" ") || !draft.body ? "" : " "}{{${token}}}`);
  };

  const handleRefreshPreview = async () => {
    if (!selectedTemplate) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await api.admin.emailStudio.previewTemplate(selectedTemplate.id, {
        subject: draft.subject,
        preheader: draft.preheader,
        headline: draft.headline,
        body: draft.body,
        ctaLabel: draft.ctaLabel,
        footerNote: draft.footerNote,
      });
      setPreview(res.preview);
    } catch (err: any) {
      setPreviewError(err?.message || "Preview validation failed.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedTemplate || !canEdit) return;
    setSaving(true);
    setPreviewError(null);
    try {
      const res = await api.admin.emailStudio.publishTemplate(selectedTemplate.id, {
        subject: draft.subject,
        preheader: draft.preheader,
        headline: draft.headline,
        body: draft.body,
        ctaLabel: draft.ctaLabel,
        footerNote: draft.footerNote,
        changeNote: draft.changeNote.trim() || undefined,
      });
      setVersions(res.versions || []);
      setDirty(false);
      setDraft((prev) => ({ ...prev, changeNote: "" }));
      onNotify?.(`Published "${selectedTemplate.name}" v${res.version?.versionNumber}.`, "success");
      await loadCatalog();
      await handleRefreshPreview();
    } catch (err: any) {
      const msg = err?.message || "Failed to publish template.";
      setPreviewError(msg);
      onNotify?.(msg, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRollbackVersion = async (versionId: string, versionNumber: number) => {
    if (!selectedTemplate || !canEdit) return;
    setRollingBack(true);
    try {
      const res = await api.admin.emailStudio.rollbackTemplate(selectedTemplate.id, {
        mode: "version",
        versionId,
      });
      setVersions(res.versions || []);
      onNotify?.(`Rolled back "${selectedTemplate.name}" to v${versionNumber}.`, "success");
      await loadCatalog();
      if (res.override) {
        setDraft({
          subject: res.override.subject || "",
          preheader: res.override.preheader || "",
          headline: res.override.headline || "",
          body: res.override.body || "",
          ctaLabel: res.override.ctaLabel || "",
          footerNote: res.override.footerNote || "",
          changeNote: "",
        });
        setDirty(false);
      }
      const pRes = await api.admin.emailStudio.previewTemplate(selectedTemplate.id);
      setPreview(pRes.preview);
    } catch (err: any) {
      onNotify?.(err?.message || "Rollback failed.", "error");
    } finally {
      setRollingBack(false);
    }
  };

  const handleResetDefault = async () => {
    if (!selectedTemplate || !canEdit) return;
    setRollingBack(true);
    try {
      const res = await api.admin.emailStudio.rollbackTemplate(selectedTemplate.id, {
        mode: "default",
      });
      setVersions(res.versions || []);
      setDraft({
        subject: selectedTemplate.defaults?.subject || "",
        preheader: selectedTemplate.defaults?.preheader || "",
        headline: selectedTemplate.defaults?.headline || "",
        body: selectedTemplate.defaults?.body || "",
        ctaLabel: selectedTemplate.defaults?.ctaLabel || "",
        footerNote: selectedTemplate.defaults?.footerNote || "",
        changeNote: "",
      });
      setDirty(false);
      onNotify?.(`Reset "${selectedTemplate.name}" to built-in default template.`, "success");
      await loadCatalog();
      const pRes = await api.admin.emailStudio.previewTemplate(selectedTemplate.id);
      setPreview(pRes.preview);
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to reset template.", "error");
    } finally {
      setRollingBack(false);
    }
  };

  const handleSendTest = async () => {
    if (!selectedTemplate || !canEdit) return;
    setTestSending(true);
    setTestOutcome(null);
    try {
      const res = await api.admin.emailStudio.sendTestEmail(selectedTemplate.id, {
        draft: dirty
          ? {
              subject: draft.subject,
              preheader: draft.preheader,
              headline: draft.headline,
              body: draft.body,
              ctaLabel: draft.ctaLabel,
              footerNote: draft.footerNote,
            }
          : undefined,
      });
      const tone =
        res.status === "delivered" || res.status === "test_sent"
          ? "ok"
          : res.status === "simulated" || res.status === "disabled"
          ? "warn"
          : "err";
      setTestOutcome({ tone, message: res.message });
      onNotify?.(res.message, tone === "ok" ? "success" : tone === "warn" ? "info" : "error");
      await loadDeliveryMonitor();
    } catch (err: any) {
      const msg = err?.message || "Test send failed.";
      setTestOutcome({ tone: "err", message: msg });
      onNotify?.(msg, "error");
    } finally {
      setTestSending(false);
    }
  };

  const handleRetryFailedOutbox = async () => {
    if (!canEdit) return;
    setRetryingOutbox(true);
    try {
      const res = await api.admin.notifications.retryFailed();
      onNotify?.(
        `Retried ${res.retried} failed deliveries (${res.sent} sent, ${res.failed} failed).`,
        "info"
      );
      await loadDeliveryMonitor();
      onRefreshStats?.();
    } catch (err: any) {
      onNotify?.(err?.message || "Failed to retry outbox deliveries.", "error");
    } finally {
      setRetryingOutbox(false);
    }
  };

  if (loading && templates.length === 0) {
    return <AdminPanelGridSkeleton panels={4} />;
  }

  const failedCount =
    (deliveryHealth?.stats?.failed || 0) + (deliveryHealth?.stats?.deadLetter || 0);

  return (
    <div className="space-y-5">
      {/* Studio Header Bar */}
      <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-[var(--bento-text)] inline-flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-[#FF1E1E]" />
              <span>Resend Transactional Email Studio</span>
            </span>
            <span className="font-mono text-[11px] uppercase text-[var(--bento-muted)]">
              Provider: {provider?.activeProvider || "none"} · Mode: {provider?.mode || "disabled"}
            </span>
            {mappingAudit && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--bento-muted)]">
                {mappingAudit.totalTemplates} templates · {mappingAudit.unmappedEvents?.length || 0} unmapped events
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--bento-muted)]">
            {provider?.configuredTestRecipient
              ? `Authorized test inbox: ${provider.configuredTestRecipient}. Test sending is strictly restricted to this inbox.`
              : "Test sending is locked until EMAIL_TEST_RECIPIENT is configured on the server. SendGrid is not implemented — Resend is the sole email provider."}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-1 self-start">
          <button
            type="button"
            onClick={() => setSection("templates")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              section === "templates"
                ? "bg-[#FF1E1E] text-white font-semibold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Templates &amp; Editor</span>
          </button>
          <button
            type="button"
            onClick={() => setSection("delivery")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              section === "delivery"
                ? "bg-[#FF1E1E] text-white font-semibold"
                : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
            }`}
          >
            <MailCheck className="w-3.5 h-3.5" />
            <span>Delivery Monitor</span>
            {failedCount > 0 && (
              <span className="font-mono tabular-nums text-[10px] opacity-90">({failedCount})</span>
            )}
          </button>
        </div>
      </div>

      {/* SECTION A: TEMPLATES, EDITOR, PREVIEW, TEST SEND, VERSION HISTORY */}
      {section === "templates" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Rail: Template Library */}
          <aside className="xl:col-span-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
            <div className="p-3 border-b border-[var(--bento-border)] space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--bento-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates or events…"
                  className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none focus:border-[#FF1E1E]"
                />
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter email templates by category"
                className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
              >
                <option value="all">All categories ({templates.length})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({templates.filter((t) => t.category === cat.id).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[680px] overflow-y-auto divide-y divide-[var(--bento-border)]">
              {filteredTemplates.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--bento-muted)]">
                  No templates match your filter.
                </div>
              ) : (
                filteredTemplates.map((tpl) => {
                  const active = tpl.id === selectedId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedId(tpl.id)}
                      className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                        active
                          ? "bg-[#FF1E1E]/10 border-l-2 border-l-[#FF1E1E]"
                          : "hover:bg-[var(--bento-elevated)]/40 border-l-2 border-l-transparent"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--bento-text)] leading-snug">
                          {tpl.name}
                        </span>
                        {tpl.isCustomized && (
                          <span className="font-mono text-[10px] text-emerald-500 shrink-0 tabular-nums">
                            v{tpl.currentVersion}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[var(--bento-muted)]">
                        <span className="font-mono truncate">{tpl.id}</span>
                        <span className="shrink-0 capitalize">
                          {categories.find((c) => c.id === tpl.category)?.label || tpl.category}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Center & Right: Editor + Live Preview + History */}
          {selectedTemplate ? (
            <div className="xl:col-span-9 space-y-4">
              {/* Editor Card */}
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--bento-text)]">
                        {selectedTemplate.name}
                      </h2>
                      <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                        {selectedTemplate.isCustomized
                          ? `Published override v${selectedTemplate.currentVersion}`
                          : "Built-in audited default"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--bento-muted)]">
                      {selectedTemplate.description}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--bento-muted)]">
                      Events: {(selectedTemplate.mappedEvents || []).join(", ")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHistory((s) => !s)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>History ({versions.length})</span>
                    </button>
                    {canEdit && selectedTemplate.isCustomized && (
                      <button
                        type="button"
                        disabled={rollingBack}
                        onClick={() => void handleResetDefault()}
                        className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-muted)] hover:text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>Reset Default</span>
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        disabled={saving || !dirty}
                        onClick={() => void handlePublish()}
                        className="px-3.5 py-1.5 rounded-lg bg-[#FF1E1E] hover:bg-[#e01919] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{saving ? "Publishing…" : "Publish Update"}</span>
                      </button>
                    )}
                  </div>
                </div>

                {!canEdit && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Read-only mode: Support role can preview templates and monitor deliveries, while Admin / Super Admin can edit and send tests.</span>
                  </div>
                )}

                {previewError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{previewError}</span>
                  </div>
                )}

                {/* Form Fields + Variable Picker */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                      Subject Line
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.subject}
                      onChange={(e) => updateDraftField("subject", e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                      Headline
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.headline}
                      onChange={(e) => updateDraftField("headline", e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                      Preheader (Inbox snippet)
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.preheader}
                      onChange={(e) => updateDraftField("preheader", e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                    />
                  </div>
                  {selectedTemplate.hasCta && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                        CTA Button Label
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.ctaLabel}
                        onChange={(e) => updateDraftField("ctaLabel", e.target.value)}
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                      Body Copy (plain text with {`{{variables}}`} — automatically HTML-escaped)
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(selectedTemplate.variables || []).map((v: any) => (
                        <button
                          key={v.key}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => insertVariable(v.key)}
                          title={`${v.description}${v.protected ? " (Protected required link)" : ""}`}
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--bento-border)] bg-[var(--bento-bg)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
                        >
                          {v.protected ? "🔒 " : ""}
                          {`{{${v.key}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={6}
                    disabled={!canEdit}
                    value={draft.body}
                    onChange={(e) => updateDraftField("body", e.target.value)}
                    className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs font-mono leading-relaxed text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                      Footer Note
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.footerNote}
                      onChange={(e) => updateDraftField("footerNote", e.target.value)}
                      className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-60 focus:outline-none focus:border-[#FF1E1E]"
                    />
                  </div>
                  {canEdit && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--bento-text)]">
                        Change Note (Audit Log)
                      </label>
                      <input
                        type="text"
                        value={draft.changeNote}
                        onChange={(e) => updateDraftField("changeNote", e.target.value)}
                        placeholder="Reason for this update…"
                        className="w-full rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[#FF1E1E]"
                      />
                    </div>
                  )}
                </div>

                {/* Actions: Refresh Preview + Safe Test Send */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
                  <button
                    type="button"
                    disabled={previewLoading}
                    onClick={() => void handleRefreshPreview()}
                    className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{previewLoading ? "Rendering…" : "Update Live Preview"}</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={testSending || !provider?.configuredTestRecipient}
                      onClick={() => void handleSendTest()}
                      title={
                        provider?.configuredTestRecipient
                          ? `Sends only to ${provider.configuredTestRecipient}`
                          : "Configure EMAIL_TEST_RECIPIENT on the server to enable test sends"
                      }
                      className="px-3.5 py-1.5 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:border-[#FF1E1E] text-xs font-semibold text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {testSending
                          ? "Sending Test…"
                          : provider?.configuredTestRecipient
                          ? `Send Test to ${provider.configuredTestRecipient}`
                          : "Test Send Locked (Set EMAIL_TEST_RECIPIENT)"}
                      </span>
                    </button>
                  )}
                </div>

                {testOutcome && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      testOutcome.tone === "ok"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : testOutcome.tone === "warn"
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                        : "border-red-500/40 bg-red-500/10 text-red-300"
                    }`}
                  >
                    {testOutcome.message}
                  </div>
                )}
              </div>

              {/* Version History Drawer */}
              {showHistory && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Version History — {selectedTemplate.name}
                  </h3>
                  {loadingVersions ? (
                    <p className="text-xs text-[var(--bento-muted)]">Loading versions…</p>
                  ) : versions.length === 0 ? (
                    <p className="text-xs text-[var(--bento-muted)]">
                      No custom versions published yet — currently serving the audited built-in default.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--bento-border)] text-xs">
                      {versions.map((ver) => (
                        <div key={ver.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-semibold text-[var(--bento-text)]">
                              <span className="font-mono tabular-nums mr-2">v{ver.versionNumber}</span>
                              <span>{ver.subject}</span>
                            </div>
                            <div className="text-[11px] text-[var(--bento-muted)]">
                              {ver.action} · {ver.savedByEmail} ·{" "}
                              {new Date(ver.createdAt).toLocaleString()}
                              {ver.changeNote ? ` — ${ver.changeNote}` : ""}
                            </div>
                          </div>
                          {canEdit && ver.action !== "reset_default" && (
                            <button
                              type="button"
                              disabled={rollingBack || ver.versionNumber === selectedTemplate.currentVersion}
                              onClick={() => void handleRollbackVersion(ver.id, ver.versionNumber)}
                              className="px-2.5 py-1 rounded border border-[var(--bento-border)] text-[11px] font-medium text-[var(--bento-text)] hover:border-[#FF1E1E] cursor-pointer disabled:opacity-40"
                            >
                              {ver.versionNumber === selectedTemplate.currentVersion ? "Active" : "Rollback"}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Sandboxed Live Preview (ZERO dangerouslySetInnerHTML) */}
              <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--bento-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs min-w-0">
                    <span className="font-semibold text-[var(--bento-text)]">Live Preview</span>
                    {preview?.subject && (
                      <span className="ml-2 text-[var(--bento-muted)] truncate">
                        Subject: <strong className="text-[var(--bento-text)]">{preview.subject}</strong>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPreviewFormat("html")}
                        className={`px-2 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                          previewFormat === "html"
                            ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold"
                            : "text-[var(--bento-muted)]"
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>HTML</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFormat("text")}
                        className={`px-2 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                          previewFormat === "text"
                            ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold"
                            : "text-[var(--bento-muted)]"
                        }`}
                      >
                        <Code2 className="w-3 h-3" />
                        <span>Text</span>
                      </button>
                    </div>
                    {previewFormat === "html" && (
                      <div className="inline-flex rounded-md border border-[var(--bento-border)] bg-[var(--bento-bg)] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewViewport("desktop")}
                          className={`px-2 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                            previewViewport === "desktop"
                              ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold"
                              : "text-[var(--bento-muted)]"
                          }`}
                        >
                          <Monitor className="w-3 h-3" />
                          <span>Desktop</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewViewport("mobile")}
                          className={`px-2 py-1 rounded inline-flex items-center gap-1 cursor-pointer ${
                            previewViewport === "mobile"
                              ? "bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold"
                              : "text-[var(--bento-muted)]"
                          }`}
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>Mobile</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-[var(--bento-bg)] flex justify-center">
                  {previewLoading && !preview ? (
                    <div className="py-12 text-xs text-[var(--bento-muted)]">Rendering email preview…</div>
                  ) : previewFormat === "text" ? (
                    <pre className="w-full max-w-[680px] whitespace-pre-wrap font-mono text-xs text-[var(--bento-text)] bg-[var(--bento-card)] border border-[var(--bento-border)] rounded-lg p-4 leading-relaxed">
                      {preview?.text || ""}
                    </pre>
                  ) : (
                    <iframe
                      title={`Email preview for ${selectedTemplate.name}`}
                      sandbox=""
                      srcDoc={preview?.html || ""}
                      className={`rounded-lg border border-[var(--bento-border)] bg-white h-[460px] transition-all ${
                        previewViewport === "mobile" ? "w-[375px] max-w-full" : "w-full max-w-[680px]"
                      }`}
                    />
                  )}
                </div>
              </div>

              {/* Event Mapping Coverage Summary */}
              {mappingAudit && (
                <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 text-xs space-y-2">
                  <div className="font-semibold text-[var(--bento-text)]">
                    Template &amp; Event Coverage Audit
                  </div>
                  <div className="text-[var(--bento-muted)]">
                    Active templates: <span className="font-mono tabular-nums text-[var(--bento-text)]">{mappingAudit.totalTemplates}</span> ·
                    Unmapped active events: <span className="font-mono tabular-nums text-[var(--bento-text)]">{mappingAudit.unmappedEvents?.length || 0}</span> ·
                    Historical retired `brand.*` events: <span className="font-mono tabular-nums text-[var(--bento-text)]">{mappingAudit.legacyEvents?.length || 0}</span>
                  </div>
                  {mappingAudit.unmappedEvents?.length > 0 && (
                    <p className="text-amber-400 font-mono text-[11px]">
                      Unmapped: {mappingAudit.unmappedEvents.join(", ")}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* SECTION B: DELIVERY MONITOR (Reuses existing notification outbox & retry worker) */}
      {section === "delivery" && (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
                <MailCheck className="w-4 h-4 text-[#FF1E1E]" />
                <span>Resend Outbox &amp; Delivery Monitor</span>
              </h2>
              <p className="text-xs text-[var(--bento-muted)]">
                Provider: <span className="font-mono text-[var(--bento-text)]">{deliveryHealth?.activeProvider || "none"}</span> ·
                Mode: <span className="font-mono text-[var(--bento-text)]">{deliveryHealth?.mode || "disabled"}</span> ·
                Worker: <span className="font-mono text-[var(--bento-text)]">{deliveryHealth?.workerActive ? "active" : "stopped"}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  disabled={retryingOutbox}
                  onClick={() => void handleRetryFailedOutbox()}
                  className="px-3.5 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${retryingOutbox ? "animate-spin" : ""}`} />
                  <span>{retryingOutbox ? "Retrying…" : "Retry Failed"}</span>
                </button>
              )}
              <button
                type="button"
                disabled={deliveryLoading}
                onClick={() => void loadDeliveryMonitor()}
                className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs font-medium text-[var(--bento-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${deliveryLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {[
              { label: "Total", value: deliveryHealth?.stats?.totalOutbox || 0, cls: "text-[var(--bento-text)]" },
              { label: "Delivered", value: deliveryHealth?.stats?.delivered || 0, cls: "text-emerald-400" },
              { label: "Test Sent", value: deliveryHealth?.stats?.testSent || 0, cls: "text-sky-400" },
              { label: "Pending", value: deliveryHealth?.stats?.pending || 0, cls: "text-amber-400" },
              { label: "Failed / DLQ", value: failedCount, cls: "text-rose-400" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[var(--bento-muted)]">{stat.label}</div>
                <div className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${stat.cls}`}>{stat.value}</div>
              </div>
            ))}
          </div>

          {Array.isArray(deliveryHealth?.issues) && deliveryHealth.issues.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 space-y-1">
              {deliveryHealth.issues.map((issue: string) => (
                <div key={issue} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{issue}</span>
                </div>
              ))}
            </div>
          )}

          {outboxRecords.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--bento-muted)] space-y-1">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-400" />
              <div>No queued or failed email deliveries recorded.</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--bento-border)] text-[11px] uppercase text-[var(--bento-muted)]">
                    <th className="py-2 pr-3">Event / Subject</th>
                    <th className="py-2 pr-3">Recipient</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Attempts</th>
                    <th className="py-2">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bento-border)]/60">
                  {outboxRecords.slice(0, 50).map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[var(--bento-text)]">{rec.title || rec.eventType}</div>
                        <div className="font-mono text-[10px] text-[var(--bento-muted)]">{rec.eventType}</div>
                        {rec.lastError && (
                          <div className="text-[10px] text-rose-400 mt-0.5">{rec.lastError}</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--bento-muted)]">
                        {rec.recipientEmail || rec.channel}
                        {rec.isTestMode && rec.deliveredTo && (
                          <div className="text-[10px] text-sky-400">→ {rec.deliveredTo}</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[10px] uppercase font-bold">
                        <span
                          className={
                            rec.status === "delivered"
                              ? "text-emerald-400"
                              : rec.status === "test_sent"
                              ? "text-sky-400"
                              : rec.status === "simulated"
                              ? "text-zinc-400"
                              : rec.status === "failed" || rec.status === "dead_letter"
                              ? "text-rose-400"
                              : "text-amber-400"
                          }
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--bento-muted)]">
                        {rec.attempts}/{rec.maxAttempts}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-[var(--bento-muted)]">
                        {rec.updatedAt ? new Date(rec.updatedAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
