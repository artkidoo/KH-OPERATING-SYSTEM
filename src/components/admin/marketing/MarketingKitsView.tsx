import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Copy,
  Edit3,
  Film,
  Layers,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../../../services/api";
import type {
  MarketingContentItemRecord,
  MarketingContentObjective,
  MarketingDesignFamilyId,
  MarketingKitRecord,
  MarketingTemplateCategory,
  MarketingTemplateRecord,
} from "../../../types";
import { FAMILY_CODE, OBJECTIVE_LABEL } from "./marketingHelpers";

interface MarketingKitsViewProps {
  kits: MarketingKitRecord[];
  items: MarketingContentItemRecord[];
  canMutate: boolean;
  onCreateKit: (payload: Partial<MarketingKitRecord>) => Promise<void>;
  onUpdateKit: (id: string, payload: Partial<MarketingKitRecord>) => Promise<void>;
  onDuplicateKit: (id: string) => Promise<void>;
  onOpenWorkshop: (itemId: string) => void;
  onAppliedTemplate?: (itemId: string) => Promise<void> | void;
}

const KIT_CATEGORIES = [
  { id: "awareness", label: "Awareness" },
  { id: "education", label: "Education" },
  { id: "artist_calling", label: "Artist Calling" },
  { id: "product_campaign", label: "Product Campaign" },
  { id: "founder_journal", label: "Founder Journal" },
  { id: "culture_editorial", label: "Culture Editorial" },
  { id: "custom", label: "Custom" },
] as const;

export const MarketingKitsView: React.FC<MarketingKitsViewProps> = ({
  kits,
  items,
  canMutate,
  onCreateKit,
  onUpdateKit,
  onDuplicateKit,
  onOpenWorkshop,
  onAppliedTemplate,
}) => {
  const [deskTab, setDeskTab] = useState<"kits" | "templates">("kits");
  const [selectedKitId, setSelectedKitId] = useState<string>(kits[0]?.id || "");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [objectiveFilter, setObjectiveFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [editingKit, setEditingKit] = useState<Partial<MarketingKitRecord> | null>(null);
  const [saving, setSaving] = useState(false);

  // Template Library state (14 categories x 5 creative families)
  const [templates, setTemplates] = useState<MarketingTemplateRecord[]>([]);
  const [templateCats, setTemplateCats] = useState<
    Array<{ id: MarketingTemplateCategory; label: string; description: string }>
  >([]);
  const [tplCatFilter, setTplCatFilter] = useState("all");
  const [tplFamFilter, setTplFamFilter] = useState("all");
  const [tplLoading, setTplLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [editingTpl, setEditingTpl] = useState<Partial<MarketingTemplateRecord> | null>(null);

  const loadTemplates = useCallback(async () => {
    setTplLoading(true);
    try {
      const res = await api.khMarketing.listTemplates();
      setTemplates(res.templates || []);
      setTemplateCats(res.categories || []);
    } finally {
      setTplLoading(false);
    }
  }, []);

  useEffect(() => {
    if (deskTab === "templates" && templates.length === 0) {
      void loadTemplates();
    }
  }, [deskTab, templates.length, loadTemplates]);

  const filteredTemplates = useMemo(
    () =>
      templates.filter((t) => {
        if (tplCatFilter !== "all" && t.category !== tplCatFilter) return false;
        if (tplFamFilter !== "all" && t.familyId !== tplFamFilter) return false;
        return true;
      }),
    [templates, tplCatFilter, tplFamFilter]
  );

  const handleApplyTemplate = async (tplId: string) => {
    if (!canMutate) return;
    setApplyingId(tplId);
    try {
      const res = await api.khMarketing.applyTemplate(tplId);
      if (onAppliedTemplate) {
        await onAppliedTemplate(res.item.id);
      } else {
        onOpenWorkshop(res.item.id);
      }
    } finally {
      setApplyingId(null);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl || !editingTpl.name?.trim()) return;
    setSaving(true);
    try {
      if (editingTpl.id) {
        await api.khMarketing.updateTemplate(editingTpl.id, editingTpl);
      } else {
        await api.khMarketing.createTemplate(editingTpl);
      }
      await loadTemplates();
      setEditingTpl(null);
    } finally {
      setSaving(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const k of kits) {
      map[k.category] = (map[k.category] || 0) + 1;
    }
    return map;
  }, [kits]);

  const filteredKits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kits.filter((kit) => {
      if (categoryFilter !== "all" && kit.category !== categoryFilter) return false;
      if (objectiveFilter !== "all" && kit.objective !== objectiveFilter) return false;
      if (statusFilter !== "all" && kit.status !== statusFilter) return false;
      if (q) {
        const hay = `${kit.name} ${kit.campaignTheme} ${kit.keyMessage} ${kit.audience} ${kit.defaultCta}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [kits, search, categoryFilter, objectiveFilter, statusFilter]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== "all" ||
    objectiveFilter !== "all" ||
    statusFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setObjectiveFilter("all");
    setStatusFilter("all");
  };

  const selectedKit =
    filteredKits.find((k) => k.id === selectedKitId) || filteredKits[0] || null;
  const linkedPosts = selectedKit
    ? items.filter(
        (i) =>
          i.kitId === selectedKit.id ||
          (selectedKit.primaryPostIds || []).includes(i.id)
      )
    : [];

  const openCreateModal = () => {
    setEditingKit({
      name: "",
      category: "custom",
      objective: "awareness",
      audience: "Independent and emerging music artists",
      campaignTheme: "",
      keyMessage: "",
      visualDirection: "",
      defaultCta: "Discover KeedoHub",
      suggestedCalendarNotes: "",
      status: "draft",
      supportingStories: [],
      carouselConcepts: [],
      reelConcepts: [],
    });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKit || !editingKit.name?.trim()) return;
    setSaving(true);
    try {
      if (editingKit.id) {
        await onUpdateKit(editingKit.id, editingKit);
      } else {
        await onCreateKit(editingKit);
      }
      setEditingKit(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-3">
        <div className="inline-flex rounded-lg border border-theme-main overflow-hidden">
          <button
            type="button"
            onClick={() => setDeskTab("kits")}
            className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              deskTab === "kits" ? "bg-[#FF1E1E] text-white" : "bg-theme-card text-theme-muted hover:text-theme-main"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Marketing Kits ({kits.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setDeskTab("templates")}
            className={`px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              deskTab === "templates" ? "bg-[#FF1E1E] text-white" : "bg-theme-card text-theme-muted hover:text-theme-main"
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Template Library ({templates.length || 14})</span>
          </button>
        </div>

        {canMutate && deskTab === "templates" && (
          <button
            type="button"
            onClick={() =>
              setEditingTpl({
                name: "",
                category: "announcement_poster",
                familyId: "culture_editorial",
                defaultHeadline: "",
                defaultHook: "",
                defaultSupportingCopy: "",
                defaultCta: "Discover KeedoHub",
                defaultTheme: "default",
                defaultAccentHex: "#FF1E1E",
              })
            }
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Template</span>
          </button>
        )}
      </div>

      {deskTab === "templates" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 bg-theme-card border border-theme-main rounded-xl p-3 text-xs">
            <select
              value={tplCatFilter}
              onChange={(e) => setTplCatFilter(e.target.value)}
              className="bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
            >
              <option value="all">All 14 Categories</option>
              {templateCats.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <select
              value={tplFamFilter}
              onChange={(e) => setTplFamFilter(e.target.value)}
              className="bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
            >
              <option value="all">All 5 Visual Families</option>
              {(Object.keys(FAMILY_CODE) as MarketingDesignFamilyId[]).map((f) => (
                <option key={f} value={f}>{FAMILY_CODE[f]}</option>
              ))}
            </select>
            <span className="text-[11px] font-mono text-theme-muted ml-auto tabular-nums">
              {filteredTemplates.length} templates shown
            </span>
          </div>

          {tplLoading ? (
            <div className="py-12 text-center text-xs text-theme-muted">Loading Template Library…</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-theme-card border border-theme-main rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-theme-muted">
                      <span className="text-[#FF1E1E]">{tpl.category.replace(/_/g, " ")}</span>
                      <span>{FAMILY_CODE[tpl.familyId]}</span>
                    </div>
                    <h4 className="text-sm font-bold text-theme-main">{tpl.name}</h4>
                    <p className="text-xs font-semibold text-theme-main/90">{tpl.defaultHeadline}</p>
                    <p className="text-[11px] text-theme-muted line-clamp-2">{tpl.defaultSupportingCopy}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-theme-main/60">
                    <span className="text-[10px] font-mono text-theme-muted">{tpl.defaultCta}</span>
                    {canMutate && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTpl({ ...tpl })}
                          className="text-[11px] text-theme-muted hover:text-theme-main inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={applyingId === tpl.id}
                          onClick={() => handleApplyTemplate(tpl.id)}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#FF1E1E] text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{applyingId === tpl.id ? "Applying…" : "Use Template"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {editingTpl && (
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
              <form
                onSubmit={handleSaveTemplate}
                className="bg-theme-card border border-theme-main rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between border-b border-theme-main pb-3">
                  <h3 className="text-sm font-bold text-theme-main">
                    {editingTpl.id ? "Edit Template" : "New Editable Template"}
                  </h3>
                  <button type="button" onClick={() => setEditingTpl(null)} className="text-theme-muted hover:text-theme-main cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Name</span>
                  <input required value={editingTpl.name || ""} onChange={(e) => setEditingTpl({ ...editingTpl, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Category</span>
                    <select value={editingTpl.category || "announcement_poster"} onChange={(e) => setEditingTpl({ ...editingTpl, category: e.target.value as MarketingTemplateCategory })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main">
                      {templateCats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-theme-main">Visual Family</span>
                    <select value={editingTpl.familyId || "culture_editorial"} onChange={(e) => setEditingTpl({ ...editingTpl, familyId: e.target.value as MarketingDesignFamilyId })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main">
                      {(Object.keys(FAMILY_CODE) as MarketingDesignFamilyId[]).map((f) => <option key={f} value={f}>{FAMILY_CODE[f]}</option>)}
                    </select>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Headline Template</span>
                  <input value={editingTpl.defaultHeadline || ""} onChange={(e) => setEditingTpl({ ...editingTpl, defaultHeadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main" />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Supporting Line Template</span>
                  <textarea rows={2} value={editingTpl.defaultSupportingCopy || ""} onChange={(e) => setEditingTpl({ ...editingTpl, defaultSupportingCopy: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main" />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Default CTA</span>
                  <input value={editingTpl.defaultCta || ""} onChange={(e) => setEditingTpl({ ...editingTpl, defaultCta: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main" />
                </label>
                <div className="flex justify-end gap-2 pt-3 border-t border-theme-main">
                  <button type="button" onClick={() => setEditingTpl(null)} className="px-3.5 py-2 rounded-lg border border-theme-main text-theme-main cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#FF1E1E] text-white font-bold cursor-pointer disabled:opacity-50">{saving ? "Saving…" : "Save Template"}</button>
                </div>
              </form>
            </div>
          )}
        </div>
      ) : (
        <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight text-theme-main">
            Coordinated Marketing Kits
          </h3>
          <p className="text-xs text-theme-muted mt-0.5">
            Reusable multi-asset packs pairing primary feed posts, stories, carousels, and reel briefs.
          </p>
        </div>
        {canMutate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Marketing Kit</span>
          </button>
        )}
      </div>

      {/* Category Filter Tabs + Search / Objective / Status Bar */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar" role="tablist" aria-label="Filter marketing kits by category">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
              categoryFilter === "all"
                ? "bg-[#FF1E1E] text-white"
                : "bg-theme-card text-theme-muted border border-theme-main hover:text-theme-main"
            }`}
          >
            All ({kits.length})
          </button>
          {KIT_CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            if (count === 0 && categoryFilter !== cat.id) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                  categoryFilter === cat.id
                    ? "bg-[#FF1E1E] text-white"
                    : "bg-theme-card text-theme-muted border border-theme-main hover:text-theme-main"
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-theme-card border border-theme-main rounded-xl p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-theme-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search kit name, theme, message, or CTA…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
            />
          </div>

          <select
            value={objectiveFilter}
            onChange={(e) => setObjectiveFilter(e.target.value)}
            aria-label="Filter kits by objective"
            className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
          >
            <option value="all">All Objectives</option>
            {Object.entries(OBJECTIVE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter kits by status"
            className="text-xs bg-theme-elevated border border-theme-main rounded-lg px-2.5 py-1.5 text-theme-main"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-[#FF1E1E] hover:underline px-2 cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Kit List */}
        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3 content-start">
          {filteredKits.length === 0 ? (
            <div className="sm:col-span-2 xl:col-span-1 border border-dashed border-theme-main rounded-xl p-8 text-center space-y-2.5 bg-theme-card">
              <p className="text-xs font-bold text-theme-main">
                No marketing kits match your filters.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            filteredKits.map((kit) => {
              const active = selectedKit?.id === kit.id;
              const postCount = items.filter(
                (i) => i.kitId === kit.id || (kit.primaryPostIds || []).includes(i.id)
              ).length;
              return (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => setSelectedKitId(kit.id)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                    active
                      ? "bg-theme-elevated border-[#FF1E1E]"
                      : "bg-theme-card border-theme-main hover:border-theme-main/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    <span>{kit.category.replace(/_/g, " ")}</span>
                    <span
                      className={
                        kit.status === "active"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : kit.status === "archived"
                          ? "opacity-60"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {kit.status}
                    </span>
                  </div>
                  <h4 className="text-base font-extrabold tracking-tight text-theme-main leading-snug">
                    {kit.name}
                  </h4>
                  <p className="text-xs text-theme-muted line-clamp-2">{kit.keyMessage}</p>
                  <p className="text-[11px] font-mono text-theme-muted tabular-nums pt-1 border-t border-theme-main/50">
                    {postCount} linked posts · {kit.supportingStories.length} stories ·{" "}
                    {kit.carouselConcepts.length} carousels
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Kit Detail */}
        <div className="xl:col-span-7">
          {!selectedKit ? (
            <div className="border border-dashed border-theme-main rounded-xl p-10 text-center text-xs text-theme-muted">
              Select a marketing kit to inspect its brief and linked assets.
            </div>
          ) : (
            <div className="bg-theme-card border border-theme-main rounded-xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-theme-main pb-4">
                <div className="space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#FF1E1E]">
                    {selectedKit.category.replace(/_/g, " ")} · {OBJECTIVE_LABEL[selectedKit.objective] || selectedKit.objective}
                  </p>
                  <h3 className="text-xl font-extrabold text-theme-main tracking-tight">
                    {selectedKit.name}
                  </h3>
                  <p className="text-xs text-theme-muted">{selectedKit.campaignTheme}</p>
                </div>

                {canMutate && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingKit({ ...selectedKit })}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateKit(selectedKit.id)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-main inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplicate
                    </button>
                    {selectedKit.status !== "active" && (
                      <button
                        type="button"
                        onClick={() => onUpdateKit(selectedKit.id, { status: "active" })}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Activate
                      </button>
                    )}
                    {selectedKit.status !== "archived" && (
                      <button
                        type="button"
                        onClick={() => onUpdateKit(selectedKit.id, { status: "archived" })}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-theme-main hover:bg-theme-elevated text-theme-muted hover:text-[#FF1E1E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Audience
                  </p>
                  <p className="text-theme-main mt-1 leading-relaxed">{selectedKit.audience}</p>
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Default CTA
                  </p>
                  <p className="text-theme-main font-semibold mt-1">{selectedKit.defaultCta}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Key Message
                  </p>
                  <p className="text-theme-main mt-1 leading-relaxed">{selectedKit.keyMessage}</p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Visual Direction
                  </p>
                  <p className="text-theme-muted mt-1 leading-relaxed">
                    {selectedKit.visualDirection || "Rotate across KH / MARKETING design families."}
                  </p>
                </div>
              </div>

              {/* Linked Primary Posts */}
              <div className="space-y-2.5 pt-3 border-t border-theme-main/60">
                <p className="text-xs font-bold text-theme-main flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#FF1E1E]" />
                  <span>Linked Primary Posts ({linkedPosts.length})</span>
                </p>
                {linkedPosts.length === 0 ? (
                  <p className="text-xs text-theme-muted">
                    No posts assigned to this kit yet. Assign posts from Creative Workshop.
                  </p>
                ) : (
                  <div className="divide-y divide-theme-main/60 border border-theme-main rounded-lg overflow-hidden">
                    {linkedPosts.map((post) => (
                      <div
                        key={post.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-3 bg-theme-elevated/30"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-theme-main truncate">
                            {post.title}
                          </p>
                          <p className="text-[10px] text-theme-muted font-mono">
                            {post.plannedDate || "Unscheduled"} · {post.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenWorkshop(post.id)}
                          className="text-[11px] font-semibold text-[#FF1E1E] hover:underline shrink-0 cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Supporting Stories, Carousels, Reels */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-theme-main/60 text-xs">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1.5">
                    Supporting Stories
                  </p>
                  <ul className="space-y-1 text-theme-main">
                    {selectedKit.supportingStories.map((s, i) => (
                      <li key={i} className="leading-snug">
                        · {s}
                      </li>
                    ))}
                    {selectedKit.supportingStories.length === 0 && (
                      <li className="text-theme-muted">None listed</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1.5">
                    Carousel Concepts
                  </p>
                  <ul className="space-y-1 text-theme-main">
                    {selectedKit.carouselConcepts.map((s, i) => (
                      <li key={i} className="leading-snug">
                        · {s}
                      </li>
                    ))}
                    {selectedKit.carouselConcepts.length === 0 && (
                      <li className="text-theme-muted">None listed</li>
                    )}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted mb-1.5 flex items-center gap-1">
                    <Film className="w-3 h-3" />
                    <span>Short-Form / Reel</span>
                  </p>
                  <ul className="space-y-1 text-theme-main">
                    {selectedKit.reelConcepts.map((s, i) => (
                      <li key={i} className="leading-snug">
                        · {s}
                      </li>
                    ))}
                    {selectedKit.reelConcepts.length === 0 && (
                      <li className="text-theme-muted">None listed</li>
                    )}
                  </ul>
                </div>
              </div>

              {selectedKit.suggestedCalendarNotes && (
                <div className="pt-3 border-t border-theme-main/60 text-xs">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-theme-muted">
                    Suggested Calendar Notes
                  </p>
                  <p className="text-theme-muted mt-1 leading-relaxed">
                    {selectedKit.suggestedCalendarNotes}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Kit Modal */}
      {editingKit && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-theme-card border border-theme-main rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-theme-main pb-3">
              <h3 className="text-sm font-bold text-theme-main">
                {editingKit.id ? "Edit Marketing Kit" : "New Marketing Kit"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingKit(null)}
                className="text-theme-muted hover:text-theme-main cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Kit Name</span>
                <input
                  required
                  value={editingKit.name || ""}
                  onChange={(e) => setEditingKit({ ...editingKit, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Category</span>
                  <select
                    value={editingKit.category || "custom"}
                    onChange={(e) =>
                      setEditingKit({ ...editingKit, category: e.target.value as any })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  >
                    {KIT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Objective</span>
                  <select
                    value={editingKit.objective || "awareness"}
                    onChange={(e) =>
                      setEditingKit({
                        ...editingKit,
                        objective: e.target.value as MarketingContentObjective,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  >
                    {Object.entries(OBJECTIVE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Campaign Theme</span>
                <input
                  value={editingKit.campaignTheme || ""}
                  onChange={(e) =>
                    setEditingKit({ ...editingKit, campaignTheme: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Key Message</span>
                <textarea
                  rows={2}
                  value={editingKit.keyMessage || ""}
                  onChange={(e) => setEditingKit({ ...editingKit, keyMessage: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-theme-main">Visual Direction</span>
                <textarea
                  rows={2}
                  value={editingKit.visualDirection || ""}
                  onChange={(e) =>
                    setEditingKit({ ...editingKit, visualDirection: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Default CTA</span>
                  <input
                    value={editingKit.defaultCta || ""}
                    onChange={(e) =>
                      setEditingKit({ ...editingKit, defaultCta: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-theme-main">Status</span>
                  <select
                    value={editingKit.status || "draft"}
                    onChange={(e) =>
                      setEditingKit({ ...editingKit, status: e.target.value as any })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-theme-main bg-theme-elevated text-theme-main"
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-theme-main">
              <button
                type="button"
                onClick={() => setEditingKit(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-theme-main text-theme-main cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#FF1E1E] text-white hover:bg-[#e01818] cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Kit"}
              </button>
            </div>
          </form>
        </div>
      )}
        </>
      )}
    </div>
  );
};
