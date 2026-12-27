import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Disc3,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileCode2,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  User,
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
  DocumentReleaseSummaryDto,
  DocumentRequestDto,
  GeneratedDocumentDto,
  api,
} from "../../services/api";
import { DocumentRenderer } from "../documents/DocumentRenderer";
import { ARTIST_EPK_PAGES } from "../documents/ArtistEpkPublication";
import { RELEASE_EPK_PAGES } from "../documents/ReleaseEpkPublication";
import {
  downloadAuthorizedDocumentHtmlFile,
  exportAuthorizedDocumentPdf,
  exportGeneratedDocumentPdf,
  printAuthorizedDocumentById,
} from "../../utils/documentExport";
import { DocumentsGallerySkeleton } from "../skeletons/ModuleSkeletons";

type PrimaryDestination = "artist_identity" | "release_press_kits";
type StatusFilter = "all" | "ready" | "needs_details" | "update_available";

const DESTINATIONS: Array<{
  id: PrimaryDestination;
  eyebrow: string;
  label: string;
  description: string;
  scope: "evergreen" | "release_specific";
}> = [
  {
    id: "artist_identity",
    eyebrow: "Lifetime · Artist DNA",
    label: "Artist Identity",
    description:
      "Career EPK, biography, booking profile and standing agreements synced from Artist DNA.",
    scope: "evergreen",
  },
  {
    id: "release_press_kits",
    eyebrow: "Release-Specific",
    label: "Release Press Kits",
    description:
      "Release EPK, official press release and credits sheet tied strictly to one release.",
    scope: "release_specific",
  },
];

function isEditorialInstantDoc(tpl: BusinessDocumentTemplate): boolean {
  return tpl.requiresApproval === false;
}

function getRequestStatusLabel(status: string): { label: string; cls: string } {
  if (status === "needs_information") {
    return { label: "Needs Details", cls: "text-amber-400" };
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
  const { releases, activeRelease, artistDNA } = useWorkspace();
  const { tier: membershipTier } = useMembership();

  const [templates, setTemplates] = useState<BusinessDocumentTemplate[]>([]);
  const [requests, setRequests] = useState<DocumentRequestDto[]>([]);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocumentDto[]>([]);
  const [releasesSummary, setReleasesSummary] = useState<DocumentReleaseSummaryDto[]>([]);
  const [identityContext, setIdentityContext] =
    useState<DocumentIdentityContextDto | null>(null);
  const [serverTier, setServerTier] = useState<"free" | "pro" | "premier">(
    membershipTier === "premier" ? "premier" : membershipTier === "pro" ? "pro" : "free"
  );
  const [loading, setLoading] = useState(true);

  const [destination, setDestination] = useState<PrimaryDestination>("artist_identity");
  const [selectedReleaseId, setSelectedReleaseId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Legal/approval request modal
  const [inspectTemplate, setInspectTemplate] =
    useState<BusinessDocumentTemplate | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [requestDetails, setRequestDetails] = useState("");
  const [showPrefilledFields, setShowPrefilledFields] = useState(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  // Request clarification reply
  const [clarifyingReqId, setClarifyingReqId] = useState<string | null>(null);
  const [clarifyReply, setClarifyReply] = useState("");
  const [isUpdatingReq, setIsUpdatingReq] = useState(false);

  // Flagship Studio Viewer / Editor Modal
  const [studioDoc, setStudioDoc] = useState<GeneratedDocumentDto | null>(null);
  const [studioPage, setStudioPage] = useState<number | "all">("all");
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});
  const [isGeneratingId, setIsGeneratingId] = useState<string | null>(null);
  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [isRefreshingDoc, setIsRefreshingDoc] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedShowcaseUrl, setCopiedShowcaseUrl] = useState(false);
  const [epkAssistBusy, setEpkAssistBusy] = useState(false);
  const [epkEvidenceLedger, setEpkEvidenceLedger] = useState<
    Array<{ claim: string; evidenceSource: string; verifiedRecordRef: string }>
  >([]);
  const authorizedPrintRef = useRef<HTMLDivElement | null>(null);

  const activeReleasesList = useMemo(() => {
    if (releasesSummary.length > 0) return releasesSummary;
    return releases
      .filter((r) => !r.archived && r.status !== "cancelled")
      .map((r) => ({
        id: r.id,
        title: r.title,
        artistName: identityContext?.displayName || "",
        releaseType: r.releaseType || "Release",
        releaseDate: r.releaseDate || "",
        status: r.status || "draft",
        hasCover: Boolean(r.coverUrl),
        trackCount: Array.isArray(r.tracks) ? r.tracks.length : 0,
      }));
  }, [releasesSummary, releases, identityContext?.displayName]);

  const effectiveReleaseId = useMemo(() => {
    if (selectedReleaseId && activeReleasesList.some((r) => r.id === selectedReleaseId)) {
      return selectedReleaseId;
    }
    if (activeRelease && activeReleasesList.some((r) => r.id === activeRelease.id)) {
      return activeRelease.id;
    }
    return activeReleasesList[0]?.id || "";
  }, [selectedReleaseId, activeRelease, activeReleasesList]);

  const loadWorkspaceCatalog = useCallback(
    async (releaseOverride?: string) => {
      if (!activeWorkspace?.id || !token) return;
      setLoading(true);
      try {
        const res = await api.documentStudio.getWorkspaceCatalog(
          activeWorkspace.id,
          releaseOverride || undefined
        );
        setTemplates(res.templates || []);
        setRequests(res.requests || []);
        setGeneratedDocs(res.generatedDocuments || []);
        setIdentityContext(res.identityContext || null);
        if (Array.isArray(res.releasesSummary)) {
          setReleasesSummary(res.releasesSummary);
        }
        if (res.eligibility?.effectiveTier) {
          setServerTier(res.eligibility.effectiveTier);
        }
      } catch (err: any) {
        onNotify(err?.message || "Failed to load Document Centre.", "error");
      } finally {
        setLoading(false);
      }
    },
    [activeWorkspace?.id, token, onNotify]
  );

  useEffect(() => {
    void loadWorkspaceCatalog(
      destination === "release_press_kits" && effectiveReleaseId
        ? effectiveReleaseId
        : undefined
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace?.id, token, destination, effectiveReleaseId, artistDNA?.updatedAt]);

  const tier: "free" | "pro" | "premier" =
    serverTier ||
    (membershipTier === "premier"
      ? "premier"
      : membershipTier === "pro"
      ? "pro"
      : "free");

  const selectedReleaseObj = useMemo(
    () => activeReleasesList.find((r) => r.id === effectiveReleaseId) || null,
    [activeReleasesList, effectiveReleaseId]
  );

  const findDocForTemplate = useCallback(
    (tpl: BusinessDocumentTemplate): GeneratedDocumentDto | undefined => {
      if (tpl.scope === "release_specific") {
        if (!effectiveReleaseId) return undefined;
        return generatedDocs.find(
          (d) =>
            d.templateId === tpl.id &&
            d.status === "ready" &&
            d.releaseId === effectiveReleaseId
        );
      }
      return generatedDocs.find(
        (d) => d.templateId === tpl.id && d.status === "ready" && !d.releaseId
      );
    },
    [generatedDocs, effectiveReleaseId]
  );

  const findActiveRequestForTemplate = useCallback(
    (tpl: BusinessDocumentTemplate): DocumentRequestDto | undefined => {
      return requests.find((r) => {
        if (r.templateId !== tpl.id) return false;
        if (["cancelled", "rejected"].includes(r.status)) return false;
        if (tpl.scope === "release_specific" && effectiveReleaseId) {
          return r.releaseId === effectiveReleaseId;
        }
        return true;
      });
    },
    [requests, effectiveReleaseId]
  );

  const getTemplateStatus = useCallback(
    (
      tpl: BusinessDocumentTemplate
    ): {
      key: "ready" | "update_available" | "needs_details" | "pending_review" | "template";
      label: string;
      cls: string;
    } => {
      const doc = findDocForTemplate(tpl);
      if (doc) {
        if (doc.freshness?.isStale) {
          return { key: "update_available", label: "Update Available", cls: "text-amber-400" };
        }
        return { key: "ready", label: "Ready", cls: "text-emerald-400" };
      }
      const req = findActiveRequestForTemplate(tpl);
      if (req) {
        if (req.status === "needs_information") {
          return { key: "needs_details", label: "Needs Details", cls: "text-amber-400" };
        }
        return { key: "pending_review", label: "Pending Review", cls: "text-amber-400" };
      }
      if (tpl.scope === "release_specific" && !effectiveReleaseId) {
        return { key: "needs_details", label: "Select Release", cls: "text-amber-400" };
      }
      if (
        tpl.scope !== "release_specific" &&
        identityContext?.missingProfileFields &&
        identityContext.missingProfileFields.length > 0 &&
        (tpl.id === "artist-epk" || tpl.id === "artist-biography")
      ) {
        return { key: "needs_details", label: "Needs Details", cls: "text-amber-400" };
      }
      return { key: "template", label: "Template", cls: "text-[var(--bento-muted)]" };
    },
    [findDocForTemplate, findActiveRequestForTemplate, effectiveReleaseId, identityContext]
  );

  const destinationTemplates = useMemo(() => {
    const wantedScope =
      destination === "artist_identity" ? "evergreen" : "release_specific";
    return templates.filter((t) => (t.scope || "evergreen") === wantedScope);
  }, [templates, destination]);

  const scopeCounts = useMemo(() => {
    const evergreen = templates.filter((t) => (t.scope || "evergreen") === "evergreen").length;
    const release = templates.filter((t) => t.scope === "release_specific").length;
    return { artist_identity: evergreen, release_press_kits: release };
  }, [templates]);

  const staleCount = useMemo(
    () =>
      destinationTemplates.filter(
        (tpl) => findDocForTemplate(tpl)?.freshness?.isStale
      ).length,
    [destinationTemplates, findDocForTemplate]
  );

  const readyInScopeCount = useMemo(
    () => destinationTemplates.filter((tpl) => Boolean(findDocForTemplate(tpl))).length,
    [destinationTemplates, findDocForTemplate]
  );

  const visibleTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return destinationTemplates.filter((tpl) => {
      if (
        q &&
        !tpl.name.toLowerCase().includes(q) &&
        !tpl.description.toLowerCase().includes(q) &&
        !(tpl.documentType || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter === "all") return true;
      const st = getTemplateStatus(tpl).key;
      if (statusFilter === "ready") return st === "ready";
      if (statusFilter === "update_available") return st === "update_available";
      if (statusFilter === "needs_details") return st === "needs_details";
      return true;
    });
  }, [destinationTemplates, searchQuery, statusFilter, getTemplateStatus]);

  const activeRequests = useMemo(
    () =>
      requests.filter((r) =>
        ["requested", "under_review", "needs_information", "in_production"].includes(r.status)
      ),
    [requests]
  );

  const openStudioModal = (doc: GeneratedDocumentDto) => {
    setStudioDoc(doc);
    setStudioPage(
      doc.templateId === "artist-epk" || doc.templateId === "artist-release-onesheet"
        ? "all"
        : "all"
    );
    setEditDraft({ ...(doc.resolvedValues || {}) });
    setShowEditDrawer(false);
  };

  const handleInstantGenerate = async (tpl: BusinessDocumentTemplate) => {
    if (!activeWorkspace?.id) return;
    if (tpl.accessTier === "pro" && tier !== "pro" && tier !== "premier") {
      onNotify(`${tpl.name} requires an active Pro or Premier plan.`, "error");
      return;
    }
    if (tpl.scope === "release_specific" && !effectiveReleaseId) {
      onNotify("Create or select a release first to generate its press kit.", "error");
      return;
    }
    setIsGeneratingId(tpl.id);
    try {
      const res = await api.documentStudio.generateDocument(activeWorkspace.id, {
        templateId: tpl.id,
        releaseId: tpl.scope === "release_specific" ? effectiveReleaseId : undefined,
      });
      await loadWorkspaceCatalog(
        destination === "release_press_kits" && effectiveReleaseId
          ? effectiveReleaseId
          : undefined
      );
      openStudioModal(res.document);
      onNotify(
        res.reused
          ? `Opened updated "${res.document.title}".`
          : `Generated "${res.document.title}" from your canonical data.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not generate document.", "error");
    } finally {
      setIsGeneratingId(null);
    }
  };

  const handleRunAiEpkAssist = async (releaseScopedId?: string) => {
    if (!activeWorkspace?.id) return;
    setEpkAssistBusy(true);
    try {
      const res = await api.phase3Intelligence.runEpkAssist(activeWorkspace.id, {
        ...(releaseScopedId ? { releaseId: releaseScopedId } : {}),
        focusTone: "editorial",
        saveAsDocumentDraft: true,
        useAi: true,
      });
      setEpkEvidenceLedger(res.evidenceLedger || []);
      const refreshed = await api.documentStudio.getWorkspaceCatalog(
        activeWorkspace.id,
        destination === "release_press_kits" && effectiveReleaseId
          ? effectiveReleaseId
          : undefined
      );
      const nextDocs = refreshed.generatedDocuments || [];
      setGeneratedDocs(nextDocs);
      if (res.persistedDocumentId) {
        const matched = nextDocs.find((d) => d.id === res.persistedDocumentId);
        if (matched) openStudioModal(matched);
      }
      onNotify(
        `AI EPK Draft assembled from ${(res.evidenceLedger || []).length} verified record(s). Zero unverified claims added.`,
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not assemble AI EPK draft.", "error");
    } finally {
      setEpkAssistBusy(false);
    }
  };

  const handleSaveStudioEdits = async () => {
    if (!activeWorkspace?.id || !studioDoc) return;
    setIsSavingDoc(true);
    try {
      const res = await api.documentStudio.updateGeneratedDocument(
        activeWorkspace.id,
        studioDoc.id,
        { values: editDraft }
      );
      setStudioDoc({
        ...res.document,
        freshness: studioDoc.freshness,
      });
      setGeneratedDocs((prev) =>
        prev.map((d) =>
          d.id === res.document.id ? { ...res.document, freshness: d.freshness } : d
        )
      );
      onNotify("Changes saved and protected from future source refreshes.", "success");
      setShowEditDrawer(false);
    } catch (err: any) {
      onNotify(err?.message || "Could not save edits.", "error");
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleRefreshStudioDoc = async (mode: "preserve_manual" | "overwrite_all") => {
    if (!activeWorkspace?.id || !studioDoc) return;
    setIsRefreshingDoc(true);
    try {
      const res = await api.documentStudio.refreshGeneratedDocument(
        activeWorkspace.id,
        studioDoc.id,
        mode
      );
      setStudioDoc(res.document);
      setEditDraft({ ...(res.document.resolvedValues || {}) });
      setGeneratedDocs((prev) =>
        prev.map((d) => (d.id === res.document.id ? res.document : d))
      );
      const preservedCount = res.preservedKeys?.length || 0;
      onNotify(
        mode === "preserve_manual" && preservedCount > 0
          ? `Refreshed from source while keeping ${preservedCount} manual ${preservedCount === 1 ? "edit" : "edits"}.`
          : "Document synced to latest canonical source data.",
        "success"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not refresh document.", "error");
    } finally {
      setIsRefreshingDoc(false);
    }
  };

  const openLegalRequestModal = (tpl: BusinessDocumentTemplate) => {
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
    if (tpl.scope === "release_specific" && identityContext?.releaseTitle) {
      if ((tpl.fields || []).some((f) => f.key === "releaseTitle")) {
        initial.releaseTitle = identityContext.releaseTitle;
      }
      if ((tpl.fields || []).some((f) => f.key === "releaseDate") && identityContext.releaseDate) {
        initial.releaseDate = identityContext.releaseDate;
      }
      if ((tpl.fields || []).some((f) => f.key === "isrc") && identityContext.releaseIsrc) {
        initial.isrc = identityContext.releaseIsrc;
      }
      if ((tpl.fields || []).some((f) => f.key === "genre") && identityContext.releaseGenre) {
        initial.genre = identityContext.releaseGenre;
      }
    }
    setFieldValues(initial);
    setRequestDetails("");
    setShowPrefilledFields(false);
    setInspectTemplate(tpl);
  };

  const handleSubmitLegalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !inspectTemplate) return;
    const missingRequired = (inspectTemplate.fields || []).find(
      (f) =>
        f.required &&
        f.editableByUser !== false &&
        !String(fieldValues[f.key] || "").trim()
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
          requestDetails.trim() ||
          `Requesting verified production of ${inspectTemplate.name}.`,
        requestedFields: fieldValues,
        releaseId:
          inspectTemplate.scope === "release_specific" && effectiveReleaseId
            ? effectiveReleaseId
            : undefined,
      });
      onNotify(`${inspectTemplate.name} submitted for review.`, "success");
      setInspectTemplate(null);
      await loadWorkspaceCatalog(
        destination === "release_press_kits" && effectiveReleaseId
          ? effectiveReleaseId
          : undefined
      );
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
      onNotify("Updated details submitted.", "success");
      setClarifyingReqId(null);
      setClarifyReply("");
      await loadWorkspaceCatalog();
    } catch (err: any) {
      onNotify(err?.message || "Could not submit clarification.", "error");
    } finally {
      setIsUpdatingReq(false);
    }
  };

  const handleDownloadPdf = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      if (doc.isSelfGenerated) {
        await exportGeneratedDocumentPdf(doc);
      } else {
        await exportAuthorizedDocumentPdf(
          activeWorkspace.id,
          doc.id,
          authorizedPrintRef.current
        );
      }
      onNotify(`Exported PDF for "${doc.title}".`, "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not export PDF.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadHtml = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await downloadAuthorizedDocumentHtmlFile(activeWorkspace.id, doc.id);
      onNotify(`Downloaded HTML for "${doc.title}".`, "success");
    } catch (err: any) {
      onNotify(err?.message || "HTML export failed.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = async (doc: GeneratedDocumentDto) => {
    if (!activeWorkspace?.id) return;
    setIsExporting(true);
    try {
      await printAuthorizedDocumentById(activeWorkspace.id, doc.id);
      onNotify("Opened print dialog.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Could not open print dialog.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopySummary = async (doc: GeneratedDocumentDto) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    const ctx = (doc.identitySnapshot || {}) as Partial<DocumentIdentityContextDto>;
    const summary = [
      doc.title,
      `Artist: ${ctx.displayName || activeWorkspace?.name || ""}`,
      doc.releaseTitle ? `Release: ${doc.releaseTitle} (${ctx.releaseDate || "Date TBA"})` : "",
      ctx.artistBioShort || ctx.bio || "",
      ctx.email ? `Contact: ${ctx.email}` : "",
      ctx.website ? `Web: ${ctx.website}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      onNotify("Press summary copied to clipboard.", "success");
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      onNotify("Clipboard unavailable in this browser context.", "error");
    }
  };

  const publicShowcasePath =
    artistDNA?.publicEnabled && artistDNA?.publicSlug
      ? `/artist/${encodeURIComponent(String(artistDNA.publicSlug))}`
      : "";

  const handleCopyShowcaseUrl = async () => {
    if (!publicShowcasePath) {
      if (onNavigateSection) {
        onNavigateSection("profile");
        onNotify("Enable Public Artist Showcase in Artist DNA to publish a shareable press link.", "info");
      }
      return;
    }
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${publicShowcasePath}`
        : publicShowcasePath;
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShowcaseUrl(true);
      onNotify("Public Artist Showcase link copied.", "success");
      setTimeout(() => setCopiedShowcaseUrl(false), 1800);
    } catch {
      onNotify("Clipboard unavailable in this browser context.", "error");
    }
  };

  const handleCardAction = (tpl: BusinessDocumentTemplate) => {
    const existingDoc = findDocForTemplate(tpl);
    if (existingDoc) {
      openStudioModal(existingDoc);
      return;
    }
    if (isEditorialInstantDoc(tpl)) {
      void handleInstantGenerate(tpl);
    } else {
      openLegalRequestModal(tpl);
    }
  };

  const flagshipEpkTemplate = useMemo(
    () => templates.find((t) => t.id === "artist-epk") || null,
    [templates]
  );
  const flagshipEpkDoc = flagshipEpkTemplate
    ? findDocForTemplate(flagshipEpkTemplate)
    : undefined;

  const studioPagesList =
    studioDoc?.templateId === "artist-epk"
      ? ARTIST_EPK_PAGES
      : studioDoc?.templateId === "artist-release-onesheet"
      ? RELEASE_EPK_PAGES
      : null;

  const manualKeysSet = useMemo(
    () => new Set(studioDoc?.manuallyEditedKeys || []),
    [studioDoc?.manuallyEditedKeys]
  );

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-5 py-5 sm:py-7 space-y-6 animate-fadeIn">
      {/* Editorial Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--bento-border)] pb-5">
        <div className="min-w-0 space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FF1E1E] font-bold">
            Document Centre
          </div>
          <h1
            className="text-3xl sm:text-4xl font-semibold text-[var(--bento-text)] tracking-tight leading-none"
          >
            Artist Identity &amp; Release Press Kits
          </h1>
          <p className="text-xs text-[var(--bento-muted)] max-w-2xl leading-relaxed">
            Editorial press kits, career documents and agreements populated directly from your Artist DNA and canonical release catalog.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bento-muted)]">
          <span className="tabular-nums">
            <strong className="text-[var(--bento-text)]">{readyInScopeCount}</strong>/{destinationTemplates.length} Ready
          </span>
          {staleCount > 0 && (
            <>
              <span>·</span>
              <span className="text-amber-400 font-semibold tabular-nums">
                {staleCount} Update{staleCount === 1 ? "" : "s"} Available
              </span>
            </>
          )}
          {identityContext?.missingProfileFields &&
            identityContext.missingProfileFields.length > 0 &&
            onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("profile")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[10px] font-semibold text-amber-400 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
              >
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>
                  Complete Artist DNA ({identityContext.missingProfileFields.length})
                </span>
              </button>
            )}
        </div>
      </header>

      {/* Two Primary Destinations — Forced 2-Column Grid on ALL Devices */}
      <section
        aria-label="Document categories"
        className="grid grid-cols-2 gap-2.5 sm:gap-4"
      >
        {DESTINATIONS.map((dest) => {
          const active = destination === dest.id;
          const Icon = dest.id === "artist_identity" ? User : Disc3;
          return (
            <button
              key={dest.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setDestination(dest.id);
                setStatusFilter("all");
              }}
              className={`min-w-0 rounded-xl border p-3.5 sm:p-5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2.5 sm:gap-3 ${
                active
                  ? "border-[#FF1E1E] bg-[#080808]"
                  : "border-[var(--bento-border)] bg-[#0B0B0B] hover:border-white/25"
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.14em]">
                  <span className="inline-flex items-center gap-1.5 text-[#FF1E1E] font-bold truncate">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{dest.eyebrow}</span>
                    <span className="sm:hidden">
                      {dest.id === "artist_identity" ? "Lifetime" : "Release"}
                    </span>
                  </span>
                  <span className="text-[var(--bento-subtle)] tabular-nums shrink-0">
                    {scopeCounts[dest.id]}
                  </span>
                </div>
                <h2
                  className="text-base sm:text-2xl font-semibold text-[#F5F2EB] leading-tight tracking-tight"
                >
                  {dest.label}
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-relaxed line-clamp-2">
                  {dest.description}
                </p>
              </div>
              <div className="font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-white/75">
                {active ? "Active Destination" : "Switch View"}
              </div>
            </button>
          );
        })}
      </section>

      {/* Flagship Artist EPK Feature Strip (only on Artist Identity without active search) */}
      {!loading &&
        destination === "artist_identity" &&
        flagshipEpkTemplate &&
        !searchQuery.trim() &&
        statusFilter === "all" && (
          <section className="rounded-xl border border-white/15 bg-[#080808] overflow-hidden">
            <div className="h-[3px] w-full bg-[#FF1E1E]" />
            <div className="grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-6 p-4 sm:p-7 items-center">
              <div className="space-y-3 min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FF1E1E] font-bold">
                  Flagship Publication · 5 Editorial Pages
                </div>
                <h2
                  className="text-2xl sm:text-4xl font-semibold text-[#F5F2EB] leading-[1.02] tracking-tight"
                >
                  {identityContext?.displayName || activeWorkspace?.name} — Official Artist EPK
                </h2>
                <p className="text-xs sm:text-sm text-white/65 leading-relaxed max-w-xl">
                  Cover plate, artistic introduction, short &amp; extended press bio, real discography, career markers, press clippings, visual identity and booking desk — formatted for Obsidian, Warm Paper and Signal Red PDF export.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isGeneratingId === flagshipEpkTemplate.id}
                    onClick={() => handleCardAction(flagshipEpkTemplate)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isGeneratingId === flagshipEpkTemplate.id
                      ? "Generating EPK..."
                      : flagshipEpkDoc
                      ? "Open 8-Page EPK Studio"
                      : "Generate Artist EPK"}
                  </button>
                  {flagshipEpkDoc && (
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleDownloadPdf(flagshipEpkDoc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-4 py-2.5 text-xs font-semibold text-[#F5F2EB] hover:bg-white/5 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export PDF
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={epkAssistBusy}
                    onClick={() => void handleRunAiEpkAssist()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-[#F5F2EB] hover:bg-white/10 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{epkAssistBusy ? "Assembling Draft..." : "AI EPK Draft Assist"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyShowcaseUrl()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3.5 py-2.5 text-xs font-semibold text-[#F5F2EB]/90 hover:bg-white/5 cursor-pointer whitespace-nowrap"
                  >
                    {copiedShowcaseUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {publicShowcasePath
                        ? copiedShowcaseUrl
                          ? "Showcase Link Copied"
                          : "Copy Showcase Link"
                        : "Enable Public Showcase"}
                    </span>
                  </button>
                </div>
                {flagshipEpkDoc?.freshness?.isStale && (
                  <p className="text-[11px] font-mono text-amber-400">
                    Artist DNA changed since last sync — open to refresh while keeping your manual edits.
                  </p>
                )}
                {epkEvidenceLedger.length > 0 && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-2.5 text-[11px] space-y-1">
                    <div className="font-mono text-[10px] uppercase font-bold text-emerald-400">
                      Grounded Evidence Ledger ({epkEvidenceLedger.length} verified claims)
                    </div>
                    <div className="text-white/75 line-clamp-2">
                      {epkEvidenceLedger.slice(0, 3).map((e) => `${e.claim} (${e.evidenceSource})`).join(" · ")}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleCardAction(flagshipEpkTemplate)}
                className="block w-full text-left cursor-pointer"
              >
                <DocumentRenderer
                  template={flagshipEpkTemplate}
                  values={flagshipEpkDoc?.resolvedValues}
                  identityContext={flagshipEpkDoc?.identitySnapshot || identityContext}
                  mode="thumbnail"
                />
              </button>
            </div>
          </section>
        )}

      {/* Release Switcher (strictly scoped to ONE canonical release) */}
      {destination === "release_press_kits" && (
        <section className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#FF1E1E] font-bold">
              Active Release Context
            </div>
            <p className="text-xs text-[var(--bento-muted)]">
              {selectedReleaseObj
                ? `All documents below pull strictly from "${selectedReleaseObj.title}" (${selectedReleaseObj.releaseType} · ${selectedReleaseObj.releaseDate || "Date TBA"}).`
                : "Create a release first to generate release-specific press kits without manual re-entry."}
            </p>
          </div>
          {activeReleasesList.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Select release for press kit documents"
                value={effectiveReleaseId}
                onChange={(e) => setSelectedReleaseId(e.target.value)}
                className="rounded-lg bg-[#080808] border border-white/20 px-3 py-2 text-xs font-semibold text-[#F5F2EB] sm:min-w-[230px]"
              >
                {activeReleasesList.map((rel) => (
                  <option key={rel.id} value={rel.id}>
                    {rel.title} ({rel.releaseType} · {rel.releaseDate || "TBA"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={epkAssistBusy || !effectiveReleaseId}
                onClick={() => void handleRunAiEpkAssist(effectiveReleaseId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-[#F5F2EB] hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>{epkAssistBusy ? "Drafting..." : "AI One-Sheet Assist"}</span>
              </button>
            </div>
          ) : (
            onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection("creative-department")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3.5 py-2 text-xs font-bold text-white shrink-0 cursor-pointer"
              >
                Create Release <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </section>
      )}

      {/* Search & Status Filters */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[var(--bento-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${destination === "artist_identity" ? "Artist Identity" : "Release"} documents...`}
            className="w-full rounded-lg bg-[#0B0B0B] border border-[var(--bento-border)] pl-9 pr-3 py-2 text-xs text-[var(--bento-text)] placeholder:text-[var(--bento-muted)] focus:outline-none focus:border-[#FF1E1E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em]">
          {(
            [
              { id: "all", label: "All" },
              { id: "ready", label: "Ready" },
              { id: "update_available", label: "Updates" },
              { id: "needs_details", label: "Needs Details" },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? "border-[#FF1E1E] text-[#F5F2EB] bg-[#FF1E1E]/15 font-bold"
                    : "border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Review Requests Banner (for Legal/Contracts workflow) */}
      {activeRequests.length > 0 && (
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-400 font-bold">
            Active Contract &amp; Review Requests ({activeRequests.length})
          </div>
          <div className="divide-y divide-white/10">
            {activeRequests.map((req) => {
              const st = getRequestStatusLabel(req.status);
              return (
                <div key={req.id} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--bento-text)]">
                        {req.templateName}
                      </span>
                      {req.releaseTitle && (
                        <span className="text-[var(--bento-muted)]"> · {req.releaseTitle}</span>
                      )}
                      <span className={`ml-2 font-mono text-[10px] uppercase font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                    {req.status === "needs_information" && (
                      <button
                        type="button"
                        onClick={() => {
                          setClarifyingReqId(clarifyingReqId === req.id ? null : req.id);
                          setClarifyReply("");
                        }}
                        className="rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-black cursor-pointer"
                      >
                        Provide Info
                      </button>
                    )}
                  </div>
                  {req.infoPrompt && (
                    <p className="text-[11px] text-amber-300">{req.infoPrompt}</p>
                  )}
                  {clarifyingReqId === req.id && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={clarifyReply}
                        onChange={(e) => setClarifyReply(e.target.value)}
                        placeholder="Add requested clarification..."
                        className="flex-1 rounded-lg bg-[#080808] border border-white/20 px-3 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={isUpdatingReq || !clarifyReply.trim()}
                        onClick={() => void handleSubmitClarification(req)}
                        className="rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                      >
                        Submit
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Document Grid — Forced 2-Column Mobile Grid */}
      {loading ? (
        <DocumentsGallerySkeleton />
      ) : visibleTemplates.length === 0 ? (
        <div className="rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] p-10 text-center space-y-2">
          <FileText className="w-7 h-7 mx-auto text-[var(--bento-muted)]" />
          <div className="text-sm font-semibold text-[var(--bento-text)]">
            No matching documents
          </div>
          <p className="text-xs text-[var(--bento-muted)]">
            Clear your search or status filter to view all documents in this category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {visibleTemplates.map((tpl) => {
            const doc = findDocForTemplate(tpl);
            const statusMeta = getTemplateStatus(tpl);
            const instant = isEditorialInstantDoc(tpl);
            const proLocked =
              tpl.accessTier === "pro" && tier !== "pro" && tier !== "premier";
            const generating = isGeneratingId === tpl.id;
            const thumbCtx = doc?.identitySnapshot || identityContext;
            const thumbValues = doc?.resolvedValues || {};

            return (
              <article
                key={tpl.id}
                className="min-w-0 rounded-xl border border-[var(--bento-border)] bg-[#0B0B0B] overflow-hidden flex flex-col justify-between transition-colors hover:border-white/25"
              >
                <div className="p-2 sm:p-3 bg-[#080808] border-b border-[var(--bento-border)]">
                  <button
                    type="button"
                    onClick={() => handleCardAction(tpl)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <DocumentRenderer
                      template={tpl}
                      values={thumbValues}
                      identityContext={thumbCtx}
                      mode="thumbnail"
                      watermarked={!doc && !instant}
                    />
                  </button>
                </div>

                <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.12em]">
                      <span className="text-[var(--bento-subtle)] truncate">
                        {tpl.scope === "release_specific" ? "Release" : "Lifetime"}
                      </span>
                      <span className={`font-bold shrink-0 whitespace-nowrap ${statusMeta.cls}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <h3 className="text-xs sm:text-sm font-bold text-[var(--bento-text)] leading-snug line-clamp-2 sm:line-clamp-1">
                      {tpl.name}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] line-clamp-2 leading-relaxed">
                      {tpl.description}
                    </p>
                    <div className="font-mono text-[9px] sm:text-[10px] text-[var(--bento-subtle)] truncate pt-0.5">
                      {tpl.scope === "release_specific"
                        ? selectedReleaseObj?.title || "Select a release"
                        : "Synced from Artist DNA"}
                      {doc?.freshness?.isStale ? " · Source updated" : ""}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[var(--bento-border)] flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => handleCardAction(tpl)}
                      className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF1E1E] px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {doc ? (
                        <>
                          <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="sm:hidden">Open</span>
                          <span className="hidden sm:inline">Open Studio</span>
                        </>
                      ) : proLocked ? (
                        <>
                          <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>Pro</span>
                        </>
                      ) : instant ? (
                        <>
                          <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="sm:hidden">{generating ? "..." : "Create"}</span>
                          <span className="hidden sm:inline">
                            {generating ? "Generating..." : "Generate"}
                          </span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="sm:hidden">Request</span>
                          <span className="hidden sm:inline">Prepare &amp; Request</span>
                        </>
                      )}
                    </button>

                    {doc && (
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleDownloadPdf(doc)}
                        aria-label={`Download PDF for ${tpl.name}`}
                        className="rounded-lg border border-[var(--bento-border)] p-1.5 sm:p-2 text-[var(--bento-text)] hover:bg-white/5 cursor-pointer shrink-0"
                      >
                        <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: FLAGSHIP DOCUMENT STUDIO (PREVIEW, PAGES, REFRESH, EDIT, PDF)  */}
      {/* ===================================================================== */}
      {studioDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={studioDoc.title}
        >
          <div className="w-full max-w-[1280px] max-h-[94vh] rounded-xl border border-white/15 bg-[#080808] flex flex-col overflow-hidden">
            {/* Top Studio Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/12 bg-[#0B0B0B]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.16em]">
                  <span className="text-[#FF1E1E] font-bold">
                    {studioDoc.scope === "release_specific"
                      ? "Release Press Kit"
                      : "Artist Identity"}
                  </span>
                  <span className="text-white/30">·</span>
                  <span className={studioDoc.freshness?.isStale ? "text-amber-400 font-bold" : "text-emerald-400"}>
                    {studioDoc.freshness?.isStale ? "Update Available" : "Synced"}
                  </span>
                  {studioDoc.revisionNumber && (
                    <>
                      <span className="text-white/30">·</span>
                      <span className="text-white/45 tabular-nums">
                        Rev {studioDoc.revisionNumber}
                      </span>
                    </>
                  )}
                </div>
                <h2
                  className="text-lg sm:text-2xl font-semibold text-[#F5F2EB] leading-tight truncate"
                >
                  {studioDoc.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {studioDoc.isSelfGenerated && (
                  <button
                    type="button"
                    onClick={() => setShowEditDrawer((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      showEditDrawer
                        ? "border-[#FF1E1E] text-[#F5F2EB] bg-[#FF1E1E]/15"
                        : "border-white/20 text-white/85 hover:bg-white/5"
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Edit Details</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadPdf(studioDoc)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-3 py-1.5 text-[11px] sm:text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handlePrint(studioDoc)}
                  aria-label="Print document"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs text-white/85 hover:bg-white/5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadHtml(studioDoc)}
                  aria-label="Export HTML"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs text-white/85 hover:bg-white/5 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySummary(studioDoc)}
                  aria-label="Copy summary"
                  title="Copy press summary"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs text-white/85 hover:bg-white/5 cursor-pointer"
                >
                  {copiedSummary ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShowcaseUrl()}
                  aria-label={publicShowcasePath ? "Copy showcase link" : "Enable public showcase"}
                  title={publicShowcasePath ? "Copy public artist showcase URL" : "Enable public showcase in Artist DNA"}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs text-white/85 hover:bg-white/5 cursor-pointer"
                >
                  {copiedShowcaseUrl ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">
                    {publicShowcasePath ? "Share Link" : "Showcase"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioDoc(null)}
                  aria-label="Close studio"
                  className="rounded-lg border border-white/20 p-1.5 text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Source-Change Refresh Bar */}
            {studioDoc.freshness?.isStale && (
              <div className="px-4 sm:px-6 py-2.5 bg-amber-500/12 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-amber-300 font-medium">
                  {studioDoc.freshness.reason ||
                    "Your Artist DNA or release details have changed since this document was last synced."}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isRefreshingDoc}
                    onClick={() => void handleRefreshStudioDoc("preserve_manual")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isRefreshingDoc ? "animate-spin" : ""}`} />
                    Refresh (Keep My Edits)
                  </button>
                  <button
                    type="button"
                    disabled={isRefreshingDoc}
                    onClick={() => void handleRefreshStudioDoc("overwrite_all")}
                    className="rounded-lg border border-amber-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/10 cursor-pointer"
                  >
                    Reset to Source
                  </button>
                </div>
              </div>
            )}

            {/* Page-by-Page Switcher for Multi-Page Publications */}
            {studioPagesList && (
              <div className="px-4 sm:px-6 py-2 border-b border-white/10 bg-[#0B0B0B] flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setStudioPage("all")}
                  className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase tracking-[0.14em] shrink-0 cursor-pointer ${
                    studioPage === "all"
                      ? "bg-[#FF1E1E] text-white font-bold"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  All Pages
                </button>
                {studioPagesList.map((p) => (
                  <button
                    key={p.page}
                    type="button"
                    onClick={() => setStudioPage(p.page)}
                    className={`px-2.5 py-1 rounded-md font-mono text-[10px] uppercase tracking-[0.12em] shrink-0 cursor-pointer ${
                      studioPage === p.page
                        ? "bg-white/15 text-[#F5F2EB] font-bold"
                        : "text-white/55 hover:text-white"
                    }`}
                  >
                    {p.short} {p.label}
                  </button>
                ))}
              </div>
            )}

            {/* Studio Canvas + Optional Focused Edit Drawer */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto grid ${
                showEditDrawer ? "lg:grid-cols-[1fr_360px]" : "grid-cols-1"
              }`}
            >
              <div className="p-4 sm:p-8 bg-[#050505] overflow-y-auto">
                <div ref={authorizedPrintRef}>
                  <DocumentRenderer
                    template={studioDoc.templateSnapshot}
                    values={showEditDrawer ? editDraft : studioDoc.resolvedValues}
                    identityContext={studioDoc.identitySnapshot}
                    designFamily={studioDoc.designFamily}
                    pageFormat={studioDoc.pageFormat}
                    watermarked={false}
                    documentId={studioDoc.id}
                    approvedAt={studioDoc.approvedAt}
                    updatedAt={studioDoc.refreshedAt || studioDoc.updatedAt}
                    activePage={studioPage}
                    onEditMissing={() => setShowEditDrawer(true)}
                  />
                </div>
              </div>

              {showEditDrawer && (
                <aside className="border-t lg:border-t-0 lg:border-l border-white/12 bg-[#0B0B0B] p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF1E1E] font-bold">
                        Focused Editing
                      </div>
                      <p className="text-[11px] text-white/55 mt-0.5 leading-relaxed">
                        Edited fields are protected when you refresh from Artist DNA or release data.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3.5 flex-1">
                    {(studioDoc.templateSnapshot?.fields || []).map((f) => {
                      const isManual = manualKeysSet.has(f.key);
                      return (
                        <div key={f.key} className="space-y-1">
                          <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#F5F2EB]">
                            <span>{f.label}</span>
                            {isManual && (
                              <span className="font-mono text-[9px] uppercase text-emerald-400">
                                Protected Edit
                              </span>
                            )}
                          </label>
                          {f.type === "textarea" ? (
                            <textarea
                              rows={3}
                              value={editDraft[f.key] || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  [f.key]: e.target.value,
                                }))
                              }
                              placeholder={f.placeholder}
                              className="w-full rounded-lg bg-[#080808] border border-white/15 px-3 py-2 text-xs text-[#F5F2EB] focus:border-[#FF1E1E] focus:outline-none"
                            />
                          ) : (
                            <input
                              type={f.type === "date" ? "date" : "text"}
                              value={editDraft[f.key] || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  [f.key]: e.target.value,
                                }))
                              }
                              placeholder={f.placeholder}
                              className="w-full rounded-lg bg-[#080808] border border-white/15 px-3 py-2 text-xs text-[#F5F2EB] focus:border-[#FF1E1E] focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <button
                      type="button"
                      disabled={isSavingDoc}
                      onClick={() => void handleSaveStudioEdits()}
                      className="w-full rounded-lg bg-[#FF1E1E] px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingDoc ? "Saving..." : "Save Edits"}
                    </button>
                    <button
                      type="button"
                      disabled={isRefreshingDoc}
                      onClick={() => void handleRefreshStudioDoc("preserve_manual")}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-4 py-2 text-[11px] font-semibold text-white/80 hover:bg-white/5 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Sync Source Data
                    </button>
                  </div>
                </aside>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: LEGAL CONTRACTS & SPLIT SHEETS (EXISTING APPROVAL WORKFLOW)    */}
      {/* ===================================================================== */}
      {inspectTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Prepare ${inspectTemplate.name}`}
        >
          <div className="w-full max-w-6xl max-h-[92vh] bento-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[var(--bento-border)]">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#FF1E1E]">
                  Verified Agreement · {inspectTemplate.pageFormat || "A4"}
                </div>
                <h2 className="text-lg font-bold text-[var(--bento-text)] truncate">
                  {inspectTemplate.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectTemplate(null)}
                aria-label="Close modal"
                className="p-2 rounded-lg border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid lg:grid-cols-[1.2fr_0.9fr] divide-y lg:divide-y-0 lg:divide-x divide-[var(--bento-border)]">
              <div className="p-5 sm:p-7 bg-[var(--bento-elevated)] overflow-y-auto space-y-4">
                <div className="flex items-center gap-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-card)] px-3.5 py-2.5 text-xs text-[var(--bento-muted)]">
                  <ShieldCheck className="w-4 h-4 text-[#FF1E1E] shrink-0" />
                  <span>
                    Legal contracts and split sheets are watermarked until confirmed and approved.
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
                onSubmit={handleSubmitLegalRequest}
                className="p-5 sm:p-6 space-y-4 overflow-y-auto text-xs"
              >
                {inspectTemplate.accessTier === "pro" &&
                  tier !== "pro" &&
                  tier !== "premier" && (
                    <div className="p-3.5 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-2">
                      <div className="font-bold text-amber-400 flex items-center gap-1.5">
                        <Lock className="w-4 h-4" /> Pro or Premier Membership Required
                      </div>
                      {onNavigateSection && (
                        <button
                          type="button"
                          onClick={() => {
                            setInspectTemplate(null);
                            onNavigateSection("membership");
                          }}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black cursor-pointer"
                        >
                          View Plans
                        </button>
                      )}
                    </div>
                  )}

                <div className="space-y-3">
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
                              {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--bento-muted)]">
                              {locked ? "Verified" : "Confirm"}
                            </span>
                          </label>
                          {field.type === "textarea" ? (
                            <textarea
                              disabled={locked}
                              rows={3}
                              value={fieldValues[field.key] || ""}
                              onChange={(e) =>
                                setFieldValues({ ...fieldValues, [field.key]: e.target.value })
                              }
                              placeholder={field.placeholder}
                              className="w-full rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                            />
                          ) : (
                            <input
                              disabled={locked}
                              type={field.type}
                              value={fieldValues[field.key] || ""}
                              onChange={(e) =>
                                setFieldValues({ ...fieldValues, [field.key]: e.target.value })
                              }
                              placeholder={field.placeholder}
                              className="w-full rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                            />
                          )}
                        </div>
                      );
                    };

                    return (
                      <>
                        {prefilledFields.length > 0 && (
                          <div className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-elevated)]/60 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[11px] text-[var(--bento-text)]">
                                Prefilled from Artist DNA ({prefilledFields.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowPrefilledFields((p) => !p)}
                                className="text-[11px] font-semibold text-[#FF1E1E] cursor-pointer"
                              >
                                {showPrefilledFields ? "Hide" : "Review / Edit"}
                              </button>
                            </div>
                            {showPrefilledFields && (
                              <div className="space-y-2.5 pt-1">
                                {prefilledFields.map(renderField)}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="space-y-2.5">
                          <div className="font-bold text-[var(--bento-text)]">
                            Document-Specific Details
                          </div>
                          {specificFields.map(renderField)}
                        </div>
                        <p className="text-[11px] text-[var(--bento-subtle)] leading-relaxed">
                          Artist DNA prefills general identity details only. Legal ownership, rights, publishing splits, terms and signatures are never invented or assumed — confirm them directly.
                        </p>
                      </>
                    );
                  })()}

                  <div className="space-y-1 pt-2 border-t border-[var(--bento-border)]">
                    <label className="block font-semibold text-[var(--bento-text)]">
                      Additional Context (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={requestDetails}
                      onChange={(e) => setRequestDetails(e.target.value)}
                      placeholder="Counterparty deadline or special notes..."
                      className="w-full rounded-lg bg-[var(--bento-elevated)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectTemplate(null)}
                    className="px-4 py-2 rounded-lg border border-[var(--bento-border)] font-semibold text-[var(--bento-muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSubmittingRequest ||
                      (inspectTemplate.accessTier === "pro" &&
                        tier !== "pro" &&
                        tier !== "premier")
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF1E1E] px-5 py-2 font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    {isSubmittingRequest ? "Submitting..." : "Submit for Approval"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DocumentsHub;
