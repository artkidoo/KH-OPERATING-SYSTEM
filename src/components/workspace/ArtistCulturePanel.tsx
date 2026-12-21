import React, { useEffect, useState } from "react";
import { ArrowUpRight, CheckCircle2, ShieldCheck, Tv } from "lucide-react";
import { api } from "../../services/api";
import type { KhSessionCharacterRecord } from "../../types";

interface ArtistCulturePanelProps {
  workspaceId: string;
}

export const ArtistCulturePanel: React.FC<ArtistCulturePanelProps> = ({ workspaceId }) => {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [stories, setStories] = useState<any[]>([]);
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [characters, setCharacters] = useState<KhSessionCharacterRecord[]>([]);
  const [refLabel, setRefLabel] = useState("My KH Sessions Character");
  const [refUrl, setRefUrl] = useState("");
  const [refNotes, setRefNotes] = useState("");
  const [consentChecked, setConsentChecked] = useState<Record<string, boolean>>({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.khSessions.getWorkspaceOverview(workspaceId);
      setStories(res.stories || []);
      setEpisodes(res.episodes || []);
      setCharacters(res.characters || []);
    } catch {
      // non-blocking inside home pulse
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (workspaceId) void load();
  }, [workspaceId]);

  const handleRespond = async (episodeId: string, decision: "accept" | "decline") => {
    setNotice(null);
    try {
      await api.khSessions.respondToInvitation(workspaceId, episodeId, { decision });
      setNotice(`Invitation ${decision}ed.`);
      await load();
    } catch (err: any) {
      setNotice(err?.message || "Could not submit invitation response.");
    }
  };

  const handleSubmitRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refUrl.trim()) return;
    setNotice(null);
    try {
      await api.khSessions.submitCharacterReference(workspaceId, {
        characterLabel: refLabel.trim() || "KH Sessions Character",
        referenceImageUrls: [refUrl.trim()],
        referenceNotes: refNotes.trim() || undefined,
      });
      setRefUrl("");
      setRefNotes("");
      setNotice("Reference submitted. Uploading a photo does NOT grant public likeness permission.");
      await load();
    } catch (err: any) {
      setNotice(err?.message || "Could not submit reference image.");
    }
  };

  const handleCharacterDecision = async (
    characterId: string,
    decision: "approve" | "request_revision" | "revoke"
  ) => {
    setNotice(null);
    try {
      await api.khSessions.decideCharacter(workspaceId, characterId, {
        decision,
        likenessPermissionGranted: decision === "approve" ? Boolean(consentChecked[characterId]) : false,
      });
      setNotice(
        decision === "approve"
          ? "Character approved with explicit likeness consent."
          : decision === "revoke"
          ? "Likeness permission revoked."
          : "Revision request sent."
      );
      await load();
    } catch (err: any) {
      setNotice(err?.message || "Could not update character approval.");
    }
  };

  if (loading) return null;

  return (
    <div className="workspace-os-glass p-4 sm:p-5 space-y-4 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bento-border)] pb-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#FF1E1E]">
          <Tv className="w-3.5 h-3.5" />
          <span>KH Culture &amp; KH Sessions</span>
        </div>
        <a
          href="/culture/sessions"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
        >
          <span>Open KH Sessions</span>
          <ArrowUpRight className="w-3 h-3" />
        </a>
      </div>

      {notice && (
        <div className="rounded-lg border border-white/10 bg-[#0C0C0C] px-3 py-2 text-xs text-[#F7F4EE]">
          {notice}
        </div>
      )}

      {stories.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[var(--bento-muted)]">Your Stories &amp; Release Announcements</div>
          {stories.map((st) => (
            <div key={st.id} className="rounded-lg border border-[var(--bento-border)] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--bento-text)] truncate">{st.title}</div>
                <div className="text-[11px] text-[var(--bento-muted)]">
                  {st.pillarLabel} · {st.status === "published" ? "Published" : "Pending editorial review"}
                </div>
              </div>
              {st.status === "published" && (
                <a href={`/journal/${encodeURIComponent(st.slug)}`} className="text-[11px] font-semibold text-[#FF1E1E] shrink-0">
                  Read
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {episodes.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[var(--bento-muted)]">KH Sessions Invitations &amp; Episodes</div>
          {episodes.map((ep) => (
            <div key={ep.id} className="rounded-lg border border-[var(--bento-border)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--bento-text)]">{ep.title}</span>
                <span className="text-[11px] text-[var(--bento-muted)]">{ep.stageLabel}</span>
              </div>
              {ep.productionStage === "invited" && !ep.invitationResponse && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRespond(ep.id, "accept")}
                    className="px-3 py-1 rounded-md bg-[#FF1E1E] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Accept Invitation
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespond(ep.id, "decline")}
                    className="px-3 py-1 rounded-md border border-[var(--bento-border)] text-[11px] font-semibold text-[var(--bento-muted)] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              )}
              {ep.status === "published" && (
                <a href={`/culture/sessions/${encodeURIComponent(ep.slug)}`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF1E1E]">
                  <span>Watch Published Episode</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {characters.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-[var(--bento-muted)]">Your Animated Character &amp; Likeness Permission</div>
          {characters.map((ch) => (
            <div key={ch.id} className="rounded-lg border border-[var(--bento-border)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--bento-text)]">{ch.characterLabel}</span>
                <span className="text-[11px] text-[var(--bento-muted)]">{ch.status.replace(/_/g, " ")}</span>
              </div>
              <div className="text-[11px] text-[var(--bento-muted)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {ch.likenessPermissionGranted && !ch.likenessRevokedAt
                    ? "Likeness permission granted by you"
                    : "Public likeness permission not granted"}
                </span>
              </div>
              {ch.status === "awaiting_approval" && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-start gap-2 text-[11px] text-[var(--bento-muted)]">
                    <input
                      type="checkbox"
                      checked={Boolean(consentChecked[ch.id])}
                      onChange={(e) => setConsentChecked((prev) => ({ ...prev, [ch.id]: e.target.checked }))}
                    />
                    <span>I explicitly approve this character representation and grant permission for public KH Sessions episode use.</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCharacterDecision(ch.id, "approve")}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#FF1E1E] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Approve Character</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCharacterDecision(ch.id, "request_revision")}
                      className="px-3 py-1 rounded-md border border-[var(--bento-border)] text-[11px] font-semibold text-[var(--bento-muted)] cursor-pointer"
                    >
                      Request Changes
                    </button>
                  </div>
                </div>
              )}
              {ch.likenessPermissionGranted && !ch.likenessRevokedAt && (
                <button
                  type="button"
                  onClick={() => void handleCharacterDecision(ch.id, "revoke")}
                  className="text-[11px] font-semibold text-red-400 hover:underline cursor-pointer"
                >
                  Revoke Likeness Permission
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Optional Reference Submission */}
      <form onSubmit={handleSubmitRef} className="pt-3 border-t border-[var(--bento-border)] space-y-2">
        <div className="text-[11px] font-semibold text-[var(--bento-text)]">
          Submit KH Sessions Character Reference
        </div>
        <p className="text-[11px] text-[var(--bento-muted)]">
          Uploading a reference photo does not grant permission for public use. You will review and explicitly approve any proposed character before publication.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            value={refLabel}
            onChange={(e) => setRefLabel(e.target.value)}
            placeholder="Character label"
            className="rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
          />
          <input
            value={refUrl}
            onChange={(e) => setRefUrl(e.target.value)}
            placeholder="Reference photo URL (https://...)"
            className="sm:col-span-2 rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={refNotes}
            onChange={(e) => setRefNotes(e.target.value)}
            placeholder="Notes (optional wardrobe or styling details)"
            className="flex-1 min-w-[180px] rounded-lg border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-1.5 text-xs text-[var(--bento-text)]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-[#FF1E1E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Submit Reference
          </button>
        </div>
      </form>
    </div>
  );
};
