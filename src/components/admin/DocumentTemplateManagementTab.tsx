import React, { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Check,
  Clock,
  Copy,
  Eye,
  FileText,
  History,
  Layers,
  LayoutGrid,
  MessageSquareWarning,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { SystemAdminRole } from "../../types";
import {
  BusinessDocumentField,
  BusinessDocumentTemplate,
  BusinessDocumentType,
  DOCUMENT_DESIGN_FAMILIES,
  DocumentAudience,
  DocumentDesignFamily,
  DocumentLifecycle,
  DocumentPageFormat,
  businessDocumentCategoryLabels,
  businessDocumentTypeLabels,
  businessDocumentTypeOrder,
  defaultBusinessDocumentTemplates,
} from "../../data/businessDocuments";
import {
  DocumentIdentityContextDto,
  DocumentRequestDto,
  DocumentTemplateVersionDto,
  GeneratedDocumentDto,
  api,
} from "../../services/api";
import { DocumentRenderer } from "../documents/DocumentRenderer";

interface DocumentTemplateManagementTabProps {
  currentUserRole: SystemAdminRole;
}

type StudioTab = "overview" | "library" | "design-system" | "requests" | "issued" | "history";

const SAMPLE_BRAND_IDENTITY: Partial<DocumentIdentityContextDto> = {
  identityType: "brand",
  displayName: "Northstar Advisory",
  ownerName: "Chidi Okafor",
  tagline: "Strategic Brand & Product Architecture",
  sector: "B2B Advisory",
  email: "partners@northstar.example",
  website: "northstar.example",
  phone: "+1 (212) 555-0194",
  address: "180 Mercer Street, New York",
  primaryColor: "#9B1B1B",
  secondaryColor: "#18181B",
  currency: "USD",
  bio: "Northstar partners with emerging venture leaders and cultural brands to build cohesive commercial narratives, executive systems, and institutional design languages.",
  valueProposition: "Authoritative positioning, bespoke creative infrastructure, and rapid market execution.",
  services: "Brand Architecture\nExecutive Documentation\nProduct Launch Strategy",
  paletteSummary: "Crimson: #9B1B1B · Obsidian: #18181B · Ivory: #FAF8F4",
};

const SAMPLE_ARTIST_IDENTITY: Partial<DocumentIdentityContextDto> = {
  identityType: "artist",
  displayName: "Kofi Mensah",
  ownerName: "Amina Mensah (Management)",
  tagline: "Alt-Soul & Progressive Afro-Fusion",
  sector: "Alt-Soul / Neo-R&B",
  email: "bookings@kofimensah.example",
  website: "kofimensah.example",
  phone: "+44 20 7946 0812",
  address: "Accra · London",
  primaryColor: "#B91C1C",
  secondaryColor: "#141418",
  currency: "USD",
  bio: "Accra-born vocalist and multi-instrumentalist blending analog percussion with brass arrangements and intimate late-night storytelling.",
  highlights: "• BBC 1Xtra Featured Artist\n• 14M+ Global Catalogue Streams\n• Sold-Out London Jazz Café Headline",
  releaseTitle: "Midnight Signals",
  releaseDate: "2026-09-18",
  releaseNarrative: "Eight-track visual EP recorded between Accra and South London.",
};

const AVAILABLE_BINDINGS = [
  { value: "", label: "Manual / Custom Entry" },
  { value: "identity.displayName", label: "Artist / Workspace Display Name" },
  { value: "identity.tagline", label: "Tagline / Positioning" },
  { value: "identity.sector", label: "Genre / Creative Field" },
  { value: "identity.ownerName", label: "Account Holder / Signatory" },
  { value: "identity.email", label: "Verified Account Email" },
  { value: "identity.website", label: "Workspace Website" },
  { value: "identity.phone", label: "Workspace Phone" },
  { value: "identity.address", label: "Registered Location / Address" },
  { value: "identity.bio", label: "Overview / Artist Bio" },
  { value: "brandCore.valueProposition", label: "Workspace Positioning Summary" },
  { value: "brandCore.services", label: "Featured Offerings / Services" },
  { value: "identity.paletteSummary", label: "Workspace Palette Tokens" },
  { value: "artistDna.highlights", label: "Artist DNA Highlights" },
  { value: "release.title", label: "Active Release Title" },
  { value: "release.releaseDate", label: "Active Release Date" },
  { value: "system.today", label: "Current Date" },
];

export const DocumentTemplateManagementTab: React.FC<DocumentTemplateManagementTabProps> = ({
  currentUserRole,
}) => {
  const canManage = currentUserRole === "super_admin" || currentUserRole === "admin";

  const [activeTab, setActiveTab] = useState<StudioTab>("overview");
  const [templates, setTemplates] = useState<BusinessDocumentTemplate[]>(
    defaultBusinessDocumentTemplates
  );
  const [requests, setRequests] = useState<DocumentRequestDto[]>([]);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocumentDto[]>([]);
  const [versions, setVersions] = useState<DocumentTemplateVersionDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [audienceFilter, setAudienceFilter] = useState<"all" | DocumentAudience>("all");
  const [lifecycleFilter, setLifecycleFilter] = useState<"all" | DocumentLifecycle>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>("all");

  // Studio Template Editor / Create Modals
  const [editingTemplate, setEditingTemplate] = useState<BusinessDocumentTemplate | null>(null);
  const [editorVersionNote, setEditorVersionNote] = useState("Refined layout and schema bindings");
  const [editorPersona, setEditorPersona] = useState<"brand" | "artist">("artist");
  const [editorPreviewWatermark, setEditorPreviewWatermark] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    description: "",
    category: "communication" as BusinessDocumentTemplate["category"],
    documentType: "proposal" as BusinessDocumentType,
    audience: "artist" as DocumentAudience,
    designFamily: "editorial" as DocumentDesignFamily,
    pageFormat: "A4" as DocumentPageFormat,
    accessTier: "all" as "all" | "pro",
    lifecycle: "published" as DocumentLifecycle,
  });

  // Design System explorer state
  const [specimenFamily, setSpecimenFamily] = useState<DocumentDesignFamily>("editorial");
  const [specimenTemplateId, setSpecimenTemplateId] = useState<string>("company-profile-editorial");
  const [specimenPersona, setSpecimenPersona] = useState<"brand" | "artist">("artist");

  // Request inspection & approval drawer
  const [activeRequest, setActiveRequest] = useState<DocumentRequestDto | null>(null);
  const [adminNotesInput, setAdminNotesInput] = useState("");
  const [infoPromptInput, setInfoPromptInput] = useState("");
  const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);

  // Issued document modal
  const [inspectGeneratedDoc, setInspectGeneratedDoc] = useState<GeneratedDocumentDto | null>(null);

  const loadStudio = async () => {
    setLoading(true);
    try {
      const overview = await api.documentStudio.adminOverview();
      if (overview.templates) setTemplates(overview.templates);
      if (overview.requests) setRequests(overview.requests);
      if (overview.generatedDocuments) setGeneratedDocs(overview.generatedDocuments);
      if (overview.versions) setVersions(overview.versions);
      if (overview.auditLogs) setAuditLogs(overview.auditLogs);
    } catch (err: any) {
      setNotice({
        type: "error",
        text: err?.message || "Could not load Document Studio overview.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudio();
  }, []);

  const stats = useMemo(() => {
    const published = templates.filter((t) => (t.lifecycle || "published") === "published").length;
    const draftsOrUnpub = templates.filter((t) => t.lifecycle !== "published").length;
    const pendingReqs = requests.filter((r) =>
      ["requested", "under_review", "needs_information", "in_production"].includes(r.status)
    ).length;
    return {
      total: templates.length,
      published,
      draftsOrUnpub,
      pendingReqs,
      issued: generatedDocs.length,
      artistCount: templates.filter((t) => t.audience === "artist").length,
      brandCount: templates.filter((t) => t.audience === "brand").length,
      sharedCount: templates.filter((t) => (t.audience || "shared") === "shared").length,
    };
  }, [templates, requests, generatedDocs]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (audienceFilter !== "all" && (t.audience || "shared") !== audienceFilter) return false;
      if (lifecycleFilter !== "all" && (t.lifecycle || "published") !== lifecycleFilter) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !String(t.documentType || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [templates, audienceFilter, lifecycleFilter, categoryFilter, searchQuery]);

  const filteredRequests = useMemo(() => {
    if (requestStatusFilter === "all") return requests;
    if (requestStatusFilter === "open") {
      return requests.filter((r) =>
        ["requested", "under_review", "needs_information", "in_production"].includes(r.status)
      );
    }
    return requests.filter((r) => r.status === requestStatusFilter);
  }, [requests, requestStatusFilter]);

  const handleLifecycleChange = async (tpl: BusinessDocumentTemplate, next: DocumentLifecycle) => {
    if (!canManage) return;
    try {
      const res = await api.documentStudio.adminSetTemplateLifecycle(tpl.id, next);
      if (res.templates) setTemplates(res.templates);
      setNotice({ type: "success", text: `${tpl.name} moved to ${next}.` });
      loadStudio();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update lifecycle status." });
    }
  };

  const handleDuplicate = async (tpl: BusinessDocumentTemplate) => {
    if (!canManage) return;
    try {
      const res = await api.documentStudio.adminDuplicateTemplate(tpl.id);
      if (res.templates) setTemplates(res.templates);
      setNotice({ type: "success", text: `Duplicated "${tpl.name}" as draft.` });
      if (res.template) openTemplateEditor(res.template);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to duplicate template." });
    }
  };

  const openTemplateEditor = (tpl: BusinessDocumentTemplate) => {
    setEditingTemplate(JSON.parse(JSON.stringify(tpl)));
    setEditorPersona(tpl.audience === "brand" ? "brand" : "artist");
    setEditorVersionNote("Updated master template layout and fields");
    setEditorPreviewWatermark(false);
  };

  const handleSaveTemplateEdit = async () => {
    if (!canManage || !editingTemplate) return;
    setIsSavingTemplate(true);
    try {
      const res = await api.documentStudio.adminUpdateTemplate(editingTemplate.id, {
        ...editingTemplate,
        versionNote: editorVersionNote.trim() || "Updated master template",
        bumpVersion: true,
      });
      if (res.templates) setTemplates(res.templates);
      setNotice({
        type: "success",
        text: `Saved ${res.template.name} as v${res.template.version}. Existing approved documents remain pinned to their issued versions.`,
      });
      setEditingTemplate(null);
      loadStudio();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to save template changes." });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !createForm.name.trim()) return;
    try {
      const sourceTemplate =
        templates.find((t) => t.documentType === createForm.documentType) || templates[0];
      const res = await api.documentStudio.adminCreateTemplate({
        name: createForm.name.trim(),
        description:
          createForm.description.trim() ||
          `Central master template for ${businessDocumentTypeLabels[createForm.documentType] || createForm.documentType}.`,
        category: createForm.category,
        documentType: createForm.documentType,
        audience: createForm.audience,
        designFamily: createForm.designFamily,
        pageFormat: createForm.pageFormat,
        accessTier: createForm.accessTier,
        lifecycle: createForm.lifecycle,
        fields: sourceTemplate?.fields || [],
      });
      if (res.templates) setTemplates(res.templates);
      setNotice({ type: "success", text: `Created master template "${res.template.name}".` });
      setIsCreating(false);
      setCreateForm({ ...createForm, name: "", description: "" });
      loadStudio();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to create template." });
    }
  };

  const handleRequestDecision = async (
    request: DocumentRequestDto,
    status: DocumentRequestDto["status"]
  ) => {
    if (!canManage) return;
    if (status === "needs_information" && !infoPromptInput.trim() && !adminNotesInput.trim()) {
      setNotice({
        type: "error",
        text: "Specify what information the workspace needs to provide before requesting clarification.",
      });
      return;
    }
    setUpdatingRequestId(request.id);
    try {
      const res = await api.documentStudio.adminUpdateRequest(request.id, {
        status,
        adminNotes: adminNotesInput.trim() || undefined,
        infoPrompt: status === "needs_information" ? infoPromptInput.trim() || adminNotesInput.trim() : undefined,
      });
      setNotice({
        type: "success",
        text:
          status === "approved" || status === "ready"
            ? `Approved and generated personalized document (${res.generatedDocument?.id || "ready"}).`
            : `Request status updated to ${status.replace(/_/g, " ")}.`,
      });
      setActiveRequest(res.request);
      loadStudio();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to update request status." });
    } finally {
      setUpdatingRequestId(null);
    }
  };

  const specimenTemplate = useMemo(
    () => templates.find((t) => t.id === specimenTemplateId) || templates[0],
    [templates, specimenTemplateId]
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Studio Masthead */}
      <header className="bento-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-red-600 dark:text-red-400 font-semibold">
            Central Document Governance
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-1">
            KeedoHub Document Studio
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Authoritative master templates, design system control, audience assignment, version locking, and workspace request approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadStudio}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> New Master Template
            </button>
          ) : (
            <span className="text-xs font-mono text-amber-500">Read-Only Support Mode</span>
          )}
        </div>
      </header>

      {notice && (
        <div
          role="alert"
          className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
            notice.type === "success"
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
              : "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice" className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Studio Navigation */}
      <nav aria-label="Document Studio navigation" className="flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-3">
        {[
          { id: "overview", label: "Overview", icon: LayoutGrid },
          { id: "library", label: `Template Library (${templates.length})`, icon: Layers },
          { id: "design-system", label: "Design System", icon: Sparkles },
          { id: "requests", label: `Requests & Approvals (${stats.pendingReqs} open)`, icon: Clock },
          { id: "issued", label: `Published Docs (${generatedDocs.length})`, icon: FileText },
          { id: "history", label: "Version History", icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as StudioTab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? "bg-theme-accent text-white shadow-sm"
                  : "bg-card border border-border/70 text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW                                                       */}
      {/* ===================================================================== */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: "Total Masters", val: stats.total, sub: `${stats.artistCount} Artist · ${stats.sharedCount} Shared${stats.brandCount > 0 ? ` · ${stats.brandCount} Legacy` : ""}` },
              { label: "Published", val: stats.published, sub: "Available in workspaces" },
              { label: "Pending Review", val: stats.pendingReqs, sub: "Active approval queue" },
              { label: "Issued Personalized", val: stats.issued, sub: "Authorized deliverables" },
              { label: "Draft / Unpublished", val: stats.draftsOrUnpub, sub: "Hidden from workspaces" },
            ].map((kpi) => (
              <div key={kpi.label} className="bento-card p-4 space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground">{kpi.label}</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-foreground">{kpi.val}</div>
                <div className="text-[11px] text-muted-foreground truncate">{kpi.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Priority Request Queue */}
            <section className="bento-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">Incoming Request Queue</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("requests")}
                  className="text-xs font-semibold text-theme-accent hover:underline cursor-pointer"
                >
                  Open full queue
                </button>
              </div>
              <div className="divide-y divide-border/60">
                {requests.slice(0, 5).map((req) => (
                  <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{req.templateName}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {req.workspaceName} ({req.workspaceIdentityType}) · {req.status.replace(/_/g, " ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRequest(req);
                        setAdminNotesInput(req.adminNotes || "");
                        setInfoPromptInput(req.infoPrompt || "");
                        setActiveTab("requests");
                      }}
                      className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer whitespace-nowrap"
                    >
                      Inspect
                    </button>
                  </div>
                ))}
                {requests.length === 0 && (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No workspace document requests submitted yet.
                  </p>
                )}
              </div>
            </section>

            {/* Quick Catalog Visual Preview */}
            <section className="bento-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">Featured Master Designs</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("library")}
                  className="text-xs font-semibold text-theme-accent hover:underline cursor-pointer"
                >
                  Browse all {templates.length}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {templates.slice(0, 3).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => openTemplateEditor(tpl)}
                    className="text-left group space-y-1.5 cursor-pointer"
                  >
                    <DocumentRenderer
                      template={tpl}
                      mode="thumbnail"
                      identityContext={tpl.audience === "artist" ? SAMPLE_ARTIST_IDENTITY : SAMPLE_BRAND_IDENTITY}
                    />
                    <div className="text-[11px] font-semibold text-foreground truncate group-hover:text-theme-accent">
                      {tpl.name}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MASTER TEMPLATE LIBRARY (WITH LIVE RENDERED PREVIEW THUMBNAILS)*/}
      {/* ===================================================================== */}
      {activeTab === "library" && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bento-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates or document types..."
                className="w-60 rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
              />
              <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/60">
                {(["all", "artist", "shared", "brand"] as const).map((aud) => (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => setAudienceFilter(aud)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer capitalize whitespace-nowrap ${
                      audienceFilter === aud ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {aud === "all" ? "All Tracks" : aud === "brand" ? "Legacy Brand" : aud}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={lifecycleFilter}
                onChange={(e) => setLifecycleFilter(e.target.value as any)}
                aria-label="Filter by lifecycle"
                className="rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Lifecycles</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="review">In Review</option>
                <option value="unpublished">Unpublished</option>
                <option value="archived">Archived</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Categories</option>
                {Object.entries(businessDocumentCategoryLabels).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Template Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredTemplates.map((tpl) => {
              const lifecycle = tpl.lifecycle || "published";
              const isPublished = lifecycle === "published";
              const personaCtx = tpl.audience === "artist" ? SAMPLE_ARTIST_IDENTITY : SAMPLE_BRAND_IDENTITY;

              return (
                <article
                  key={tpl.id}
                  className="bento-card overflow-hidden flex flex-col justify-between transition-colors hover:border-border h-full"
                >
                  {/* Visual Sheet Thumbnail */}
                  <div className="p-3.5 bg-muted/40 border-b border-border/60">
                    <button
                      type="button"
                      onClick={() => openTemplateEditor(tpl)}
                      className="block w-full text-left cursor-pointer group"
                      title={`Inspect & edit ${tpl.name}`}
                    >
                      <DocumentRenderer
                        template={tpl}
                        mode="thumbnail"
                        identityContext={personaCtx}
                      />
                    </button>
                  </div>

                  {/* Metadata & Actions (Normalized Card Height) */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
                        <span className="truncate">
                          {(tpl.audience || "shared").toUpperCase()} · v{tpl.version || 1} · {tpl.pageFormat || "A4"}
                        </span>
                        <span
                          className={`font-semibold capitalize shrink-0 ${
                            isPublished
                              ? "text-emerald-600 dark:text-emerald-400"
                              : lifecycle === "archived"
                              ? "text-zinc-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {lifecycle}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-foreground leading-snug line-clamp-1">{tpl.name}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2.25rem] leading-relaxed">{tpl.description}</p>
                      <div className="text-[11px] text-muted-foreground font-mono truncate">
                        {businessDocumentCategoryLabels[tpl.category] || tpl.category} · {tpl.designFamily || "editorial"}
                        {tpl.accessTier === "pro" ? " · Pro" : ""}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border/60 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openTemplateEditor(tpl)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3 h-3" /> {canManage ? "Edit & Preview" : "Preview"}
                      </button>

                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleLifecycleChange(tpl, isPublished ? "unpublished" : "published")
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                              isPublished
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25"
                                : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25"
                            }`}
                          >
                            {isPublished ? "Unpublish" : "Publish"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicate(tpl)}
                            title="Duplicate template"
                            aria-label={`Duplicate ${tpl.name}`}
                            className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleLifecycleChange(
                                tpl,
                                lifecycle === "archived" ? "draft" : "archived"
                              )
                            }
                            title={lifecycle === "archived" ? "Restore to draft" : "Archive template"}
                            aria-label={lifecycle === "archived" ? `Restore ${tpl.name}` : `Archive ${tpl.name}`}
                            className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredTemplates.length === 0 && (
            <div className="bento-card p-10 text-center text-xs text-muted-foreground">
              No master templates match your active filters.
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: LIVE DESIGN SYSTEM MATRIX                                      */}
      {/* ===================================================================== */}
      {activeTab === "design-system" && specimenTemplate && (
        <div className="grid lg:grid-cols-[360px_1fr] gap-6 items-start">
          <div className="space-y-4">
            <div className="bento-card p-5 space-y-4">
              <h3 className="text-sm font-bold text-foreground">Design Families</h3>
              <div className="space-y-2">
                {DOCUMENT_DESIGN_FAMILIES.map((fam) => {
                  const active = fam.id === specimenFamily;
                  return (
                    <button
                      key={fam.id}
                      type="button"
                      onClick={() => setSpecimenFamily(fam.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? "border-theme-accent bg-theme-accent/10"
                          : "border-border/70 bg-card hover:border-border"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">{fam.name}</span>
                        <span
                          className="h-3 w-3 rounded-sm border border-black/20"
                          style={{ backgroundColor: fam.defaultAccent }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">{fam.tagline}</p>
                      <div className="font-mono text-[10px] text-muted-foreground mt-1">
                        {fam.headingFont} / {fam.bodyFont}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-border/60 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">
                    Specimen Document Type
                  </label>
                  <select
                    value={specimenTemplate.id}
                    onChange={(e) => setSpecimenTemplateId(e.target.value)}
                    className="w-full rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.documentType})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/60">
                  {(["artist", "brand"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setSpecimenPersona(p)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer capitalize ${
                        specimenPersona === p ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                      }`}
                    >
                      {p === "brand" ? "Legacy Brand" : "Artist"} Sample
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bento-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-theme-accent">
                  Live Design System Proof
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  {DOCUMENT_DESIGN_FAMILIES.find((f) => f.id === specimenFamily)?.name} × {specimenTemplate.name}
                </h3>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {specimenTemplate.pageFormat || "A4"}
              </span>
            </div>

            <DocumentRenderer
              template={specimenTemplate}
              designFamily={specimenFamily}
              identityContext={specimenPersona === "artist" ? SAMPLE_ARTIST_IDENTITY : SAMPLE_BRAND_IDENTITY}
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: REQUESTS & APPROVALS WORKSTATION                               */}
      {/* ===================================================================== */}
      {activeTab === "requests" && (
        <div className="grid lg:grid-cols-[380px_1fr] gap-6 items-start">
          {/* Request Queue Sidebar */}
          <div className="bento-card p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">Request Queue</h3>
              <select
                value={requestStatusFilter}
                onChange={(e) => setRequestStatusFilter(e.target.value)}
                aria-label="Filter request status"
                className="rounded-lg bg-background border border-border px-2.5 py-1 text-xs text-foreground"
              >
                <option value="all">All ({requests.length})</option>
                <option value="open">Open Queue ({stats.pendingReqs})</option>
                <option value="requested">Requested</option>
                <option value="under_review">Under Review</option>
                <option value="needs_information">Needs Info</option>
                <option value="approved">Approved</option>
                <option value="ready">Ready</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
              {filteredRequests.map((req) => {
                const selected = activeRequest?.id === req.id;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      setActiveRequest(req);
                      setAdminNotesInput(req.adminNotes || "");
                      setInfoPromptInput(req.infoPrompt || "");
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? "border-theme-accent bg-theme-accent/10"
                        : "border-border/70 bg-card hover:border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="uppercase text-muted-foreground">
                        {req.workspaceIdentityType} · v{req.templateVersion || 1}
                      </span>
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
                    <div className="text-xs font-bold text-foreground truncate">{req.templateName}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {req.workspaceName} · {req.requesterEmail || req.requesterName}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      {new Date(req.createdAt).toLocaleString()}
                    </div>
                  </button>
                );
              })}

              {filteredRequests.length === 0 && (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  No document requests in this filter.
                </div>
              )}
            </div>
          </div>

          {/* Request Inspection & Personalized Document Preview */}
          <div className="bento-card p-6 space-y-6">
            {activeRequest ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 pb-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-theme-accent">
                      Request {activeRequest.id} · {activeRequest.workspaceIdentityType} Workspace
                    </div>
                    <h3 className="text-lg font-bold text-foreground mt-1">
                      {activeRequest.templateName}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {activeRequest.workspaceName} ({activeRequest.requesterName} · {activeRequest.requesterEmail})
                    </p>
                  </div>
                  <span className="font-mono text-xs uppercase font-bold text-foreground">
                    Status: {activeRequest.status.replace(/_/g, " ")}
                  </span>
                </div>

                {/* Submitted Details & Identity Audit */}
                <div className="grid md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl border border-border/70 bg-muted/30 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Requester Brief &amp; User Response
                    </div>
                    <p className="text-foreground leading-relaxed">
                      {activeRequest.requestDetails || "No custom notes provided."}
                    </p>
                    {activeRequest.infoResponse && (
                      <div className="pt-2 border-t border-border/60">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          Workspace Clarification Reply:
                        </span>{" "}
                        {activeRequest.infoResponse}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl border border-border/70 bg-muted/30 space-y-2">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Identity Verification Snapshot
                    </div>
                    <div className="text-foreground">
                      Verified Bindings:{" "}
                      <span className="font-mono font-bold">
                        {activeRequest.verifiedFields?.length || activeRequest.identitySnapshot?.verifiedFields?.length || 0}
                      </span>
                    </div>
                    {(activeRequest.missingIdentityFields?.length || 0) > 0 && (
                      <div className="text-amber-600 dark:text-amber-400">
                        Missing Profile Info: {activeRequest.missingIdentityFields?.join(", ")}
                      </div>
                    )}
                    {activeRequest.generatedDocumentId && (
                      <div className="font-mono text-emerald-600 dark:text-emerald-400">
                        Generated Doc: {activeRequest.generatedDocumentId}
                      </div>
                    )}
                  </div>
                </div>

                {/* Admin Decision Controls */}
                {canManage && (
                  <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                    <div className="grid md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-foreground mb-1">
                          Internal / Approval Note
                        </label>
                        <input
                          type="text"
                          value={adminNotesInput}
                          onChange={(e) => setAdminNotesInput(e.target.value)}
                          placeholder="Verified identity and approved final dossier..."
                          className="w-full rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-foreground mb-1">
                          Additional Info Prompt (if requesting clarification)
                        </label>
                        <input
                          type="text"
                          value={infoPromptInput}
                          onChange={(e) => setInfoPromptInput(e.target.value)}
                          placeholder="Please confirm billing entity address or release ISRC..."
                          className="w-full rounded-xl bg-background border border-border px-3 py-2 text-xs text-foreground"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={updatingRequestId === activeRequest.id}
                        onClick={() => handleRequestDecision(activeRequest, "under_review")}
                        className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
                      >
                        Mark Under Review
                      </button>
                      <button
                        type="button"
                        disabled={updatingRequestId === activeRequest.id}
                        onClick={() => handleRequestDecision(activeRequest, "needs_information")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
                      >
                        <MessageSquareWarning className="w-3.5 h-3.5" /> Request Info
                      </button>
                      <button
                        type="button"
                        disabled={updatingRequestId === activeRequest.id}
                        onClick={() => handleRequestDecision(activeRequest, "in_production")}
                        className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold hover:bg-muted cursor-pointer"
                      >
                        In Production
                      </button>
                      <button
                        type="button"
                        disabled={updatingRequestId === activeRequest.id}
                        onClick={() => handleRequestDecision(activeRequest, "approved")}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve &amp; Generate
                      </button>
                      <button
                        type="button"
                        disabled={updatingRequestId === activeRequest.id}
                        onClick={() => handleRequestDecision(activeRequest, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Exact Personalized Document Render Preview */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Exact Personalized Render Preview ({activeRequest.designFamily || "editorial"})
                  </div>
                  <DocumentRenderer
                    template={
                      activeRequest.templateSnapshot ||
                      templates.find((t) => t.id === activeRequest.templateId) ||
                      templates[0]
                    }
                    values={activeRequest.requestedFields || {}}
                    identityContext={activeRequest.identitySnapshot}
                    designFamily={activeRequest.designFamily}
                    pageFormat={activeRequest.pageFormat}
                  />
                </div>
              </>
            ) : (
              <div className="py-20 text-center space-y-2">
                <Clock className="mx-auto w-8 h-8 text-muted-foreground" />
                <h4 className="text-sm font-bold text-foreground">Select a request to inspect</h4>
                <p className="text-xs text-muted-foreground">
                  Review submitted details, inspect the personalized document render, and issue approvals or clarification prompts.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: PUBLISHED / GENERATED DOCUMENTS                                */}
      {/* ===================================================================== */}
      {activeTab === "issued" && (
        <div className="bento-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">Authorized Issued Workspace Documents</h3>
              <p className="text-xs text-muted-foreground">
                Version-pinned personalized deliverables unlocked for workspace printing and export.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-[10px] font-mono uppercase text-muted-foreground">
                  <th className="py-2.5 pr-4">Document Title</th>
                  <th className="py-2.5 pr-4">Workspace</th>
                  <th className="py-2.5 pr-4">Master Template</th>
                  <th className="py-2.5 pr-4">Approved By</th>
                  <th className="py-2.5 pr-4 text-right tabular-nums">Downloads</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {generatedDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-muted/30">
                    <td className="py-3 pr-4 font-semibold text-foreground">{doc.title}</td>
                    <td className="py-3 pr-4 text-muted-foreground">
                      {doc.workspaceName} ({doc.workspaceIdentityType})
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-muted-foreground">
                      {doc.templateName} · v{doc.templateVersion}
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">
                      {doc.approvedByName} · {doc.approvedAt?.slice(0, 10)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{doc.downloadCount}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectGeneratedDoc(doc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {generatedDocs.length === 0 && (
              <p className="py-12 text-center text-xs text-muted-foreground">
                No personalized documents have been issued yet. Approve a request to generate one.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: VERSION & AUDIT HISTORY                                        */}
      {/* ===================================================================== */}
      {activeTab === "history" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bento-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-foreground">Master Template Revisions</h3>
            <div className="divide-y divide-border/60 max-h-[500px] overflow-y-auto">
              {versions.map((ver) => (
                <div key={ver.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-theme-accent">
                      {ver.snapshot?.name || ver.templateId} · v{ver.version}
                    </span>
                    <span className="text-muted-foreground">{new Date(ver.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-foreground">{ver.note}</p>
                  <div className="text-[11px] text-muted-foreground font-mono">Updated by {ver.updatedBy}</div>
                </div>
              ))}
              {versions.length === 0 && (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  Revisions appear automatically whenever a master template is created or updated.
                </p>
              )}
            </div>
          </div>

          <div className="bento-card p-5 space-y-4">
            <h3 className="text-sm font-bold text-foreground">Governance Audit Log</h3>
            <div className="divide-y divide-border/60 max-h-[500px] overflow-y-auto">
              {auditLogs.map((log, i) => (
                <div key={log.id || i} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-foreground">{log.action}</span>
                    <span className="text-muted-foreground">
                      {log.timestamp ? new Date(log.timestamp).toLocaleString() : ""}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    {log.targetName} · Actor: {log.adminEmail} ({log.adminRole})
                  </div>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  No document governance audit events recorded yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREATE NEW MASTER TEMPLATE                                     */}
      {/* ===================================================================== */}
      {isCreating && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="Create master template">
          <form
            onSubmit={handleCreateTemplate}
            className="w-full max-w-xl bento-card p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="text-base font-bold text-foreground">Create Master Document Template</h3>
              <button type="button" onClick={() => setIsCreating(false)} aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-foreground mb-1">Template Name</label>
                <input
                  required
                  type="text"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g. Touring Production Rider"
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                />
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Document Type</label>
                <select
                  value={createForm.documentType}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, documentType: e.target.value as BusinessDocumentType })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  {businessDocumentTypeOrder.map((t) => (
                    <option key={t} value={t}>
                      {businessDocumentTypeLabels[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Category</label>
                <select
                  value={createForm.category}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      category: e.target.value as BusinessDocumentTemplate["category"],
                    })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  {Object.entries(businessDocumentCategoryLabels).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Workspace Audience</label>
                <select
                  value={createForm.audience}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, audience: e.target.value as DocumentAudience })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  <option value="shared">Shared (Artist &amp; Brand)</option>
                  <option value="brand">Brand Only</option>
                  <option value="artist">Artist Only</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Design Family</label>
                <select
                  value={createForm.designFamily}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, designFamily: e.target.value as DocumentDesignFamily })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  {DOCUMENT_DESIGN_FAMILIES.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Initial Lifecycle</label>
                <select
                  value={createForm.lifecycle}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, lifecycle: e.target.value as DocumentLifecycle })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  <option value="published">Published (Immediate)</option>
                  <option value="draft">Draft (Hidden)</option>
                  <option value="review">In Review (Hidden)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Access Plan Tier</label>
                <select
                  value={createForm.accessTier}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, accessTier: e.target.value as "all" | "pro" })
                  }
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                >
                  <option value="all">All Workspaces (Free &amp; Pro)</option>
                  <option value="pro">Pro Membership Only</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-foreground mb-1">Description</label>
                <textarea
                  rows={2}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  placeholder="Describe purpose, layout, and ideal use cases..."
                  className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border/60">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-muted-foreground"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-theme-accent text-white text-xs font-bold hover:brightness-110 cursor-pointer"
              >
                Create Master Template
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: MASTER TEMPLATE EDITOR & LIVE RENDER STUDIO                    */}
      {/* ===================================================================== */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label={`Edit ${editingTemplate.name}`}>
          <div className="w-full max-w-6xl max-h-[92vh] bento-card flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-border/60">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-theme-accent">
                  Master Studio · {editingTemplate.id} · Current v{editingTemplate.version || 1}
                </div>
                <h3 className="text-base font-bold text-foreground">{editingTemplate.name}</h3>
              </div>

              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    disabled={isSavingTemplate}
                    onClick={handleSaveTemplateEdit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSavingTemplate ? "Saving..." : `Save as v${(editingTemplate.version || 1) + 1}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingTemplate(null)}
                  aria-label="Close editor"
                  className="p-2 rounded-xl border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Split Editor + Live Preview */}
            <div className="flex-1 overflow-y-auto grid lg:grid-cols-[440px_1fr] divide-y lg:divide-y-0 lg:divide-x divide-border/60">
              {/* Left Schema & Governance Form */}
              <div className="p-5 space-y-4 overflow-y-auto text-xs">
                <div>
                  <label className="block font-semibold text-foreground mb-1">Template Name</label>
                  <input
                    disabled={!canManage}
                    type="text"
                    value={editingTemplate.name}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                    className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-foreground mb-1">Description</label>
                  <textarea
                    disabled={!canManage}
                    rows={2}
                    value={editingTemplate.description}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, description: e.target.value })}
                    className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-foreground mb-1">Audience Track</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.audience || "shared"}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          audience: e.target.value as DocumentAudience,
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      <option value="shared">Shared (Both)</option>
                      <option value="brand">Brand Only</option>
                      <option value="artist">Artist Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground mb-1">Design Family</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.designFamily || "editorial"}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          designFamily: e.target.value as DocumentDesignFamily,
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      {DOCUMENT_DESIGN_FAMILIES.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground mb-1">Lifecycle</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.lifecycle || "published"}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          lifecycle: e.target.value as DocumentLifecycle,
                          enabled: e.target.value === "published",
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="review">In Review</option>
                      <option value="unpublished">Unpublished</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground mb-1">Page Format</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.pageFormat || "A4"}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          pageFormat: e.target.value as DocumentPageFormat,
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      <option value="A4">A4 Portrait</option>
                      <option value="Letter">US Letter</option>
                      <option value="Deck">Widescreen Deck</option>
                      <option value="Card">Business Card (3.5×2)</option>
                      <option value="Signature">Email Signature</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground mb-1">Access Plan</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.accessTier || "all"}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          accessTier: e.target.value as "all" | "pro",
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      <option value="all">All Workspaces</option>
                      <option value="pro">Pro Plan Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-foreground mb-1">Category</label>
                    <select
                      disabled={!canManage}
                      value={editingTemplate.category}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          category: e.target.value as BusinessDocumentTemplate["category"],
                        })
                      }
                      className="w-full rounded-xl bg-background border border-border px-2.5 py-2 text-foreground"
                    >
                      {Object.entries(businessDocumentCategoryLabels).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Governance Toggles */}
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      disabled={!canManage}
                      type="checkbox"
                      checked={editingTemplate.watermarkEnabled !== false}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          watermarkEnabled: e.target.checked,
                        })
                      }
                    />
                    <span>Watermark Preview Prior to Approval</span>
                  </label>
                </div>

                {/* Field Schema & Identity Bindings Editor */}
                <div className="pt-3 border-t border-border/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">
                      Schema Fields &amp; Identity Bindings ({editingTemplate.fields.length})
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          const newKey = `customField_${editingTemplate.fields.length + 1}`;
                          setEditingTemplate({
                            ...editingTemplate,
                            fields: [
                              ...editingTemplate.fields,
                              {
                                key: newKey,
                                label: "Additional Section",
                                type: "textarea",
                                editableByUser: true,
                              },
                            ],
                          });
                        }}
                        className="text-theme-accent font-semibold hover:underline cursor-pointer"
                      >
                        + Add Field
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {editingTemplate.fields.map((f: BusinessDocumentField, idx: number) => (
                      <div key={f.key + idx} className="p-2.5 rounded-xl border border-border/70 bg-muted/20 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <input
                            disabled={!canManage}
                            type="text"
                            value={f.label}
                            onChange={(e) => {
                              const nextFields = [...editingTemplate.fields];
                              nextFields[idx] = { ...f, label: e.target.value };
                              setEditingTemplate({ ...editingTemplate, fields: nextFields });
                            }}
                            className="flex-1 rounded-lg bg-background border border-border px-2 py-1 text-[11px] font-semibold"
                          />
                          {canManage && (
                            <button
                              type="button"
                              aria-label={`Remove field ${f.label}`}
                              onClick={() => {
                                const nextFields = editingTemplate.fields.filter((_, i) => i !== idx);
                                setEditingTemplate({ ...editingTemplate, fields: nextFields });
                              }}
                              className="text-muted-foreground hover:text-rose-500 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            disabled={!canManage}
                            value={f.binding || ""}
                            onChange={(e) => {
                              const nextFields = [...editingTemplate.fields];
                              nextFields[idx] = {
                                ...f,
                                binding: e.target.value || undefined,
                              };
                              setEditingTemplate({ ...editingTemplate, fields: nextFields });
                            }}
                            className="rounded-lg bg-background border border-border px-2 py-1 text-[10px]"
                          >
                            {AVAILABLE_BINDINGS.map((b) => (
                              <option key={b.value} value={b.value}>
                                {b.label}
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex items-center gap-1.5 px-2 text-[10px] text-muted-foreground">
                            <input
                              disabled={!canManage}
                              type="checkbox"
                              checked={f.editableByUser !== false}
                              onChange={(e) => {
                                const nextFields = [...editingTemplate.fields];
                                nextFields[idx] = { ...f, editableByUser: e.target.checked };
                                setEditingTemplate({ ...editingTemplate, fields: nextFields });
                              }}
                            />
                            User editable
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {canManage && (
                  <div>
                    <label className="block font-semibold text-foreground mb-1">Revision Note</label>
                    <input
                      type="text"
                      value={editorVersionNote}
                      onChange={(e) => setEditorVersionNote(e.target.value)}
                      className="w-full rounded-xl bg-background border border-border px-3 py-2 text-foreground"
                    />
                  </div>
                )}
              </div>

              {/* Right Live Rendered Proof */}
              <div className="p-5 sm:p-8 bg-muted/30 overflow-y-auto space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-card border border-border/70">
                    {(["artist", "brand"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setEditorPersona(p)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer capitalize ${
                          editorPersona === p ? "bg-theme-accent text-white" : "text-muted-foreground"
                        }`}
                      >
                        {p === "brand" ? "Legacy Brand" : "Artist"} Preview
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editorPreviewWatermark}
                      onChange={(e) => setEditorPreviewWatermark(e.target.checked)}
                    />
                    Simulate pre-approval watermark
                  </label>
                </div>

                <DocumentRenderer
                  template={editingTemplate}
                  designFamily={editingTemplate.designFamily}
                  pageFormat={editingTemplate.pageFormat}
                  watermarked={editorPreviewWatermark}
                  identityContext={editorPersona === "artist" ? SAMPLE_ARTIST_IDENTITY : SAMPLE_BRAND_IDENTITY}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: INSPECT ISSUED DOCUMENT                                        */}
      {/* ===================================================================== */}
      {inspectGeneratedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl max-h-[90vh] bento-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border/60">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-500">
                  Authorized Deliverable · {inspectGeneratedDoc.id}
                </div>
                <h3 className="text-base font-bold text-foreground">{inspectGeneratedDoc.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectGeneratedDoc(null)}
                aria-label="Close document preview"
                className="p-2 rounded-xl border border-border text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 bg-muted/30">
              <DocumentRenderer
                template={inspectGeneratedDoc.templateSnapshot}
                values={inspectGeneratedDoc.resolvedValues}
                identityContext={inspectGeneratedDoc.identitySnapshot}
                designFamily={inspectGeneratedDoc.designFamily}
                pageFormat={inspectGeneratedDoc.pageFormat}
                documentId={inspectGeneratedDoc.id}
                approvedAt={inspectGeneratedDoc.approvedAt}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
