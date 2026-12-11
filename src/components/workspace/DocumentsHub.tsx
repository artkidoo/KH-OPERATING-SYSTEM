import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileCode2,
  FileText,
  Lock,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
import {
  BusinessDocumentField,
  BusinessDocumentTemplate,
  businessDocumentCategoryLabels,
} from "../../data/businessDocuments";
import {
  DocumentIdentityContextDto,
  DocumentRequestDto,
  GeneratedDocumentDto,
  api,
} from "../../services/api";
import { DocumentRenderer } from "../documents/DocumentRenderer";
import {
  downloadAuthorizedDocumentHtmlFile,
  exportAuthorizedDocumentPdf,
  printAuthorizedDocumentById,
} from "../../utils/documentExport";
import { DocumentsGallerySkeleton } from "../skeletons/ModuleSkeletons";
import { WorkspaceVectorScene } from "./WorkspaceVectorScene";

type HubTab = "gallery" | "requests" | "vault";

export function DocumentsHub({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace, token } = useAuth();
  const { identity, tier: membershipTier } = useMembership();
  const isArtist = identity === "artist";

  const [activeTab, setActiveTab] = useState<HubTab>("gallery");
  const [templates, setTemplates] = useState<BusinessDocumentTemplate[]>([]);
  const [requests, setRequests] = useState<DocumentRequestDto[]>([]);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocumentDto[]>([]);
  const [legacyDocs, setLegacyDocs] = useState<any[]>([]);
  const [identityContext, setIdentityContext] = useState<DocumentIdentityContextDto | null>(null);
  const [serverTier, setServerTier] = useState<"free" | "pro">(membershipTier === "pro" ? "pro" : "free");
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Inspect & Request modal state
  const [inspectTemplate, setInspectTemplate] = useState<BusinessDocumentTemplate | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [requestDetails, setRequestDetails] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  // Request clarification reply state
  const [clarifyingReqId, setClarifyingReqId] = useState<string | null>(null);
  const [clarifyReply, setClarifyReply] = useState("");
  const [isUpdatingReq, setIsUpdatingReq] = useState(false);

  // Authorized Approved Document Modal
  const [activeGeneratedDoc, setActiveGeneratedDoc] = useState<GeneratedDocumentDto | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const authorizedPrintRef = useRef<HTMLDivElement | null>(null);

  const loadWorkspaceCatalog = useCallback(async () => {
    if (!activeWorkspace?.id || !token) return;
    setLoading(true);
    try {
      const res = await api.documentStudio.getWorkspaceCatalog(activeWorkspace.id);
      setTemplates(res.templates || []);
      setRequests(res.requests || []);
      setGeneratedDocs(res.generatedDocuments || []);
      setLegacyDocs(res.legacyBusinessDocuments || []);
      setIdentityContext(res.identityContext || null);
      if (res.eligibility?.effectiveTier) {
        setServerTier(res.eligibility.effectiveTier);
      }
    } catch (err: any) {
      onNotify(err?.message || "Failed to load workspace document catalog.", "error");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, token, onNotify]);

  useEffect(() => {
    loadWorkspaceCatalog();
  }, [loadWorkspaceCatalog]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(templates.map((t) => t.category)));
    return ["all", ...unique];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (categoryFilter !== "all" && tpl.category !== categoryFilter) return false;
      if (
        q &&
        !tpl.name.toLowerCase().includes(q) &&
        !tpl.description.toLowerCase().includes(q) &&
        !String(tpl.category).toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [templates, categoryFilter, searchQuery]);

  const openRequestsCount = useMemo(
    () =>
      requests.filter((r) =>
        ["requested", "under_review", "needs_information", "in_production"].includes(r.status)
      ).length,
    [requests]
  );

  const openInspectModal = (tpl: BusinessDocumentTemplate) => {
    const initial: Record<string, string> = {};
    const bindings = identityContext?.bindings || {};
    for (const f of tpl.fields || []) {
      if (f.binding && bindings[f.binding]) {
        initial[f.key] = bindings[f.binding];
      } else if (f.key === "currency") {
        initial[f.key] = identityContext?.currency || "USD";
      } else if (f.key === "date" && f.type === "date") {
        initial[f.key] = new Date().toISOString().slice(0, 10);
      }
    }
    setFieldValues(initial);
    setRequestDetails("");
    setInspectTemplate(tpl);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !inspectTemplate) return;

    const missingRequired = (inspectTemplate.fields || []).find(
      (f) => f.required && f.editableByUser !== false && !String(fieldValues[f.key] || "").trim()
    );
    if (missingRequired) {
      onNotify(`Please complete required field: ${missingRequired.label}`, "error");
      return;
    }

    setIsSubmittingRequest(true);
    try {
      await api.documentStudio.createRequest(activeWorkspace.id, {
        templateId: inspectTemplate.id,
        requestDetails:
          requestDetails.trim() || `Requesting personalized production of ${inspectTemplate.name}.`,
        requestedFields: fieldValues,
      });
      onNotify(
        `${inspectTemplate.name} submitted to KeedoHub Admin Studio for approval.`,
        "success"
      );
      setInspectTemplate(null);
      setActiveTab("requests");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Failed to submit document request.", "error");
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const handleSubmitClarification = async (req: DocumentRequestDto) => {
    if (!activeWorkspace?.id || !clarifyReply.trim()) return;
    setIsUpdatingReq(true);
    try {
      await api.documentStudio.updateRequest(activeWorkspace.id, req.id, {
        action: "submit_info",
        infoResponse: clarifyReply.trim(),
      });
      onNotify("Updated details sent back to Admin Studio for review.", "success");
      setClarifyingReqId(null);
      setClarifyReply("");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Could not submit clarification.", "error");
    } finally {
      setIsUpdatingReq(false);
    }
  };

  const handleCancelRequest = async (req: DocumentRequestDto) => {
    if (!activeWorkspace?.id) return;
    setIsUpdatingReq(true);
    try {
      await api.documentStudio.updateRequest(activeWorkspace.id, req.id, {
        action: "cancel",
      });
      onNotify("Document request cancelled.", "info");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Failed to cancel request.", "error");
    } finally {
      setIsUpdatingReq(false);
    }
  };

  const handleAuthorizedPdf = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await exportAuthorizedDocumentPdf(
        activeWorkspace.id,
        doc.id,
        authorizedPrintRef.current
      );
      onNotify(`Exported personalized PDF for "${doc.title}".`, "success");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "PDF export requires an approved document.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleAuthorizedHtml = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await downloadAuthorizedDocumentHtmlFile(activeWorkspace.id, doc.id);
      onNotify(`Downloaded print-ready HTML for "${doc.title}".`, "success");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "HTML download failed.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleAuthorizedPrint = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await printAuthorizedDocumentById(activeWorkspace.id, doc.id);
      onNotify("Opened print dialog for authorized document.", "success");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Could not launch print view.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const tier: "free" | "pro" = serverTier || (membershipTier === "pro" ? "pro" : "free");

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-4 sm:py-6 space-y-5 sm:space-y-6 animate-fadeIn">
      {/* Studio Masthead */}
      <header className="workspace-os-stage p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-semibold">
            {isArtist ? "Artist Press, Release & Rights Suite" : "Brand & Executive Document Ecosystem"}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
            Central Document Gallery &amp; Vault
          </h1>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl">
            Inspect centrally governed templates personalized with your verified{" "}
            {isArtist ? "Artist DNA & Release identity" : "Brand OS identity"}. Submit a request for verification to unlock clean print-ready PDF and HTML deliverables.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {identityContext?.missingProfileFields &&
              identityContext.missingProfileFields.length > 0 &&
              onNavigateSection && (
                <button
                  type="button"
                  onClick={() => onNavigateSection(isArtist ? "profile" : "brand-profile")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  Complete {identityContext.missingProfileFields.length} Profile{" "}
                  {identityContext.missingProfileFields.length === 1 ? "Gap" : "Gaps"}
                </button>
              )}
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("creative-department")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" /> Custom Request
              </button>
            )}
          </div>
        </div>

        <div className="w-full max-w-[180px] shrink-0 hidden md:block">
          <WorkspaceVectorScene variant="documents" />
        </div>
      </header>

      {/* Segmented Workspace Hub Tabs */}
      <nav aria-label="Document hub sections" className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 border-b border-[var(--bento-border)] pb-3">
        {[
          {
            id: "gallery",
            label: `Document Gallery (${templates.length})`,
            shortLabel: `Gallery (${templates.length})`,
            icon: FileText,
          },
          {
            id: "requests",
            label: `My Requests (${openRequestsCount} active)`,
            shortLabel: `Requests (${openRequestsCount})`,
            icon: Clock,
          },
          {
            id: "vault",
            label: `Approved & Saved (${generatedDocs.length + legacyDocs.length})`,
            shortLabel: `Saved (${generatedDocs.length + legacyDocs.length})`,
            icon: FileCheck2,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as HubTab)}
              className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? "bg-theme-accent text-white shadow-sm"
                  : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden truncate">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: DOCUMENT GALLERY                                               */}
      {/* ===================================================================== */}
      {activeTab === "gallery" && (
        <div className="space-y-5">
          {/* Search & Category Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    categoryFilter === cat
                      ? "bg-theme-accent text-white"
                      : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                  }`}
                >
                  {cat === "all"
                    ? "All Documents"
                    : businessDocumentCategoryLabels[cat as BusinessDocumentTemplate["category"]] || cat}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search gallery templates..."
              className="w-full md:w-64 rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
            />
          </div>

          {loading ? (
            <DocumentsGallerySkeleton />
          ) : (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-5">
              {filteredTemplates.map((tpl) => {
                const req = requests.find((r) => r.templateId === tpl.id);
                const readyDoc = generatedDocs.find((d) => d.templateId === tpl.id && d.downloadAllowed);
                const proLocked = tpl.accessTier === "pro" && tier !== "pro";

                return (
                  <article
                    key={tpl.id}
                    className="bento-card overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--accent-border)]"
                  >
                    {/* Live Visual Document Thumbnail */}
                    <div className="p-2 sm:p-4 bg-[var(--bento-elevated)] border-b border-[var(--bento-border)]">
                      <button
                        type="button"
                        onClick={() => openInspectModal(tpl)}
                        className="block w-full text-left cursor-pointer group"
                      >
                        <DocumentRenderer
                          template={tpl}
                          mode="thumbnail"
                          watermarked={!readyDoc && tpl.watermarkEnabled !== false}
                          identityContext={identityContext}
                        />
                      </button>
                    </div>

                    {/* Details */}
                    <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between space-y-2.5 sm:space-y-4">
                      <div className="space-y-1 sm:space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5 font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                          <span className="truncate">
                            {businessDocumentCategoryLabels[tpl.category] || tpl.category} ·{" "}
                            {tpl.pageFormat || "A4"}
                            {tpl.accessTier === "pro" ? " · Pro" : ""}
                          </span>
                          {readyDoc ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                              Approved
                            </span>
                          ) : req ? (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap capitalize">
                              {req.status.replace(/_/g, " ")}
                            </span>
                          ) : null}
                        </div>

                        <h2 className="text-xs sm:text-base font-bold text-[var(--bento-text)] leading-snug line-clamp-1">
                          {tpl.name}
                        </h2>
                        <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2 sm:min-h-[2.25rem] leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-2 sm:pt-3 border-t border-[var(--bento-border)]">
                        <button
                          type="button"
                          onClick={() => openInspectModal(tpl)}
                          className="flex-1 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl bg-theme-accent px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                        >
                          {proLocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                              <span className="sm:hidden">Pro</span>
                              <span className="hidden sm:inline">Inspect (Pro)</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span className="sm:hidden">Inspect</span>
                              <span className="hidden sm:inline">Inspect &amp; Request</span>
                            </>
                          )}
                        </button>

                        {readyDoc && (
                          <button
                            type="button"
                            onClick={() => setActiveGeneratedDoc(readyDoc)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Open Final</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!loading && filteredTemplates.length === 0 && (
            <div className="bento-card p-10 text-center space-y-2">
              <FileText className="mx-auto w-8 h-8 text-[var(--bento-muted)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">No matching templates</h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Clear your search or category filter to view all published templates assigned to this workspace.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MY DOCUMENT REQUESTS                                           */}
      {/* ===================================================================== */}
      {activeTab === "requests" && (
        <div className="space-y-4">
          {requests.map((req) => {
            const generatedMatch = generatedDocs.find(
              (d) => d.id === req.generatedDocumentId || d.requestId === req.id
            );
            const isOpen = ["requested", "under_review", "needs_information"].includes(req.status);

            return (
              <div key={req.id} className="bento-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--bento-muted)]">
                      <span>{req.id}</span>
                      <span>·</span>
                      <span>
                        {req.designFamily} · v{req.templateVersion || 1}
                      </span>
                      <span>·</span>
                      <span
                        className={`font-bold uppercase ${
                          req.status === "approved" || req.status === "ready"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : req.status === "rejected"
                            ? "text-rose-500"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {req.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--bento-text)]">
                      {req.templateName}
                    </h3>
                    <p className="text-xs text-[var(--bento-muted)]">{req.requestDetails}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {generatedMatch && (
                      <button
                        type="button"
                        onClick={() => setActiveGeneratedDoc(generatedMatch)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Open Approved Document
                      </button>
                    )}

                    {req.status === "needs_information" && (
                      <button
                        type="button"
                        onClick={() => {
                          setClarifyingReqId(clarifyingReqId === req.id ? null : req.id);
                          setClarifyReply("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-black hover:brightness-110 cursor-pointer whitespace-nowrap"
                      >
                        Provide Info
                      </button>
                    )}

                    {isOpen && (
                      <button
                        type="button"
                        disabled={isUpdatingReq}
                        onClick={() => handleCancelRequest(req)}
                        className="rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-muted)] hover:text-rose-500 cursor-pointer whitespace-nowrap"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin Notes or Clarification Prompt */}
                {(req.infoPrompt || req.adminNotes) && (
                  <div className="p-3.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-xs space-y-1">
                    {req.infoPrompt && (
                      <div className="text-amber-600 dark:text-amber-300 font-semibold">
                        Admin Clarification Request: {req.infoPrompt}
                      </div>
                    )}
                    {req.adminNotes && (
                      <div className="text-[var(--bento-text)]">
                        <span className="font-semibold">Admin Review Note:</span> {req.adminNotes}
                      </div>
                    )}
                  </div>
                )}

                {/* Clarification Form */}
                {clarifyingReqId === req.id && (
                  <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/5 space-y-3">
                    <label className="block text-xs font-bold text-[var(--bento-text)]">
                      Submit Requested Details to Resume Approval
                    </label>
                    <textarea
                      rows={2}
                      value={clarifyReply}
                      onChange={(e) => setClarifyReply(e.target.value)}
                      placeholder="Provide requested billing details, event venue, or updated document copy..."
                      className="w-full rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setClarifyingReqId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isUpdatingReq || !clarifyReply.trim()}
                        onClick={() => handleSubmitClarification(req)}
                        className="px-3.5 py-1.5 rounded-lg bg-theme-accent text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Resubmit for Review
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {requests.length === 0 && (
            <div className="bento-card p-12 text-center space-y-2">
              <Clock className="mx-auto w-8 h-8 text-[var(--bento-muted)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">No document requests yet</h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Inspect any template in the Gallery to submit your first personalized document request.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("gallery")}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Browse Document Gallery
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: APPROVED & SAVED DOCUMENTS VAULT                               */}
      {/* ===================================================================== */}
      {activeTab === "vault" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
            {generatedDocs.map((doc) => (
              <article key={doc.id} className="bento-card overflow-hidden flex flex-col justify-between">
                <div className="p-2 sm:p-4 bg-[var(--bento-elevated)] border-b border-[var(--bento-border)]">
                  <button
                    type="button"
                    onClick={() => setActiveGeneratedDoc(doc)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <DocumentRenderer
                      template={doc.templateSnapshot}
                      values={doc.resolvedValues}
                      identityContext={doc.identitySnapshot}
                      designFamily={doc.designFamily}
                      pageFormat={doc.pageFormat}
                      mode="thumbnail"
                      watermarked={false}
                      documentId={doc.id}
                      approvedAt={doc.approvedAt}
                    />
                  </button>
                </div>

                <div className="p-3 sm:p-5 space-y-2.5 sm:space-y-3">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                      <span>
                        v{doc.templateVersion} · {doc.pageFormat}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Authorized
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-base font-bold text-[var(--bento-text)] mt-1 line-clamp-1">{doc.title}</h3>
                    <div className="text-[10px] sm:text-[11px] text-[var(--bento-muted)] mt-0.5 tabular-nums">
                      Approved {doc.approvedAt?.slice(0, 10)} · Downloads: {doc.downloadCount || 0}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-2 border-t border-[var(--bento-border)]">
                    <button
                      type="button"
                      onClick={() => setActiveGeneratedDoc(doc)}
                      className="flex-1 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl bg-theme-accent px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">Open</span>
                      <span className="hidden sm:inline">View &amp; Export</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => handleAuthorizedPrint(doc)}
                      aria-label={`Print ${doc.title}`}
                      className="rounded-xl border border-[var(--bento-border)] p-1.5 sm:p-2 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {generatedDocs.length === 0 && (
            <div className="bento-card p-12 text-center space-y-2">
              <FileCheck2 className="mx-auto w-8 h-8 text-[var(--bento-muted)]" />
              <h3 className="text-sm font-bold text-[var(--bento-text)]">
                No approved deliverables yet
              </h3>
              <p className="text-xs text-[var(--bento-muted)]">
                Once an administrator approves a requested template, your personalized unwatermarked PDF &amp; print exports unlock here.
              </p>
            </div>
          )}

          {/* Non-destructive Preserved Legacy Business Documents */}
          {legacyDocs.length > 0 && (
            <section className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--bento-text)]">
                  Preserved Archive Documents ({legacyDocs.length})
                </h3>
                <span className="font-mono text-[11px] text-[var(--bento-muted)]">
                  Migrated read-only archive
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {legacyDocs.map((legacy: any) => (
                  <div
                    key={legacy.id}
                    className="p-3 sm:p-3.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] space-y-1 text-xs"
                  >
                    <div className="font-bold text-[var(--bento-text)] truncate">{legacy.title}</div>
                    <div className="font-mono text-[11px] text-[var(--bento-muted)]">
                      {legacy.templateId || legacy.docType} ·{" "}
                      {legacy.updatedAt ? new Date(legacy.updatedAt).toLocaleDateString() : ""}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: INSPECT PROTECTED PREVIEW & REQUEST GENERATION                 */}
      {/* ===================================================================== */}
      {inspectTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${inspectTemplate.name}`}
        >
          <div className="w-full max-w-6xl max-h-[92vh] bento-card flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--bento-border)]">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-wider text-theme-accent">
                  Master Preview · {inspectTemplate.designFamily || "editorial"} ·{" "}
                  {inspectTemplate.pageFormat || "A4"}
                </div>
                <h2 className="text-lg font-bold text-[var(--bento-text)] truncate">
                  {inspectTemplate.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectTemplate(null)}
                aria-label="Close inspection modal"
                className="p-2 rounded-xl border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Split Live Watermarked Preview + Verified Identity / Request Form */}
            <div className="flex-1 overflow-y-auto grid lg:grid-cols-[1.2fr_0.9fr] divide-y lg:divide-y-0 lg:divide-x divide-[var(--bento-border)]">
              {/* Left Protected Master Render */}
              <div className="p-5 sm:p-7 bg-[var(--bento-elevated)] overflow-y-auto space-y-4">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2.5 text-xs text-[var(--bento-muted)]">
                  <ShieldCheck className="w-4 h-4 text-theme-accent shrink-0" />
                  <span>
                    Protected preview — master template layout is locked. Submit request details to generate your clean, unwatermarked deliverable after review.
                  </span>
                </div>

                <DocumentRenderer
                  template={inspectTemplate}
                  values={fieldValues}
                  identityContext={identityContext}
                  watermarked={inspectTemplate.watermarkEnabled !== false}
                />
              </div>

              {/* Right Identity Sync & Editable Document Details Form */}
              <form onSubmit={handleSubmitRequest} className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs">
                {/* Verified Workspace Identity Box */}
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--bento-text)]">
                      Verified Workspace Identity (Auto-Synced)
                    </span>
                    <span className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400">
                      {identityContext?.identityType || (isArtist ? "artist" : "brand")}
                    </span>
                  </div>
                  <div className="text-[var(--bento-text)] font-semibold">
                    {identityContext?.displayName || activeWorkspace?.name}
                  </div>
                  <div className="text-[11px] text-[var(--bento-muted)]">
                    {identityContext?.sector} · {identityContext?.email}
                    {identityContext?.website ? ` · ${identityContext.website}` : ""}
                  </div>

                  {identityContext?.missingProfileFields &&
                    identityContext.missingProfileFields.length > 0 && (
                      <div className="pt-2 border-t border-emerald-500/20 text-[11px] text-amber-600 dark:text-amber-300 flex items-center justify-between gap-2">
                        <span>
                          Missing: {identityContext.missingProfileFields.map((m) => m.label).join(", ")}
                        </span>
                        {onNavigateSection && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectTemplate(null);
                              onNavigateSection(isArtist ? "profile" : "brand-profile");
                            }}
                            className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                          >
                            Edit Profile <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {/* Pro Gate Alert if Needed */}
                {inspectTemplate.accessTier === "pro" && tier !== "pro" && (
                  <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
                    <div className="font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                      <Lock className="w-4 h-4" /> Pro Membership Required
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      This executive template requires an active Pro workspace subscription before submission.
                    </p>
                    {onNavigateSection && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectTemplate(null);
                          onNavigateSection("membership");
                        }}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black cursor-pointer"
                      >
                        View Pro Plans
                      </button>
                    )}
                  </div>
                )}

                {/* User-Permitted Document Content Inputs */}
                <div className="space-y-3">
                  <div className="font-bold text-[var(--bento-text)]">Document Details</div>
                  {(inspectTemplate.fields || []).map((field: BusinessDocumentField) => {
                    const locked = field.editableByUser === false;
                    return (
                      <div key={field.key} className="space-y-1">
                        <label className="flex items-center justify-between font-semibold text-[var(--bento-text)]">
                          <span>
                            {field.label}
                            {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                            {locked ? "Verified Lock" : field.autoFill ? "Synced / Editable" : "Document Field"}
                          </span>
                        </label>
                        {field.type === "textarea" ? (
                          <textarea
                            disabled={locked}
                            rows={field.key === "lineItems" || field.key === "splitsTable" ? 4 : 3}
                            value={fieldValues[field.key] || ""}
                            onChange={(e) =>
                              setFieldValues({ ...fieldValues, [field.key]: e.target.value })
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-65"
                          />
                        ) : field.type === "select" ? (
                          <select
                            disabled={locked}
                            value={fieldValues[field.key] || field.options?.[0] || ""}
                            onChange={(e) =>
                              setFieldValues({ ...fieldValues, [field.key]: e.target.value })
                            }
                            className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                          >
                            {(field.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            disabled={locked}
                            type={field.type}
                            value={fieldValues[field.key] || ""}
                            onChange={(e) =>
                              setFieldValues({ ...fieldValues, [field.key]: e.target.value })
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-65"
                          />
                        )}
                      </div>
                    );
                  })}

                  <div className="space-y-1 pt-2 border-t border-[var(--bento-border)]">
                    <label className="block font-semibold text-[var(--bento-text)]">
                      Additional Context for Reviewers (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={requestDetails}
                      onChange={(e) => setRequestDetails(e.target.value)}
                      placeholder="Campaign deadline, partner recipient context, or release notes..."
                      className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectTemplate(null)}
                    className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] font-semibold text-[var(--bento-muted)]"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSubmittingRequest ||
                      (inspectTemplate.accessTier === "pro" && tier !== "pro")
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-5 py-2.5 font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSubmittingRequest ? "Submitting..." : "Request Document Production"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: AUTHORIZED PERSONALIZED DOCUMENT VIEWER & EXPORT               */}
      {/* ===================================================================== */}
      {activeGeneratedDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeGeneratedDoc.title}
        >
          <div className="w-full max-w-5xl max-h-[92vh] bento-card flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--bento-border)]">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-500">
                  Approved Personalized Document · {activeGeneratedDoc.id} · v
                  {activeGeneratedDoc.templateVersion}
                </div>
                <h2 className="text-lg font-bold text-[var(--bento-text)]">
                  {activeGeneratedDoc.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleAuthorizedPdf(activeGeneratedDoc)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleAuthorizedPrint(activeGeneratedDoc)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleAuthorizedHtml(activeGeneratedDoc)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer whitespace-nowrap"
                >
                  <FileCode2 className="w-3.5 h-3.5" /> Export HTML
                </button>
                <button
                  type="button"
                  onClick={() => setActiveGeneratedDoc(null)}
                  aria-label="Close document"
                  className="p-2 rounded-xl border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-9 bg-[var(--bento-elevated)]">
              <div ref={authorizedPrintRef}>
                <DocumentRenderer
                  template={activeGeneratedDoc.templateSnapshot}
                  values={activeGeneratedDoc.resolvedValues}
                  identityContext={activeGeneratedDoc.identitySnapshot}
                  designFamily={activeGeneratedDoc.designFamily}
                  pageFormat={activeGeneratedDoc.pageFormat}
                  watermarked={false}
                  documentId={activeGeneratedDoc.id}
                  approvedAt={activeGeneratedDoc.approvedAt}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
