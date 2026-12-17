import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useMembership } from "../../hooks/useMembership";
import {
  BusinessDocumentField,
  BusinessDocumentTemplate,
  DocumentScope,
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

type ArtistDocCategory = "all" | "press" | "release" | "rights" | "career";

const ARTIST_DOC_CATEGORIES: Array<{
  id: ArtistDocCategory;
  label: string;
}> = [
  { id: "all", label: "All Documents" },
  { id: "press", label: "Press" },
  { id: "release", label: "Release" },
  { id: "rights", label: "Rights & Admin" },
  { id: "career", label: "Career" },
];

function mapTemplateCategoryToArtistGroup(
  rawCategory?: string
): Exclude<ArtistDocCategory, "all"> {
  switch (rawCategory) {
    case "artist_press":
    case "media":
    case "communication":
      return "press";
    case "release":
    case "brand":
    case "identity":
      return "release";
    case "legal":
    case "finance":
      return "rights";
    default:
      return "career";
  }
}

function getArtistCategoryBadge(rawCategory?: string): string {
  const group = mapTemplateCategoryToArtistGroup(rawCategory);
  if (group === "press") return "Press";
  if (group === "release") return "Release";
  if (group === "rights") return "Rights & Admin";
  return "Career";
}

export function DocumentsHub({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace, token } = useAuth();
  const { releases, activeRelease } = useWorkspace();
  const { tier: membershipTier } = useMembership();

  const [templates, setTemplates] = useState<BusinessDocumentTemplate[]>([]);
  const [requests, setRequests] = useState<DocumentRequestDto[]>([]);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocumentDto[]>([]);
  const [legacyDocs, setLegacyDocs] = useState<any[]>([]);
  const [identityContext, setIdentityContext] =
    useState<DocumentIdentityContextDto | null>(null);
  const [serverTier, setServerTier] = useState<"free" | "pro">(
    membershipTier === "pro" ? "pro" : "free"
  );
  const [loading, setLoading] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState<ArtistDocCategory>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | DocumentScope>("all");

  // Collapsible disclosure state
  const [openActiveRequests, setOpenActiveRequests] = useState(true);
  const [openReadyDocs, setOpenReadyDocs] = useState(true);
  const [openLibrary, setOpenLibrary] = useState(true);
  const [openPastRequests, setOpenPastRequests] = useState(false);

  // Inspect & Request modal state
  const [inspectTemplate, setInspectTemplate] =
    useState<BusinessDocumentTemplate | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string>("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [requestDetails, setRequestDetails] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  // Request clarification reply state
  const [clarifyingReqId, setClarifyingReqId] = useState<string | null>(null);
  const [clarifyReply, setClarifyReply] = useState("");
  const [isUpdatingReq, setIsUpdatingReq] = useState(false);

  // Authorized Approved Document Modal
  const [activeGeneratedDoc, setActiveGeneratedDoc] =
    useState<GeneratedDocumentDto | null>(null);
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
      onNotify(
        err?.message || "Failed to load workspace document library.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, token, onNotify]);

  useEffect(() => {
    loadWorkspaceCatalog();
  }, [loadWorkspaceCatalog]);

  const templateCategoryById = useMemo(() => {
    const map = new Map<string, string>();
    for (const tpl of templates) {
      map.set(tpl.id, tpl.category);
    }
    return map;
  }, [templates]);

  const templateScopeById = useMemo(() => {
    const map = new Map<string, DocumentScope>();
    for (const tpl of templates) {
      map.set(tpl.id, tpl.scope === "release_specific" ? "release_specific" : "evergreen");
    }
    return map;
  }, [templates]);

  const matchesCategory = useCallback(
    (rawCategory?: string) => {
      if (categoryFilter === "all") return true;
      return mapTemplateCategoryToArtistGroup(rawCategory) === categoryFilter;
    },
    [categoryFilter]
  );

  const matchesScope = useCallback(
    (scope?: DocumentScope) => {
      if (scopeFilter === "all") return true;
      return (scope || "evergreen") === scopeFilter;
    },
    [scopeFilter]
  );

  const activeReleasesList = useMemo(
    () => releases.filter((r) => !r.archived && r.status !== "cancelled"),
    [releases]
  );

  const evergreenCount = useMemo(
    () => templates.filter((t) => t.scope !== "release_specific").length,
    [templates]
  );
  const releaseSpecificCount = useMemo(
    () => templates.filter((t) => t.scope === "release_specific").length,
    [templates]
  );

  const filteredTemplates = useMemo(
    () =>
      templates.filter(
        (tpl) =>
          matchesCategory(tpl.category) &&
          matchesScope(tpl.scope === "release_specific" ? "release_specific" : "evergreen")
      ),
    [templates, matchesCategory, matchesScope]
  );

  const filteredGeneratedDocs = useMemo(
    () =>
      generatedDocs.filter((doc) => {
        const cat =
          doc.templateSnapshot?.category ||
          templateCategoryById.get(doc.templateId);
        const sc =
          doc.scope ||
          doc.templateSnapshot?.scope ||
          templateScopeById.get(doc.templateId) ||
          "evergreen";
        return matchesCategory(cat) && matchesScope(sc);
      }),
    [generatedDocs, templateCategoryById, templateScopeById, matchesCategory, matchesScope]
  );

  const filteredLegacyDocs = useMemo(
    () =>
      (categoryFilter === "all" || categoryFilter === "career") && scopeFilter !== "release_specific"
        ? legacyDocs
        : [],
    [legacyDocs, categoryFilter, scopeFilter]
  );

  const activeRequests = useMemo(
    () =>
      requests.filter((r) => {
        const isActive = [
          "requested",
          "under_review",
          "needs_information",
          "in_production",
        ].includes(r.status);
        if (!isActive) return false;
        const sc = r.scope || templateScopeById.get(r.templateId) || "evergreen";
        return matchesCategory(templateCategoryById.get(r.templateId)) && matchesScope(sc);
      }),
    [requests, templateCategoryById, templateScopeById, matchesCategory, matchesScope]
  );

  const pastRequests = useMemo(
    () =>
      requests.filter((r) => {
        const isPast = ["rejected", "cancelled"].includes(r.status);
        if (!isPast) return false;
        const sc = r.scope || templateScopeById.get(r.templateId) || "evergreen";
        return matchesCategory(templateCategoryById.get(r.templateId)) && matchesScope(sc);
      }),
    [requests, templateCategoryById, templateScopeById, matchesCategory, matchesScope]
  );

  const applyReleaseFields = (
    baseValues: Record<string, string>,
    tpl: BusinessDocumentTemplate,
    relId: string
  ): Record<string, string> => {
    const rel = activeReleasesList.find((r) => r.id === relId);
    if (!rel) return baseValues;
    const next = { ...baseValues };
    const hasField = (key: string) => (tpl.fields || []).some((f) => f.key === key);
    if (hasField("releaseTitle")) next.releaseTitle = rel.title;
    if (hasField("releaseDate") && rel.releaseDate) next.releaseDate = rel.releaseDate;
    if (hasField("isrc") && rel.isrc) next.isrc = rel.isrc;
    if (hasField("genre") && rel.genre) next.genre = rel.genre;
    return next;
  };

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
    const isReleaseScoped = tpl.scope === "release_specific";
    const defaultRel = isReleaseScoped
      ? activeRelease && !activeRelease.archived
        ? activeRelease
        : activeReleasesList[0]
      : undefined;
    const nextRelId = defaultRel?.id || "";
    setSelectedReleaseId(nextRelId);
    setFieldValues(nextRelId ? applyReleaseFields(initial, tpl, nextRelId) : initial);
    setRequestDetails("");
    setInspectTemplate(tpl);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !inspectTemplate) return;

    const missingRequired = (inspectTemplate.fields || []).find(
      (f) =>
        f.required &&
        f.editableByUser !== false &&
        !String(fieldValues[f.key] || "").trim()
    );
    if (missingRequired) {
      onNotify(
        `Please complete required field: ${missingRequired.label}`,
        "error"
      );
      return;
    }

    setIsSubmittingRequest(true);
    try {
      await api.documentStudio.createRequest(activeWorkspace.id, {
        templateId: inspectTemplate.id,
        requestDetails:
          requestDetails.trim() ||
          `Requesting personalized production of ${inspectTemplate.name}.`,
        requestedFields: fieldValues,
        releaseId:
          inspectTemplate.scope === "release_specific" && selectedReleaseId
            ? selectedReleaseId
            : undefined,
      });
      onNotify(
        `${inspectTemplate.name} submitted for verification and production.`,
        "success"
      );
      setInspectTemplate(null);
      setOpenActiveRequests(true);
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(
        err?.message || "Failed to submit document request.",
        "error"
      );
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
      onNotify("Updated details submitted for document review.", "success");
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
      onNotify(
        err?.message || "PDF export requires an approved document.",
        "error"
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleAuthorizedHtml = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await downloadAuthorizedDocumentHtmlFile(activeWorkspace.id, doc.id);
      onNotify(
        `Downloaded print-ready HTML for "${doc.title}".`,
        "success"
      );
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
      onNotify("Opened print dialog for approved document.", "success");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Could not launch print view.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const tier: "free" | "pro" =
    serverTier || (membershipTier === "pro" ? "pro" : "free");

  const readyCount = filteredGeneratedDocs.length + filteredLegacyDocs.length;
  const totalNeedsInfo = activeRequests.filter(
    (r) => r.status === "needs_information"
  ).length;
  const nothingVisible =
    !loading &&
    activeRequests.length === 0 &&
    readyCount === 0 &&
    filteredTemplates.length === 0 &&
    pastRequests.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-4 sm:py-6 space-y-5 animate-fadeIn">
      {/* Unified Page Header */}
      <header className="bento-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--accent-pill-text)] font-semibold">
            Artist Documents
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
            Press, Release &amp; Rights Library
          </h1>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
            One library for your press kits, release sheets, rights agreements, and career documents—synced with your Artist DNA and tracked from request through approved export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {identityContext?.missingProfileFields &&
            identityContext.missingProfileFields.length > 0 &&
            onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("profile")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Complete {identityContext.missingProfileFields.length} Artist DNA{" "}
                  {identityContext.missingProfileFields.length === 1
                    ? "Field"
                    : "Fields"}
                </span>
              </button>
            )}
          <div className="flex items-center gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs tabular-nums">
            <div>
              <span className="text-[var(--bento-muted)]">Approved </span>
              <span className="font-bold text-[var(--bento-text)]">
                {generatedDocs.length + legacyDocs.length}
              </span>
            </div>
            <span className="text-[var(--bento-border)]">·</span>
            <div>
              <span className="text-[var(--bento-muted)]">Active </span>
              <span className="font-bold text-[var(--bento-text)]">
                {
                  requests.filter((r) =>
                    [
                      "requested",
                      "under_review",
                      "needs_information",
                      "in_production",
                    ].includes(r.status)
                  ).length
                }
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Scope & Category Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter artist documents by scope"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-1"
        >
          {(
            [
              { id: "all" as const, label: `All (${templates.length})` },
              { id: "evergreen" as const, label: `Evergreen (${evergreenCount})` },
              { id: "release_specific" as const, label: `Release-Specific (${releaseSpecificCount})` },
            ]
          ).map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setScopeFilter(sc.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                scopeFilter === sc.id
                  ? "bg-theme-accent text-white"
                  : "text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Filter artist documents by category"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ARTIST_DOC_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-theme-accent text-white"
                    : "bg-[var(--bento-card)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <DocumentsGallerySkeleton />
      ) : (
        <div className="space-y-4">
          {/* 1. ACTIVE & ACTIONABLE REQUESTS (rendered only when populated) */}
          {activeRequests.length > 0 && (
            <section className="bento-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenActiveRequests((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
                aria-expanded={openActiveRequests}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
                      In Progress &amp; Requests ({activeRequests.length})
                    </h2>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {totalNeedsInfo > 0
                        ? `${totalNeedsInfo} request needs your details before approval`
                        : "Track verification and production status for submitted documents"}
                    </p>
                  </div>
                </div>
                {openActiveRequests ? (
                  <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                )}
              </button>

              {openActiveRequests && (
                <div className="border-t border-[var(--bento-border)] divide-y divide-[var(--bento-border)]">
                  {activeRequests.map((req) => (
                    <div key={req.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--bento-muted)]">
                            <span>
                              {getArtistCategoryBadge(
                                templateCategoryById.get(req.templateId)
                              )}
                            </span>
                            <span>·</span>
                            <span>
                              {(req.scope || templateScopeById.get(req.templateId)) === "release_specific"
                                ? "Release-Specific"
                                : "Evergreen"}
                            </span>
                            {req.releaseTitle && (
                              <>
                                <span>·</span>
                                <span className="text-[var(--bento-text)] font-semibold">
                                  {req.releaseTitle}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>v{req.templateVersion || 1}</span>
                            <span>·</span>
                            <span
                              className={`font-bold uppercase ${
                                req.status === "needs_information"
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-[var(--accent-pill-text)]"
                              }`}
                            >
                              {req.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-bold text-[var(--bento-text)]">
                            {req.templateName}
                          </h3>
                          <p className="text-xs text-[var(--bento-muted)]">
                            {req.requestDetails}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {req.status === "needs_information" && (
                            <button
                              type="button"
                              onClick={() => {
                                setClarifyingReqId(
                                  clarifyingReqId === req.id ? null : req.id
                                );
                                setClarifyReply("");
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-black hover:brightness-110 cursor-pointer whitespace-nowrap"
                            >
                              Provide Info
                            </button>
                          )}

                          {["requested", "under_review", "needs_information"].includes(
                            req.status
                          ) && (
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

                      {req.infoPrompt && (
                        <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-200 font-medium">
                          Clarification needed: {req.infoPrompt}
                        </div>
                      )}

                      {clarifyingReqId === req.id && (
                        <div className="p-4 rounded-xl border border-amber-500/40 bg-[var(--bento-elevated)] space-y-3">
                          <label className="block text-xs font-bold text-[var(--bento-text)]">
                            Submit Requested Details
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
                              className="px-3 py-1.5 rounded-lg border border-[var(--bento-border)] text-xs cursor-pointer"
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
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 2. READY & APPROVED DOCUMENTS (rendered only when populated) */}
          {readyCount > 0 && (
            <section className="bento-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenReadyDocs((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
                aria-expanded={openReadyDocs}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCheck2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
                      Ready &amp; Approved Documents ({readyCount})
                    </h2>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Clean unwatermarked deliverables ready for PDF, print, and HTML export
                    </p>
                  </div>
                </div>
                {openReadyDocs ? (
                  <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                )}
              </button>

              {openReadyDocs && (
                <div className="border-t border-[var(--bento-border)] p-4 sm:p-5 space-y-4">
                  {filteredGeneratedDocs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                      {filteredGeneratedDocs.map((doc) => (
                        <article
                          key={doc.id}
                          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between"
                        >
                          <div className="p-3 bg-[var(--bento-elevated)] border-b border-[var(--bento-border)]">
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

                          <div className="p-3.5 sm:p-4 space-y-2.5">
                            <div>
                              <div className="flex items-center justify-between font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                                <span>
                                  {getArtistCategoryBadge(
                                    doc.templateSnapshot?.category ||
                                      templateCategoryById.get(doc.templateId)
                                  )}{" "}
                                  · v{doc.templateVersion} · {doc.pageFormat}
                                </span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Approved
                                </span>
                              </div>
                              <h3 className="text-sm font-bold text-[var(--bento-text)] mt-1 line-clamp-1">
                                {doc.title}
                              </h3>
                              <div className="text-[11px] text-[var(--bento-muted)] mt-0.5 tabular-nums">
                                {doc.releaseTitle ? `${doc.releaseTitle} · ` : ""}
                                Approved {doc.approvedAt?.slice(0, 10)} · Downloads:{" "}
                                {doc.downloadCount || 0}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--bento-border)]">
                              <button
                                type="button"
                                onClick={() => setActiveGeneratedDoc(doc)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>View &amp; Export</span>
                              </button>
                              <button
                                type="button"
                                disabled={isExporting}
                                onClick={() => handleAuthorizedPrint(doc)}
                                aria-label={`Print ${doc.title}`}
                                className="rounded-xl border border-[var(--bento-border)] p-2 text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  {filteredLegacyDocs.length > 0 && (
                    <div className="pt-2 border-t border-[var(--bento-border)] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[var(--bento-text)]">
                          Preserved Archive Documents ({filteredLegacyDocs.length})
                        </h3>
                        <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                          Read-only archive
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {filteredLegacyDocs.map((legacy: any) => (
                          <div
                            key={legacy.id}
                            className="p-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] space-y-1 text-xs"
                          >
                            <div className="font-bold text-[var(--bento-text)] truncate">
                              {legacy.title}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--bento-muted)]">
                              {legacy.templateId || legacy.docType}
                              {legacy.updatedAt
                                ? ` · ${new Date(
                                    legacy.updatedAt
                                  ).toLocaleDateString()}`
                                : ""}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 3. REQUESTABLE DOCUMENT LIBRARY (rendered when templates match filter) */}
          {filteredTemplates.length > 0 && (
            <section className="bento-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenLibrary((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
                aria-expanded={openLibrary}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
                  <div>
                    <h2 className="text-sm font-bold text-[var(--bento-text)] tabular-nums">
                      Available Document Templates ({filteredTemplates.length})
                    </h2>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Inspect any template with your live Artist DNA preview and request a verified copy
                    </p>
                  </div>
                </div>
                {openLibrary ? (
                  <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                )}
              </button>

              {openLibrary && (
                <div className="border-t border-[var(--bento-border)] p-4 sm:p-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                    {filteredTemplates.map((tpl) => {
                      const req = requests.find(
                        (r) =>
                          r.templateId === tpl.id &&
                          !["cancelled", "rejected"].includes(r.status)
                      );
                      const readyDoc = generatedDocs.find(
                        (d) => d.templateId === tpl.id && d.downloadAllowed
                      );
                      const proLocked =
                        tpl.accessTier === "pro" && tier !== "pro";

                      return (
                        <article
                          key={tpl.id}
                          className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--accent-border)]"
                        >
                          <div className="p-3 bg-[var(--bento-elevated)] border-b border-[var(--bento-border)]">
                            <button
                              type="button"
                              onClick={() => openInspectModal(tpl)}
                              className="block w-full text-left cursor-pointer group"
                            >
                              <DocumentRenderer
                                template={tpl}
                                mode="thumbnail"
                                watermarked={
                                  !readyDoc && tpl.watermarkEnabled !== false
                                }
                                identityContext={identityContext}
                              />
                            </button>
                          </div>

                          <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-1.5 font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                                <span className="truncate">
                                  {getArtistCategoryBadge(tpl.category)} ·{" "}
                                  {businessDocumentCategoryLabels[tpl.category] ||
                                    tpl.category}{" "}
                                  · {tpl.pageFormat || "A4"}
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
                                ) : (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase border whitespace-nowrap ${
                                      tpl.scope === "release_specific"
                                        ? "border-sky-500/30 bg-sky-500/10 text-sky-400"
                                        : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-subtle)]"
                                    }`}
                                  >
                                    {tpl.scope === "release_specific" ? "Release" : "Evergreen"}
                                  </span>
                                )}
                              </div>

                              <h3 className="text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-1">
                                {tpl.name}
                              </h3>
                              <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                                {tpl.description}
                              </p>
                            </div>

                            <div className="pt-2.5 border-t border-[var(--bento-border)]">
                              <button
                                type="button"
                                onClick={() =>
                                  readyDoc ? setActiveGeneratedDoc(readyDoc) : openInspectModal(tpl)
                                }
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                              >
                                {readyDoc ? (
                                  <>
                                    <Download className="w-3.5 h-3.5 shrink-0" />
                                    <span>View &amp; Export</span>
                                  </>
                                ) : proLocked ? (
                                  <>
                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                    <span>Unlock with Pro</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                    <span>Inspect &amp; Request</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 4. PAST / CLOSED REQUESTS (collapsed by default, rendered only when populated) */}
          {pastRequests.length > 0 && (
            <section className="bento-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenPastRequests((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--bento-elevated)]/60 transition-colors cursor-pointer"
                aria-expanded={openPastRequests}
              >
                <div className="text-xs font-bold text-[var(--bento-muted)] tabular-nums">
                  Past Requests ({pastRequests.length})
                </div>
                {openPastRequests ? (
                  <ChevronDown className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--bento-muted)] shrink-0" />
                )}
              </button>

              {openPastRequests && (
                <div className="border-t border-[var(--bento-border)] divide-y divide-[var(--bento-border)]">
                  {pastRequests.map((req) => (
                    <div
                      key={req.id}
                      className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--bento-text)] truncate">
                          {req.templateName}
                        </div>
                        <div className="text-[11px] text-[var(--bento-muted)] truncate">
                          {req.requestDetails}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase ${
                          req.status === "rejected"
                            ? "text-rose-500"
                            : "text-[var(--bento-muted)]"
                        }`}
                      >
                        {req.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* HONEST EMPTY STATE */}
          {nothingVisible && (
            <div className="bento-card p-10 text-center space-y-2.5">
              <FileText className="mx-auto w-8 h-8 text-[var(--bento-muted)]" />
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                No documents in this category
              </h2>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                {categoryFilter === "all"
                  ? "No document templates or approved deliverables are assigned to this workspace yet."
                  : "Switch categories or view all documents to inspect available templates and requests."}
              </p>
              {categoryFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
                >
                  Show All Documents
                </button>
              )}
            </div>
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

            <div className="flex-1 overflow-y-auto grid lg:grid-cols-[1.2fr_0.9fr] divide-y lg:divide-y-0 lg:divide-x divide-[var(--bento-border)]">
              <div className="p-5 sm:p-7 bg-[var(--bento-elevated)] overflow-y-auto space-y-4">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2.5 text-xs text-[var(--bento-muted)]">
                  <ShieldCheck className="w-4 h-4 text-theme-accent shrink-0" />
                  <span>
                    Protected preview — master template layout is locked. Submit
                    request details to generate your clean, unwatermarked
                    deliverable after review.
                  </span>
                </div>

                <DocumentRenderer
                  template={inspectTemplate}
                  values={fieldValues}
                  identityContext={identityContext}
                  watermarked={inspectTemplate.watermarkEnabled !== false}
                />
              </div>

              <form
                onSubmit={handleSubmitRequest}
                className="p-5 sm:p-6 space-y-5 overflow-y-auto text-xs"
              >
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--bento-text)]">
                      Synced Artist Identity
                    </span>
                    <span className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400">
                      {identityContext?.identityType || "artist"}
                    </span>
                  </div>
                  <div className="text-[var(--bento-text)] font-semibold">
                    {identityContext?.displayName || activeWorkspace?.name}
                  </div>
                  <div className="text-[11px] text-[var(--bento-muted)]">
                    {identityContext?.sector} · {identityContext?.email}
                    {identityContext?.website
                      ? ` · ${identityContext.website}`
                      : ""}
                  </div>

                  {identityContext?.missingProfileFields &&
                    identityContext.missingProfileFields.length > 0 && (
                      <div className="pt-2 border-t border-emerald-500/20 text-[11px] text-amber-600 dark:text-amber-300 flex items-center justify-between gap-2">
                        <span>
                          Missing:{" "}
                          {identityContext.missingProfileFields
                            .map((m) => m.label)
                            .join(", ")}
                        </span>
                        {onNavigateSection && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectTemplate(null);
                              onNavigateSection("profile");
                            }}
                            className="inline-flex items-center gap-1 underline font-semibold shrink-0 cursor-pointer"
                          >
                            Edit Artist DNA <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {inspectTemplate.accessTier === "pro" && tier !== "pro" && (
                  <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
                    <div className="font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                      <Lock className="w-4 h-4" /> Pro Membership Required
                    </div>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      This template requires an active Pro workspace
                      subscription before submission.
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

                {inspectTemplate.scope === "release_specific" ? (
                  <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="doc-linked-release"
                        className="font-bold text-[var(--bento-text)]"
                      >
                        Linked Release
                      </label>
                      <span className="font-mono text-[10px] uppercase text-sky-400">
                        Release-Specific
                      </span>
                    </div>
                    {activeReleasesList.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-[11px] text-[var(--bento-muted)]">
                          This template pairs directly with a release in your catalog. Create a release first to auto-fill title, release date, and credits, or fill the fields below manually.
                        </p>
                        {onNavigateSection && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectTemplate(null);
                              onNavigateSection("creative-department");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer whitespace-nowrap"
                          >
                            Create Release First
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <select
                        id="doc-linked-release"
                        value={selectedReleaseId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedReleaseId(nextId);
                          if (nextId && inspectTemplate) {
                            setFieldValues((prev) =>
                              applyReleaseFields(prev, inspectTemplate, nextId)
                            );
                          }
                        }}
                        className="w-full rounded-xl bg-[var(--bento-card)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                      >
                        {activeReleasesList.map((rel) => (
                          <option key={rel.id} value={rel.id}>
                            {rel.title} ({rel.releaseType || "Single"} · {rel.releaseDate || "TBA"})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[11px] text-[var(--bento-muted)]">
                    Evergreen Artist Document — ready immediately without a release link.
                  </div>
                )}

                <div className="space-y-3">
                  <div className="font-bold text-[var(--bento-text)]">
                    Document Details
                  </div>
                  {(inspectTemplate.fields || []).map(
                    (field: BusinessDocumentField) => {
                      const locked = field.editableByUser === false;
                      return (
                        <div key={field.key} className="space-y-1">
                          <label className="flex items-center justify-between font-semibold text-[var(--bento-text)]">
                            <span>
                              {field.label}
                              {field.required && (
                                <span className="text-rose-500 ml-0.5">*</span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                              {locked
                                ? "Verified Lock"
                                : field.autoFill
                                ? "Synced / Editable"
                                : "Document Field"}
                            </span>
                          </label>
                          {field.type === "textarea" ? (
                            <textarea
                              disabled={locked}
                              rows={
                                field.key === "lineItems" ||
                                field.key === "splitsTable"
                                  ? 4
                                  : 3
                              }
                              value={fieldValues[field.key] || ""}
                              onChange={(e) =>
                                setFieldValues({
                                  ...fieldValues,
                                  [field.key]: e.target.value,
                                })
                              }
                              placeholder={field.placeholder}
                              className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-65"
                            />
                          ) : field.type === "select" ? (
                            <select
                              disabled={locked}
                              value={
                                fieldValues[field.key] ||
                                field.options?.[0] ||
                                ""
                              }
                              onChange={(e) =>
                                setFieldValues({
                                  ...fieldValues,
                                  [field.key]: e.target.value,
                                })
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
                                setFieldValues({
                                  ...fieldValues,
                                  [field.key]: e.target.value,
                                })
                              }
                              placeholder={field.placeholder}
                              className="w-full rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] disabled:opacity-65"
                            />
                          )}
                        </div>
                      );
                    }
                  )}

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
                    className="px-4 py-2.5 rounded-xl border border-[var(--bento-border)] font-semibold text-[var(--bento-muted)] cursor-pointer"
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
                    {isSubmittingRequest
                      ? "Submitting..."
                      : "Request Document"}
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
                  Approved Document · {activeGeneratedDoc.id} · v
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
export default DocumentsHub;
