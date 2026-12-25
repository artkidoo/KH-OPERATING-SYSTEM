import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Film, Plus, RefreshCw, ShieldCheck, Tv, UserCheck } from "lucide-react";
import { api } from "../../services/api";
import type {
  KhSessionAssetKind,
  KhSessionCapabilityReport,
  KhSessionCharacterRecord,
  KhSessionEpisodeRecord,
  KhSessionHostConfig,
  SystemAdminRole,
} from "../../types";

interface AdminKhSessionsPanelProps {
  currentUserRole: SystemAdminRole;
}

export const AdminKhSessionsPanel: React.FC<AdminKhSessionsPanelProps> = ({ currentUserRole }) => {
  const canMutate = currentUserRole === "super_admin" || currentUserRole === "admin";
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [hostConfig, setHostConfig] = useState<KhSessionHostConfig | null>(null);
  const [episodes, setEpisodes] = useState<KhSessionEpisodeRecord[]>([]);
  const [characters, setCharacters] = useState<KhSessionCharacterRecord[]>([]);
  const [stages, setStages] = useState<Array<{ id: string; label: string }>>([]);
  const [capabilities, setCapabilities] = useState<KhSessionCapabilityReport | null>(null);
  const [workspaces, setWorkspaces] = useState<
    Array<{ id: string; name: string; artistName?: string; releases: Array<{ id: string; title: string }> }>
  >([]);

  // Create Episode form
  const [wsId, setWsId] = useState("");
  const [epTitle, setEpTitle] = useState("");
  const [epNumber, setEpNumber] = useState("");
  const [epDesc, setEpDesc] = useState("");
  const [epReleaseId, setEpReleaseId] = useState("");
  const [epUsesHost, setEpUsesHost] = useState(true);

  // Selected Episode actions
  const [selectedEpId, setSelectedEpId] = useState<string>("");
  const [targetStage, setTargetStage] = useState("confirmed");
  const [stageNote, setStageNote] = useState("");
  const [assetKind, setAssetKind] = useState<KhSessionAssetKind>("source_recording");
  const [assetTitle, setAssetTitle] = useState("");
  const [assetUrl, setAssetUrl] = useState("");
  const [assetPublic, setAssetPublic] = useState(false);

  // Host reference update
  const [hostRefUrl, setHostRefUrl] = useState("");
  const [hostApprovedUrl, setHostApprovedUrl] = useState("");
  const [hostApprovalNote, setHostApprovalNote] = useState("");

  // Concept upload
  const [conceptCharId, setConceptCharId] = useState("");
  const [conceptUrl, setConceptUrl] = useState("");

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.khSessions.adminGetOverview();
      setHostConfig(res.hostConfig);
      setHostRefUrl(res.hostConfig?.referenceImageUrl || "");
      setHostApprovedUrl(res.hostConfig?.approvedCharacterUrl || "");
      setEpisodes(res.episodes || []);
      setCharacters(res.characters || []);
      setStages(res.stages || []);
      setCapabilities(res.capabilities || null);
      if (!selectedEpId && res.episodes?.length) setSelectedEpId(res.episodes[0].id);
      if (!conceptCharId && res.characters?.length) setConceptCharId(res.characters[0].id);
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Failed to load KH Sessions admin overview." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
    api.admin
      .getWorkspaces()
      .then((res: any) => {
        const list = (res?.workspaces || res?.items || []) as any[];
        setWorkspaces(
          list.map((w) => ({
            id: w.id,
            name: w.name || w.artistName || w.id,
            artistName: w.artistName || w.name || "",
            releases: Array.isArray(w.releases)
              ? w.releases.map((r: any) => ({ id: r.id, title: r.title || r.id }))
              : [],
          }))
        );
      })
      .catch(() => {});
  }, []);

  const handleSaveHost = async (approve: boolean) => {
    if (!canMutate) return;
    setNotice(null);
    try {
      const res = await api.khSessions.adminUpdateHost({
        referenceImageUrl: hostRefUrl.trim() || undefined,
        approvedCharacterUrl: hostApprovedUrl.trim() || undefined,
        ...(approve ? { approvalStatus: "approved", explicitApprovalNote: hostApprovalNote.trim() } : {}),
      });
      setHostConfig(res.hostConfig);
      setNotice({ type: "success", text: `Host character status: ${res.hostConfig.approvalStatus}.` });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not update host character." });
    }
  };

  const handleCreateEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setNotice(null);
    try {
      const res = await api.khSessions.adminCreateEpisode({
        workspaceId: wsId.trim(),
        title: epTitle.trim(),
        description: epDesc.trim(),
        episodeNumber: epNumber ? Number(epNumber) : undefined,
        releaseId: epReleaseId.trim() || undefined,
        usesHostCharacter: epUsesHost,
      });
      setNotice({ type: "success", text: `Created episode "${res.episode.title}" and invited artist.` });
      setEpTitle("");
      setEpDesc("");
      setEpNumber("");
      setEpReleaseId("");
      setSelectedEpId(res.episode.id);
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not create episode." });
    }
  };

  const handleTransitionStage = async () => {
    if (!canMutate || !selectedEpId) return;
    setNotice(null);
    try {
      const res = await api.khSessions.adminTransitionStage(selectedEpId, targetStage, stageNote.trim() || undefined);
      setNotice({ type: "success", text: `Episode moved to "${res.episode.productionStage}".` });
      setStageNote("");
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Stage transition blocked." });
    }
  };

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !selectedEpId) return;
    setNotice(null);
    try {
      await api.khSessions.adminAddAsset(selectedEpId, {
        kind: assetKind,
        title: assetTitle.trim() || assetKind.replace(/_/g, " "),
        url: assetUrl.trim(),
        visibility: assetKind === "source_recording" ? "private" : assetPublic ? "public" : "private",
        approvedForPublic: assetKind === "source_recording" ? false : assetPublic,
      });
      setAssetTitle("");
      setAssetUrl("");
      setNotice({ type: "success", text: "Episode asset recorded cleanly." });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not attach asset." });
    }
  };

  const handleUploadConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate || !conceptCharId) return;
    setNotice(null);
    try {
      await api.khSessions.adminUploadCharacterConcept(conceptCharId, {
        conceptImageUrl: conceptUrl.trim(),
        note: "Submitted concept awaiting explicit artist approval and likeness consent.",
      });
      setConceptUrl("");
      setNotice({ type: "success", text: "Concept attached and sent to artist review (permission remains off until artist approves)." });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not upload character concept." });
    }
  };

  const selectedEp = episodes.find((e) => e.id === selectedEpId) || null;

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-main pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF1E1E]">
            <Tv className="w-4 h-4" />
            <span>KH Sessions Production Desk</span>
          </div>
          <h3 className="font-['Space_Grotesk'] text-lg font-bold text-theme-main">
            Host Identity, Guest Episodes &amp; Likeness Approvals
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-main text-xs font-semibold text-theme-main hover:bg-theme-elevated cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs flex items-center gap-2 ${
            notice.type === "success"
              ? "border-emerald-500/30 bg-emerald-950/20 text-emerald-200"
              : "border-red-500/30 bg-red-950/20 text-red-200"
          }`}
        >
          {notice.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-theme-muted py-6">Loading KH Sessions operations...</div>
      ) : (
        <div className="space-y-6">
          {/* Host Character Foundation */}
          {hostConfig && (
            <section className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-theme-main">{hostConfig.characterName}</div>
                  <div className="text-[11px] text-theme-muted">
                    {hostConfig.roleLabel} · Status: {hostConfig.approvalStatus.replace(/_/g, " ")}
                  </div>
                </div>
                <span className="text-xs text-theme-muted">
                  Poses: {hostConfig.poses.length} · Expressions: {hostConfig.expressions.length}
                </span>
              </div>
              <p className="text-xs text-theme-muted leading-relaxed">{hostConfig.visualStyleNotes}</p>
              {canMutate && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    value={hostRefUrl}
                    onChange={(e) => setHostRefUrl(e.target.value)}
                    placeholder="Explicit founder reference URL"
                    className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                  />
                  <input
                    value={hostApprovedUrl}
                    onChange={(e) => setHostApprovedUrl(e.target.value)}
                    placeholder="Approved host character URL"
                    className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                  />
                  <input
                    value={hostApprovalNote}
                    onChange={(e) => setHostApprovalNote(e.target.value)}
                    placeholder="Explicit approval note"
                    className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                  />
                  <div className="md:col-span-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveHost(false)}
                      className="px-3 py-1.5 rounded-lg border border-theme-main text-xs font-semibold text-theme-main hover:bg-theme-elevated cursor-pointer"
                    >
                      Save Host Reference
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveHost(true)}
                      className="px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold cursor-pointer hover:opacity-95"
                    >
                      Mark Host Approved
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Episodes & Create Form */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-7 rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
              <div className="text-xs font-semibold text-theme-main">
                Episodes ({episodes.length})
              </div>
              {episodes.length === 0 ? (
                <p className="text-xs text-theme-muted">No KH Sessions episodes created yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {episodes.map((ep) => (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => setSelectedEpId(ep.id)}
                      className={`w-full text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                        selectedEpId === ep.id
                          ? "border-[#FF1E1E]/60 bg-[#FF1E1E]/5"
                          : "border-theme-main bg-theme-elevated hover:border-theme-main/80"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-theme-main">
                          {ep.episodeNumber ? `Ep. ${ep.episodeNumber} · ` : ""}{ep.title}
                        </span>
                        <span className="text-[11px] text-theme-muted">
                          {ep.productionStage.replace(/_/g, " ")} · {ep.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-theme-muted mt-1">
                        {ep.artistName} · Recording: {ep.sourceRecordingStatus.replace(/_/g, " ")} · Artist review: {ep.artistReviewStatus.replace(/_/g, " ")}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {selectedEp && canMutate && (
                <div className="pt-4 border-t border-theme-main space-y-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-[11px] text-theme-muted mb-1">Transition Stage</label>
                      <select
                        value={targetStage}
                        onChange={(e) => setTargetStage(e.target.value)}
                        className="w-full rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                      >
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <input
                      value={stageNote}
                      onChange={(e) => setStageNote(e.target.value)}
                      placeholder="Optional stage note"
                      className="flex-1 min-w-[180px] rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    />
                    <button
                      type="button"
                      onClick={() => void handleTransitionStage()}
                      className="px-3.5 py-2 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Apply Stage
                    </button>
                  </div>

                  <form onSubmit={handleAddAsset} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-theme-main/70">
                    <select
                      value={assetKind}
                      onChange={(e) => setAssetKind(e.target.value as KhSessionAssetKind)}
                      className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    >
                      <option value="source_recording">Source Recording (Always Private)</option>
                      <option value="episode_video">Episode Video</option>
                      <option value="episode_cover">Episode Cover Artwork</option>
                      <option value="short_clip">Short Interview Clip</option>
                      <option value="quote_graphic">Quote Graphic</option>
                      <option value="social_cutdown">Social Cutdown</option>
                      <option value="captions_subtitles">Captions / Subtitles (.vtt)</option>
                    </select>
                    <input
                      value={assetTitle}
                      onChange={(e) => setAssetTitle(e.target.value)}
                      placeholder="Asset label"
                      className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    />
                    <input
                      value={assetUrl}
                      onChange={(e) => setAssetUrl(e.target.value)}
                      placeholder="https:// or /uploads/..."
                      required
                      className="sm:col-span-2 rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    />
                    <label className="flex items-center gap-2 text-xs text-theme-muted">
                      <input
                        type="checkbox"
                        checked={assetKind === "source_recording" ? false : assetPublic}
                        disabled={assetKind === "source_recording"}
                        onChange={(e) => setAssetPublic(e.target.checked)}
                      />
                      <span>Approved for public display</span>
                    </label>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg border border-theme-main text-xs font-semibold text-theme-main hover:bg-theme-elevated cursor-pointer"
                    >
                      Attach Episode Asset
                    </button>
                  </form>
                </div>
              )}
            </section>

            {canMutate && (
              <section className="xl:col-span-5 rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-theme-main">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Invite Artist / Create Episode</span>
                </div>
                <form onSubmit={handleCreateEpisode} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-theme-muted mb-1">
                      Artist Workspace
                    </label>
                    <select
                      value={wsId}
                      onChange={(e) => {
                        setWsId(e.target.value);
                        setEpReleaseId("");
                      }}
                      required
                      className="w-full rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    >
                      <option value="">Select artist workspace...</option>
                      {workspaces.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.artistName || w.name} ({w.releases.length} rel)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={epTitle}
                      onChange={(e) => setEpTitle(e.target.value)}
                      placeholder="Episode title"
                      required
                      className="col-span-2 rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    />
                    <input
                      value={epNumber}
                      onChange={(e) => setEpNumber(e.target.value)}
                      placeholder="Ep #"
                      type="number"
                      className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-theme-muted mb-1">
                      Associated Release (Optional)
                    </label>
                    <select
                      value={epReleaseId}
                      onChange={(e) => setEpReleaseId(e.target.value)}
                      disabled={!wsId}
                      className="w-full rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main disabled:opacity-50"
                    >
                      <option value="">No linked release</option>
                      {(workspaces.find((w) => w.id === wsId)?.releases || []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    value={epDesc}
                    onChange={(e) => setEpDesc(e.target.value)}
                    placeholder="Factual episode description"
                    rows={3}
                    required
                    className="w-full rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                  />
                  <label className="flex items-center gap-2 text-xs text-theme-muted">
                    <input type="checkbox" checked={epUsesHost} onChange={(e) => setEpUsesHost(e.target.checked)} />
                    <span>Features recurring KH Sessions host character</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Episode &amp; Send Invitation
                  </button>
                </form>
              </section>
            )}
          </div>

          {/* Character Approvals & Concept Attachment */}
          <section className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-theme-main">
              <UserCheck className="w-4 h-4 text-[#FF1E1E]" />
              <span>Artist Character References &amp; Likeness Consent ({characters.length})</span>
            </div>
            {characters.length === 0 ? (
              <p className="text-xs text-theme-muted">No artist character references submitted yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {characters.map((ch) => (
                  <div key={ch.id} className="rounded-lg border border-theme-main bg-theme-elevated p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-theme-main">{ch.artistName} — {ch.characterLabel}</span>
                      <span className="text-[11px] text-theme-muted">{ch.status.replace(/_/g, " ")}</span>
                    </div>
                    <div className="text-[11px] text-theme-muted flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        Likeness permission: {ch.likenessPermissionGranted && !ch.likenessRevokedAt ? "Explicitly Granted" : "Not Granted"}
                      </span>
                    </div>
                    <div className="text-[11px] text-theme-muted">
                      References: {ch.referenceImageUrls.length} · Concept: {ch.conceptImageUrl ? "Attached" : "Pending"}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canMutate && characters.length > 0 && (
              <form onSubmit={handleUploadConcept} className="flex flex-wrap gap-2 pt-3 border-t border-theme-main">
                <select
                  value={conceptCharId}
                  onChange={(e) => setConceptCharId(e.target.value)}
                  className="rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                >
                  {characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>{ch.artistName} — {ch.characterLabel}</option>
                  ))}
                </select>
                <input
                  value={conceptUrl}
                  onChange={(e) => setConceptUrl(e.target.value)}
                  placeholder="Proposed concept image URL"
                  required
                  className="flex-1 min-w-[200px] rounded-lg border border-theme-main bg-theme-elevated px-3 py-2 text-xs text-theme-main"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg border border-theme-main text-xs font-semibold text-theme-main hover:bg-theme-elevated cursor-pointer"
                >
                  Send Concept for Approval
                </button>
              </form>
            )}
          </section>

          {/* Honest Media Capability Disclosure */}
          {capabilities && (
            <section className="rounded-xl border border-theme-main bg-theme-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-theme-main">
                <Film className="w-4 h-4 text-[#FF1E1E]" />
                <span>Production Pipeline &amp; External Dependencies</span>
              </div>
              <ul className="space-y-2 text-xs text-theme-muted">
                {capabilities.externalDependencies.map((dep) => (
                  <li key={dep.capability} className="border-b border-theme-main/50 pb-2 last:border-b-0 last:pb-0">
                    <span className="font-semibold text-theme-main">{dep.capability}</span>
                    <span> ({dep.status.replace(/_/g, " ")}) — {dep.detail}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
