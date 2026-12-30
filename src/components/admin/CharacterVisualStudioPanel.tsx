import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { api } from "../../services/api";
import type {
  CharacterProfileWithVersionsDTO,
  CharacterRepresentationType,
  CharacterTurnaroundViewKey,
  CharacterVersionKind,
  CharacterVisualAttributes,
  CharacterVisualStyle,
  SystemAdminRole,
} from "../../types";

const VERSION_KIND_OPTIONS: Array<{ id: CharacterVersionKind; label: string }> = [
  { id: "turnaround_sheet", label: "7-View Turnaround Sheet (White Grid)" },
  { id: "outfit_variation", label: "Outfit Variation" },
  { id: "expression_sheet", label: "Expression Sheet" },
  { id: "pose_reference", label: "Pose Reference" },
  { id: "scene_reference", label: "Scene Composition Reference" },
  { id: "lighting_reference", label: "Lighting Reference" },
  { id: "storyboard_concept", label: "Storyboard Concept (Not Rendered Video)" },
  { id: "animated_sequence_plan", label: "Animated Sequence Plan (Not Rendered Video)" },
];

export function CharacterVisualStudioPanel({
  initialWorkspaceId,
  onNotify,
}: {
  currentUserRole: SystemAdminRole;
  initialWorkspaceId?: string | null;
  onNotify?: (msg: string, tone?: "success" | "error" | "info") => void;
}) {
  const [loading, setLoading] = useState(true);
  const [characters, setCharacters] = useState<CharacterProfileWithVersionsDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<Array<{ id: string; name: string }>>([]);
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof api.characterIntelligence.getMeta>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create character form
  const [showCreate, setShowCreate] = useState(false);
  const [newWsId, setNewWsId] = useState(initialWorkspaceId || "");
  const [newName, setNewName] = useState("");
  const [newRepType, setNewRepType] = useState<CharacterRepresentationType>("approved_stylized_representation");
  const [newStyle, setNewStyle] = useState<CharacterVisualStyle>("illustrated");
  const [newDesc, setNewDesc] = useState("");
  const [newConsent, setNewConsent] = useState(false);
  const [newConsentScope, setNewConsentScope] = useState("Approved KeedoHub animation, storytelling & visual reference sheets");
  const [newRefDataUri, setNewRefDataUri] = useState<string>("");
  const [creating, setCreating] = useState(false);

  // Version generation / upload form
  const [verKind, setVerKind] = useState<CharacterVersionKind>("turnaround_sheet");
  const [verLabel, setVerLabel] = useState("");
  const [verNotes, setVerNotes] = useState("");
  const [verGrid, setVerGrid] = useState(true);
  const [verReplaceMaster, setVerReplaceMaster] = useState(false);
  const [verUploadUri, setVerUploadUri] = useState("");
  const [selectedViews, setSelectedViews] = useState<CharacterTurnaroundViewKey[]>([
    "front_head",
    "left_profile",
    "right_profile",
    "back_head",
    "full_body_front",
    "full_body_side",
    "full_body_rear",
  ]);
  const [producing, setProducing] = useState(false);
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});

  // Attribute quick-save
  const [attrDraft, setAttrDraft] = useState<CharacterVisualAttributes>({});
  const [savingAttrs, setSavingAttrs] = useState(false);

  // Private blob preview cache
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const blobUrlsRef = useRef<Record<string, string>>({});
  const reqSetRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      Object.values(blobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = {};
    };
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metaRes, charRes, wsRes] = await Promise.all([
        api.characterIntelligence.getMeta(),
        api.characterIntelligence.adminListCharacters(),
        api.admin.getWorkspaces().catch(() => ({ workspaces: [] as any[] })),
      ]);
      setMeta(metaRes);
      setCharacters(charRes.characters);
      const wsList = (wsRes.workspaces || []).map((w: any) => ({
        id: w.id,
        name: w.name || w.id,
      }));
      setWorkspaces(wsList);
      if (!newWsId && wsList[0]?.id) setNewWsId(wsList[0].id);
      setSelectedId((prev) => prev || charRes.characters[0]?.id || null);
    } catch (err: any) {
      setError(err?.message || "Failed to load Character Studio.");
    } finally {
      setLoading(false);
    }
  }, [newWsId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selected = characters.find((c) => c.id === selectedId) || null;

  useEffect(() => {
    if (!selected) return;
    setAttrDraft(selected.attributes || {});
    let cancelled = false;
    selected.versions.forEach((v) => {
      if (!v.hasMediaAsset) return;
      const key = `${selected.id}:${v.id}`;
      if (blobUrlsRef.current[key] || reqSetRef.current.has(key)) return;
      reqSetRef.current.add(key);
      api.characterIntelligence
        .adminFetchVersionBlob(selected.id, v.id)
        .then((blob) => {
          if (cancelled) {
            reqSetRef.current.delete(key);
            return;
          }
          const url = URL.createObjectURL(blob);
          blobUrlsRef.current[key] = url;
          setBlobUrls((prev) => ({ ...prev, [key]: url }));
        })
        .catch(() => {
          reqSetRef.current.delete(key);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const readFileAsDataUri = (file: File, setter: (uri: string) => void) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      onNotify?.("Only PNG, JPEG, or WebP images are permitted.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setter(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleCreateCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await api.characterIntelligence.adminCreateCharacter({
        workspaceId: newWsId,
        characterName: newName.trim(),
        representationType: newRepType,
        visualStyle: newStyle,
        description: newDesc.trim(),
        likenessConsentGranted: newConsent,
        likenessConsentScope: newConsentScope.trim(),
        referenceImageDataUri: newRefDataUri || undefined,
      });
      setShowCreate(false);
      setNewName("");
      setNewDesc("");
      setNewRefDataUri("");
      setSelectedId(res.character.id);
      onNotify?.("Character profile created and linked to Work Desk.", "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Could not create character profile.", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleSaveAttrs = async () => {
    if (!selected) return;
    setSavingAttrs(true);
    try {
      await api.characterIntelligence.adminUpdateCharacter(selected.id, {
        attributes: attrDraft,
      });
      onNotify?.("Character consistency attributes saved.", "success");
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Could not save attributes.", "error");
    } finally {
      setSavingAttrs(false);
    }
  };

  const handleProduceVersion = async (mode: "ai_generate" | "manual_upload") => {
    if (!selected) return;
    setProducing(true);
    try {
      const res = await api.characterIntelligence.adminCreateVersion(selected.id, {
        mode,
        kind: verKind,
        label: verLabel.trim() || undefined,
        notes: verNotes.trim() || undefined,
        whiteBackgroundGrid: verGrid,
        viewsIncluded: verKind === "turnaround_sheet" ? selectedViews : undefined,
        isMasterReplacementRequest: verReplaceMaster,
        imageDataUri: mode === "manual_upload" ? verUploadUri : undefined,
      });
      setVerLabel("");
      setVerNotes("");
      setVerUploadUri("");
      setVerReplaceMaster(false);
      onNotify?.(
        res.reused ? "Reused existing idempotent version." : "Version created and queued for creative review.",
        "success"
      );
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Production step failed.", "error");
      await loadAll();
    } finally {
      setProducing(false);
    }
  };

  const handleReview = async (
    versionId: string,
    decision: "approved" | "needs_correction" | "rejected",
    confirmMasterReplacement = false
  ) => {
    if (!selected) return;
    try {
      await api.characterIntelligence.adminReviewVersion(selected.id, versionId, {
        decision,
        note: reviewNote[versionId]?.trim() || undefined,
        confirmMasterReplacement,
      });
      onNotify?.(
        decision === "approved"
          ? "Version approved and saved to workspace Library."
          : `Version marked as ${decision.replace(/_/g, " ")}.`,
        "success"
      );
      await loadAll();
    } catch (err: any) {
      onNotify?.(err?.message || "Review update failed.", "error");
    }
  };

  const activeProvider = meta?.providers?.find((p) => p.active);

  return (
    <div className="space-y-5 text-white">
      {/* Header */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0B0F] p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#FF1E1E] uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            Creative Department · Visual Consistency
          </div>
          <h2 className="text-xl font-semibold text-white">Character &amp; Visual Studio</h2>
          <p className="text-xs text-white/55 max-w-2xl">
            Build locked master character turnaround sheets, manage outfit/expression/pose variations, verify likeness consent, and save approved masters directly into each artist's Library.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-white/80 hover:bg-white/[0.05] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-medium hover:bg-[#e01b1b] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Character
          </button>
        </div>
      </div>

      {/* Provider readiness notice */}
      {meta && (
        <div className="rounded-lg border border-white/[0.08] bg-[#111115] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Image generation provider:{" "}
              <strong className="text-white">{activeProvider?.label || "Google Gemini Image"}</strong>{" "}
              —{" "}
              {activeProvider?.configured
                ? "Configured on server."
                : "Not configured (GEMINI_API_KEY absent). Manual PNG/JPEG/WebP uploads remain active with zero placeholder fakes."}
            </span>
          </div>
          <span className="font-mono text-[11px] text-white/40">Likeness &amp; Master Lock Active</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Create Character Form */}
      {showCreate && (
        <form onSubmit={handleCreateCharacter} className="rounded-xl border border-white/[0.1] bg-[#111115] p-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-white/60">Artist Workspace</span>
              <select required value={newWsId} onChange={(e) => setNewWsId(e.target.value)} className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white">
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-white/60">Character Name</span>
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g., Ziko Animated Persona" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-white/60">Representation Type</span>
              <select value={newRepType} onChange={(e) => setNewRepType(e.target.value as CharacterRepresentationType)} className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white">
                {(meta?.representationTypes || []).map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-white/60">Visual Style</span>
              <select value={newStyle} onChange={(e) => setNewStyle(e.target.value as CharacterVisualStyle)} className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white">
                {(meta?.styles || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
          </div>
          <textarea rows={2} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Character storytelling role, wardrobe, and mood notes..." className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-white/80">
              <input type="checkbox" checked={newConsent} onChange={(e) => setNewConsent(e.target.checked)} />
              Artist likeness permission verified &amp; granted
            </label>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-white/15 text-white/80 cursor-pointer hover:bg-white/[0.05]">
              <Upload className="w-3.5 h-3.5" />
              {newRefDataUri ? "Reference attached" : "Upload Reference Image (PNG/JPG/WebP)"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && readFileAsDataUri(e.target.files[0], setNewRefDataUri)} />
            </label>
          </div>
          {newConsent && (
            <input value={newConsentScope} onChange={(e) => setNewConsentScope(e.target.value)} placeholder="Consent scope" className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-1.5 text-white" />
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-md border border-white/15 text-white/70 cursor-pointer">Cancel</button>
            <button disabled={creating} type="submit" className="px-3 py-1.5 rounded-md bg-[#FF1E1E] text-white font-medium cursor-pointer disabled:opacity-50">
              {creating ? "Creating…" : "Create Character"}
            </button>
          </div>
        </form>
      )}

      {/* Main Studio Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <div className="lg:col-span-4 rounded-xl border border-white/[0.08] bg-[#111115] divide-y divide-white/[0.06] overflow-hidden">
          {characters.length === 0 ? (
            <div className="p-5 text-xs text-white/45">
              No characters created yet. Click “New Character” to start a visual reference workflow.
            </div>
          ) : (
            characters.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                  selectedId === c.id ? "bg-white/[0.07]" : "hover:bg-white/[0.03]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-white truncate">{c.characterName}</span>
                  {c.approvedMasterVersionId && <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </div>
                <div className="text-[11px] text-white/50 mt-0.5 truncate">
                  {c.artistName} · {c.visualStyle} · {c.versions.length} ver
                </div>
                <div className="text-[10px] mt-1 text-white/40">
                  {c.representationType.replace(/_/g, " ")} ·{" "}
                  {c.likenessConsentRequired
                    ? c.likenessConsentGranted && !c.likenessRevokedAt
                      ? "Consent active"
                      : "Consent missing"
                    : "Fictional"}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-8 space-y-4">
          {!selected ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-8 text-xs text-white/45">
              Select a character profile to inspect attributes, generate turnarounds, review consistency, and lock approved masters.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{selected.characterName}</h3>
                    <div className="text-xs text-white/50">
                      {selected.artistName} · {selected.visualStyle} · {selected.representationType.replace(/_/g, " ")}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {selected.approvedMasterVersionId && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        <Lock className="w-3 h-3" /> Master Locked
                      </span>
                    )}
                    {selected.linkedProductionJobId && (
                      <span className="font-mono text-white/40">Job: {selected.linkedProductionJobId}</span>
                    )}
                  </div>
                </div>

                {/* 10 Visual Attributes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-white/75">Consistency Attributes</span>
                    <button
                      type="button"
                      disabled={savingAttrs}
                      onClick={() => void handleSaveAttrs()}
                      className="text-[11px] px-2.5 py-1 rounded border border-white/15 text-white/80 hover:bg-white/[0.05] cursor-pointer"
                    >
                      {savingAttrs ? "Saving…" : "Save Attributes"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                    {(
                      [
                        ["facialStructure", "Face"],
                        ["skinTone", "Skin Tone"],
                        ["hair", "Hair"],
                        ["eyes", "Eyes"],
                        ["distinguishingFeatures", "Features"],
                        ["clothing", "Clothing"],
                        ["accessories", "Accessories"],
                        ["proportions", "Proportions"],
                        ["renderingTechnique", "Technique"],
                        ["lightingAndMaterials", "Lighting"],
                      ] as Array<[keyof CharacterVisualAttributes, string]>
                    ).map(([key, label]) => (
                      <input
                        key={key}
                        value={attrDraft[key] || ""}
                        onChange={(e) => setAttrDraft((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={label}
                        className="rounded bg-black/40 border border-white/10 px-2 py-1.5 text-white placeholder:text-white/30"
                      />
                    ))}
                  </div>
                </div>

                {selected.uncertainDetails.length > 0 && (
                  <div className="rounded-md border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-200">
                    <strong>Requires Creative Review:</strong> {selected.uncertainDetails.join(" · ")}
                  </div>
                )}
              </div>

              {/* Produce Turnaround / Variation */}
              <div className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 space-y-3 text-xs">
                <div className="font-medium text-white">Produce Turnaround Sheet / Reference Variation</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select value={verKind} onChange={(e) => setVerKind(e.target.value as CharacterVersionKind)} className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white">
                    {VERSION_KIND_OPTIONS.map((k) => (
                      <option key={k.id} value={k.id}>{k.label}</option>
                    ))}
                  </select>
                  <input value={verLabel} onChange={(e) => setVerLabel(e.target.value)} placeholder="Version label (optional)" className="rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
                </div>
                {verKind === "turnaround_sheet" && meta && (
                  <div className="flex flex-wrap gap-2">
                    {meta.views.map((v) => {
                      const active = selectedViews.includes(v.key);
                      return (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() =>
                            setSelectedViews((prev) =>
                              active ? prev.filter((k) => k !== v.key) : [...prev, v.key]
                            )
                          }
                          className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                            active
                              ? "border-[#FF1E1E] bg-[#FF1E1E]/15 text-white"
                              : "border-white/10 text-white/50"
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <textarea rows={2} value={verNotes} onChange={(e) => setVerNotes(e.target.value)} placeholder="Production direction notes..." className="w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-white" />
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/75">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={verGrid} onChange={(e) => setVerGrid(e.target.checked)} />
                    White-background reference grid
                  </label>
                  {selected.approvedMasterVersionId && (
                    <label className="inline-flex items-center gap-1.5 text-amber-200">
                      <input type="checkbox" checked={verReplaceMaster} onChange={(e) => setVerReplaceMaster(e.target.checked)} />
                      Request master replacement review
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={producing}
                    onClick={() => void handleProduceVersion("ai_generate")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FF1E1E] text-white font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {producing ? "Running…" : "Generate via AI Provider"}
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-white/80 cursor-pointer hover:bg-white/[0.05]">
                    <Upload className="w-3.5 h-3.5" />
                    {verUploadUri ? "Image Ready" : "Attach Finished Sheet"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && readFileAsDataUri(e.target.files[0], setVerUploadUri)} />
                  </label>
                  {verUploadUri && (
                    <button
                      type="button"
                      disabled={producing}
                      onClick={() => void handleProduceVersion("manual_upload")}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-medium cursor-pointer"
                    >
                      Save Uploaded Version
                    </button>
                  )}
                </div>
              </div>

              {/* Versions & Master Lock Review */}
              <div className="space-y-3">
                {selected.versions.map((v) => {
                  const previewUrl = blobUrls[`${selected.id}:${v.id}`];
                  return (
                    <div key={v.id} className="rounded-xl border border-white/[0.08] bg-[#111115] p-4 flex flex-col sm:flex-row gap-4">
                      <div className="w-full sm:w-40 aspect-square rounded-lg border border-white/10 bg-black/40 overflow-hidden shrink-0 flex items-center justify-center">
                        {v.hasMediaAsset && previewUrl ? (
                          <img src={previewUrl} alt={v.label} className="w-full h-full object-contain bg-white" />
                        ) : (
                          <span className="text-[11px] text-white/35 text-center px-2">
                            {v.generationStatus === "provider_unconfigured"
                              ? "AI unconfigured — no fake image"
                              : v.generationStatus === "failed"
                              ? "Generation failed"
                              : "No image"}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-white">
                            v{v.versionNumber} · {v.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            {v.isApprovedMaster && (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                                Approved Master
                              </span>
                            )}
                            {!v.isRenderedVideo && (v.kind === "storyboard_concept" || v.kind === "animated_sequence_plan") && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200">
                                Concept / Not Rendered Video
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white/[0.06] text-white/70">
                              {v.reviewStatus.replace(/_/g, " ")}
                            </span>
                          </div>
                        </div>
                        {v.errorMessage && (
                          <div className="text-[11px] text-red-300">
                            {v.errorCode}: {v.errorMessage}
                          </div>
                        )}
                        {v.viewProvenance.length > 0 && (
                          <div className="text-[11px] text-white/55">
                            Views: {v.viewProvenance.map((vp) => `${vp.view.replace(/_/g, " ")} (${vp.provenance === "source_verified" ? "verified" : "interpreted"})`).join(" · ")}
                          </div>
                        )}
                        {v.linkedLibraryAssetId && (
                          <div className="text-[11px] text-emerald-400 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Saved to Library ({v.linkedLibraryAssetId})
                          </div>
                        )}
                        {v.hasMediaAsset && v.reviewStatus !== "approved" && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              value={reviewNote[v.id] || ""}
                              onChange={(e) => setReviewNote((p) => ({ ...p, [v.id]: e.target.value }))}
                              placeholder="Review or correction note"
                              className="flex-1 min-w-[160px] rounded bg-black/40 border border-white/15 px-2.5 py-1 text-white"
                            />
                            <button
                              type="button"
                              onClick={() => void handleReview(v.id, "approved", v.isMasterReplacementRequest)}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                            >
                              Approve &amp; Save to Library
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReview(v.id, "needs_correction")}
                              className="px-2.5 py-1 rounded border border-amber-400/30 text-amber-200 cursor-pointer"
                            >
                              Request Corrections
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
