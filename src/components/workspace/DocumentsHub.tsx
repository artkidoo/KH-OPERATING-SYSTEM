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

type ArtistDocCategory = "contracts_rights" | "press_kits";

const ARTIST_DOC_CATEGORIES: Array<{
  id: ArtistDocCategory;
  label: string;
  description: string;
}> = [
  {
    id: "contracts_rights",
    label: "Contracts & Rights",
    description: "Agreements, split sheets, clearances and rights documents.",
  },
  {
    id: "press_kits",
    label: "Press Kits",
    description: "Artist bios, press sheets and release pitch materials.",
  },
];

function mapTemplateToDocGroup(
  tplOrMeta?:
    | Pick<BusinessDocumentTemplate, "id" | "name" | "category" | "documentType">
    | { id?: string; name?: string; category?: string; documentType?: string }
): ArtistDocCategory {
  const id = String(tplOrMeta?.id || "").toLowerCase();
  const name = String(tplOrMeta?.name || "").toLowerCase();
  const docType = String(tplOrMeta?.documentType || "").toLowerCase();
  const cat = String(tplOrMeta?.category || "").toLowerCase();

  if (
    id.includes("press") ||
    id.includes("epk") ||
    id.includes("bio") ||
    id.includes("pitch") ||
    id.includes("one-sheet") ||
    name.includes("press") ||
    name.includes("epk") ||
    name.includes("bio") ||
    name.includes("one-sheet") ||
    name.includes("pitch")
  ) {
    return "press_kits";
  }

  if (
    id.includes("collaboration") ||
    id.includes("tour-rider") ||
    id.includes("split") ||
    id.includes("management") ||
    id.includes("performance") ||
    id.includes("booking") ||
    name.includes("clearance") ||
    name.includes("rights") ||
    name.includes("rider") ||
    name.includes("license") ||
    name.includes("split") ||
    name.includes("agreement") ||
    name.includes("contract") ||
    docType === "nda" ||
    docType === "delivery-note" ||
    docType === "split-sheet" ||
    docType === "contract" ||
    docType === "service-agreement" ||
    docType === "booking-agreement" ||
    docType === "proposal" ||
    cat === "legal" ||
    cat === "sales" ||
    cat === "finance"
  ) {
    return "contracts_rights";
  }

  return "press_kits";
}

function getArtistCategoryLabel(group: ArtistDocCategory): string {
  return group === "contracts_rights" ? "Contracts & Rights" : "Press Kits";
}

function getCleanRequestStatus(status: string): { label: string; cls: string } {
  if (status === "needs_information") {
    return { label: "Needs Details", cls: "text-amber-500" };
  }
  if (status === "rejected" || status === "cancelled") {
    return { label: "Closed", cls: "text-[var(--bento-muted)]" };
  }
  return { label: "Pending Review", cls: "text-amber-400" };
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

  const [categoryFilter, setCategoryFilter] = useState<ArtistDocCategory | null>(null);
  const [showPrefilledFields, setShowPrefilledFields] = useState(false);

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

  const templateById = useMemo(() => {
    const map = new Map<string, BusinessDocumentTemplate>();
    for (const tpl of templates) {
      map.set(tpl.id, tpl);
    }
    return map;
  }, [templates]);

  const matchesCategory = useCallback(
    (
      meta?:
        | Pick<BusinessDocumentTemplate, "id" | "name" | "category" | "documentType">
        | { id?: string; name?: string; category?: string; documentType?: string }
    ) => {
      if (!categoryFilter) return true;
      return mapTemplateToDocGroup(meta) === categoryFilter;
    },
    [categoryFilter]
  );

  const activeReleasesList = useMemo(
    () => releases.filter((r) => !r.archived && r.status !== "cancelled"),
    [releases]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<ArtistDocCategory, number> = {
      contracts_rights: 0,
      press_kits: 0,
    };
    for (const tpl of templates) {
      counts[mapTemplateToDocGroup(tpl)] += 1;
    }
    return counts;
  }, [templates]);

  const filteredTemplates = useMemo(
    () => (categoryFilter ? templates.filter((tpl) => matchesCategory(tpl)) : []),
    [templates, categoryFilter, matchesCategory]
  );

  const filteredGeneratedDocs = useMemo(
    () =>
      generatedDocs.filter((doc) => {
        const meta = doc.templateSnapshot || templateById.get(doc.templateId) || {
          id: doc.templateId,
          name: doc.title,
        };
        return matchesCategory(meta);
      }),
    [generatedDocs, templateById, matchesCategory]
  );

  const filteredLegacyDocs = useMemo(
    () =>
      !categoryFilter || categoryFilter === "contracts_rights"
        ? legacyDocs
        : [],
    [legacyDocs, categoryFilter]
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
        const tpl = templateById.get(r.templateId) || {
          id: r.templateId,
          name: r.templateName,
        };
        return matchesCategory(tpl);
      }),
    [requests, templateById, matchesCategory]
  );

  const pastRequests = useMemo(
    () =>
      requests.filter((r) => {
        const isPast = ["rejected", "cancelled"].includes(r.status);
        if (!isPast) return false;
        const tpl = templateById.get(r.templateId) || {
          id: r.templateId,
          name: r.templateName,
        };
        return matchesCategory(tpl);
      }),
    [requests, templateById, matchesCategory]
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
    setShowPrefilledFields(false);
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
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-5">
        <div className="min-w-0 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
            Documents
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
            Document Centre
          </h1>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
            Contracts, rights documents, and press kits prefilled from your Artist DNA.
          </p>
        </div>

        {identityContext?.missingProfileFields &&
          identityContext.missingProfileFields.length > 0 &&
          onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection("profile")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-400 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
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
      </header>

      {/* Primary 2-Card Category Grid */}
      <section
        aria-label="Primary document categories"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        {ARTIST_DOC_CATEGORIES.map((cat) => {
          const active = categoryFilter === cat.id;
          const count = categoryCounts[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCategoryFilter((prev) => (prev === cat.id ? null : cat.id));
                setOpenLibrary(true);
              }}
              className={`rounded-xl border p-5 sm:p-6 text-left transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                active
                  ? "border-[#FF1E1E] bg-[#0C0C0C]"
                  : "border-[var(--bento-border)] bg-[#0B0B0B] hover:border-[#FF1E1E]/40"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <FileText className="w-4 h-4 text-[#FF1E1E] shrink-0" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--bento-subtle)] tabular-nums">
                    {count} {count === 1 ? "template" : "templates"}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[var(--bento-text)] tracking-tight">
                  {cat.label}
                </h2>
                <p className="text-xs text-[var(--bento-muted)] leading-relaxed">
                  {cat.description}
                </p>
              </div>
              <span className="text-xs font-bold text-[var(--bento-text)]">
                {active ? "Showing templates" : `Open ${cat.label}`}
              </span>
            </button>
          );
        })}
      </section>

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
                      Pending Review ({activeRequests.length})
                    </h2>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      {totalNeedsInfo > 0
                        ? `${totalNeedsInfo} document needs additional details`
                        : "Requested documents awaiting review and sign-off"}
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
                  {activeRequests.map((req) => {
                    const st = getCleanRequestStatus(req.status);
                    const groupLabel = getArtistCategoryLabel(
                      mapTemplateToDocGroup(
                        templateById.get(req.templateId) || {
                          id: req.templateId,
                          name: req.templateName,
                        }
                      )
                    );
                    const updatedLabel = req.updatedAt
                      ? new Date(req.updatedAt).toLocaleDateString()
                      : req.createdAt
                      ? new Date(req.createdAt).toLocaleDateString()
                      : "";
                    return (
                    <div key={req.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--bento-muted)]">
                            <span>{groupLabel}</span>
                            {req.releaseTitle && (
                              <>
                                <span>·</span>
                                <span className="text-[var(--bento-text)] font-semibold">
                                  {req.releaseTitle}
                                </span>
                              </>
                            )}
                            {updatedLabel && (
                              <>
                                <span>·</span>
                                <span>Updated {updatedLabel}</span>
                              </>
                            )}
                            <span>·</span>
                            <span className={`font-bold uppercase ${st.cls}`}>
                              {st.label}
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
                    );
                  })}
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
                      {filteredGeneratedDocs.map((doc) => {
                        const groupLabel = getArtistCategoryLabel(
                          mapTemplateToDocGroup(
                            doc.templateSnapshot || templateById.get(doc.templateId) || {
                              id: doc.templateId,
                              name: doc.title,
                            }
                          )
                        );
                        const dateStr = doc.approvedAt
                          ? new Date(doc.approvedAt).toLocaleDateString()
                          : doc.updatedAt
                          ? new Date(doc.updatedAt).toLocaleDateString()
                          : "";
                        return (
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
                                <span className="truncate">{groupLabel}</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                                  Final / Signed
                                </span>
                              </div>
                              <h3 className="text-sm font-bold text-[var(--bento-text)] mt-1 line-clamp-1">
                                {doc.title}
                              </h3>
                              <div className="text-[11px] text-[var(--bento-muted)] mt-0.5 tabular-nums truncate">
                                {doc.releaseTitle ? `${doc.releaseTitle} · ` : ""}
                                {dateStr ? `Updated ${dateStr}` : "Ready to export"}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--bento-border)]">
                              <button
                                type="button"
                                onClick={() => setActiveGeneratedDoc(doc)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>View &amp; Download</span>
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
                        );
                      })}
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
                      const groupLabel = getArtistCategoryLabel(mapTemplateToDocGroup(tpl));
                      const linkedReleaseLabel =
                        tpl.scope === "release_specific"
                          ? activeRelease?.title || activeReleasesList[0]?.title || "Release-linked"
                          : "Artist Profile";
                      const updatedLabel = tpl.updatedAt
                        ? new Date(tpl.updatedAt).toLocaleDateString()
                        : null;
                      const statusMeta = readyDoc
                        ? { text: "Final / Signed", cls: "text-emerald-600 dark:text-emerald-400" }
                        : req
                        ? { text: getCleanRequestStatus(req.status).label, cls: getCleanRequestStatus(req.status).cls }
                        : { text: "Draft", cls: "text-[var(--bento-muted)]" };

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
                              <div className="flex items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] text-[var(--bento-muted)]">
                                <span className="truncate">{groupLabel}</span>
                                <span className={`font-semibold whitespace-nowrap ${statusMeta.cls}`}>
                                  {statusMeta.text}
                                </span>
                              </div>

                              <h3 className="text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-1">
                                {tpl.name}
                              </h3>
                              <p className="text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                                {tpl.description}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--bento-subtle)] pt-0.5">
                                <span className="truncate">{linkedReleaseLabel}</span>
                                {updatedLabel && (
                                  <>
                                    <span>·</span>
                                    <span className="tabular-nums">Updated {updatedLabel}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="pt-2.5 border-t border-[var(--bento-border)] flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  readyDoc ? setActiveGeneratedDoc(readyDoc) : openInspectModal(tpl)
                                }
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
                              >
                                {readyDoc ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                    <span>View &amp; Download</span>
                                  </>
                                ) : proLocked ? (
                                  <>
                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                    <span>Unlock with Pro</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                    <span>Preview &amp; Prepare</span>
                                  </>
                                )}
                              </button>
                              {readyDoc && (
                                <button
                                  type="button"
                                  disabled={isExporting}
                                  onClick={() => void handleAuthorizedPdf(readyDoc)}
                                  aria-label={`Download PDF for ${tpl.name}`}
                                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>PDF</span>
                                </button>
                              )}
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
          {nothingVisible && categoryFilter !== null && (
            <div className="bento-card p-10 text-center space-y-2.5">
              <FileText className="mx-auto w-8 h-8 text-[var(--bento-muted)]" />
              <h2 className="text-sm font-bold text-[var(--bento-text)]">
                No documents in this category
              </h2>
              <p className="text-xs text-[var(--bento-muted)] max-w-md mx-auto">
                Switch categories to inspect available templates and requests.
              </p>
              <button
                type="button"
                onClick={() => setCategoryFilter(null)}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] px-3.5 py-2 text-xs font-semibold text-[var(--bento-text)] hover:bg-[var(--bento-elevated)] cursor-pointer"
              >
                Close Category
              </button>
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

                <div className="space-y-4">
                  {(() => {
                    const allFields = inspectTemplate.fields || [];
                    const prefilledFields = allFields.filter(
                      (f) => f.binding && String(fieldValues[f.key] || "").trim().length > 0
                    );
                    const specificFields = allFields.filter(
                      (f) => !(f.binding && String(fieldValues[f.key] || "").trim().length > 0)
                    );

                    const renderField = (field: BusinessDocumentField) => {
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
                                ? "Verified"
                                : field.binding && fieldValues[field.key]
                                ? "From Artist DNA"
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
                    };

                    return (
                      <>
                        {prefilledFields.length > 0 && (
                          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)]/60 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[var(--bento-text)]">
                                Prefilled from Artist DNA ({prefilledFields.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowPrefilledFields((prev) => !prev)}
                                className="text-[11px] font-semibold text-[#FF1E1E] hover:underline cursor-pointer"
                              >
                                {showPrefilledFields ? "Hide" : "Confirm or Edit"}
                              </button>
                            </div>
                            {!showPrefilledFields ? (
                              <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                                {prefilledFields.map((f) => (
                                  <div
                                    key={f.key}
                                    className="flex items-baseline justify-between gap-3"
                                  >
                                    <span className="text-[var(--bento-muted)] shrink-0">
                                      {f.label}
                                    </span>
                                    <span className="text-[var(--bento-text)] font-medium truncate text-right">
                                      {fieldValues[f.key]}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="space-y-3 pt-1">
                                {prefilledFields.map(renderField)}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="space-y-3">
                          <div className="font-bold text-[var(--bento-text)]">
                            Document-Specific Details
                          </div>
                          {specificFields.length > 0 ? (
                            specificFields.map(renderField)
                          ) : (
                            <p className="text-[11px] text-[var(--bento-muted)]">
                              All required fields were prefilled from your Artist DNA. Review and confirm above before submitting.
                            </p>
                          )}
                        </div>

                        <p className="text-[11px] text-[var(--bento-subtle)] border-l-2 border-[var(--bento-border)] pl-3 leading-relaxed">
                          Artist DNA prefills general artist details only. Legal identity, ownership, rights, publishing splits, terms, and signatures are never invented or assumed—confirm them directly for each document.
                        </p>
                      </>
                    );
                  })()}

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
