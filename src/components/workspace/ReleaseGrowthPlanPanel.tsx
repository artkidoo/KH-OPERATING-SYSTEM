import React, { useEffect, useState } from "react";
import { api } from "../../services/api";
import type { Release, ReleaseGrowthExperiment, ReleaseGrowthPlan } from "../../types";
import {
  TrendingUp,
  Plus,
  FlaskConical,
  Save,
  CheckCircle2,
  Trash2,
} from "lucide-react";

const GROWTH_CHANNELS = [
  "Instagram Reels",
  "TikTok",
  "YouTube Shorts",
  "Spotify Canvas / Marquee",
  "KeedoHub Fan Page",
  "Curator Playlists",
  "Press / Blogs",
  "Live Shows / Listening Party",
];

export function ReleaseGrowthPlanPanel({
  workspaceId,
  release,
  onNotify,
  onSaved,
}: {
  workspaceId: string;
  release: Release;
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onSaved: () => Promise<void> | void;
}) {
  const gp: ReleaseGrowthPlan = release.growthPlan || {};
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);

  const [persona, setPersona] = useState(gp.targetAudiencePersona || "");
  const [primaryGoal, setPrimaryGoal] = useState(gp.primaryGoal || "");
  const [startDate, setStartDate] = useState(gp.campaignStartDate || "");
  const [endDate, setEndDate] = useState(gp.campaignEndDate || "");
  const [themesText, setThemesText] = useState((gp.keyThemes || []).join(", "));
  const [hooksText, setHooksText] = useState((gp.coreHooks || []).join("\n"));
  const [channels, setChannels] = useState<string[]>(gp.channels || []);
  const [budgetNotes, setBudgetNotes] = useState(gp.budgetNotes || "");
  const [outcomeNotes, setOutcomeNotes] = useState(gp.actualOutcomeNotes || "");

  const [streamsEntered, setStreamsEntered] = useState<string>(
    gp.actualReachSummary?.streamsEntered !== undefined ? String(gp.actualReachSummary.streamsEntered) : ""
  );
  const [preSavesEntered, setPreSavesEntered] = useState<string>(
    gp.actualReachSummary?.preSavesEntered !== undefined ? String(gp.actualReachSummary.preSavesEntered) : ""
  );
  const [playlistAddsEntered, setPlaylistAddsEntered] = useState<string>(
    gp.actualReachSummary?.playlistAddsEntered !== undefined
      ? String(gp.actualReachSummary.playlistAddsEntered)
      : ""
  );
  const [sharesEntered, setSharesEntered] = useState<string>(
    gp.actualReachSummary?.sharesEntered !== undefined ? String(gp.actualReachSummary.sharesEntered) : ""
  );

  const [experiments, setExperiments] = useState<ReleaseGrowthExperiment[]>(gp.experiments || []);
  const [expTitle, setExpTitle] = useState("");
  const [expHypothesis, setExpHypothesis] = useState("");
  const [expA, setExpA] = useState("");
  const [expB, setExpB] = useState("");

  useEffect(() => {
    const next = release.growthPlan || {};
    setPersona(next.targetAudiencePersona || "");
    setPrimaryGoal(next.primaryGoal || "");
    setStartDate(next.campaignStartDate || "");
    setEndDate(next.campaignEndDate || "");
    setThemesText((next.keyThemes || []).join(", "));
    setHooksText((next.coreHooks || []).join("\n"));
    setChannels(next.channels || []);
    setBudgetNotes(next.budgetNotes || "");
    setOutcomeNotes(next.actualOutcomeNotes || "");
    setStreamsEntered(
      next.actualReachSummary?.streamsEntered !== undefined
        ? String(next.actualReachSummary.streamsEntered)
        : ""
    );
    setPreSavesEntered(
      next.actualReachSummary?.preSavesEntered !== undefined
        ? String(next.actualReachSummary.preSavesEntered)
        : ""
    );
    setPlaylistAddsEntered(
      next.actualReachSummary?.playlistAddsEntered !== undefined
        ? String(next.actualReachSummary.playlistAddsEntered)
        : ""
    );
    setSharesEntered(
      next.actualReachSummary?.sharesEntered !== undefined
        ? String(next.actualReachSummary.sharesEntered)
        : ""
    );
    setExperiments(next.experiments || []);
  }, [release.id, release.updatedAt]);

  const toggleChannel = (ch: string) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));
  };

  const handleAddExperiment = () => {
    if (!expTitle.trim()) {
      onNotify("Add a short experiment title first.", "info");
      return;
    }
    const nowIso = new Date().toISOString();
    const nextExp: ReleaseGrowthExperiment = {
      id: `exp_${Math.random().toString(36).slice(2, 10)}`,
      title: expTitle.trim(),
      hypothesis: expHypothesis.trim(),
      variantA: expA.trim() || "Hook A",
      variantB: expB.trim() || "Hook B",
      status: "planned",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setExperiments((prev) => [nextExp, ...prev]);
    setExpTitle("");
    setExpHypothesis("");
    setExpA("");
    setExpB("");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const toOptNum = (v: string) => (v.trim() === "" ? undefined : Number(v));
      await api.releases.saveGrowthPlan(workspaceId, release.id, {
        careerGoalId: gp.careerGoalId,
        targetAudiencePersona: persona.trim(),
        primaryGoal: primaryGoal.trim(),
        campaignStartDate: startDate.trim(),
        campaignEndDate: endDate.trim(),
        keyThemes: themesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        coreHooks: hooksText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        channels,
        budgetNotes: budgetNotes.trim(),
        actualOutcomeNotes: outcomeNotes.trim(),
        actualReachSummary: {
          streamsEntered: toOptNum(streamsEntered),
          preSavesEntered: toOptNum(preSavesEntered),
          playlistAddsEntered: toOptNum(playlistAddsEntered),
          sharesEntered: toOptNum(sharesEntered),
          entrySource: "artist_entered",
          updatedAt: new Date().toISOString(),
        },
        experiments,
      });
      await onSaved();
      onNotify("Release growth plan & reach log saved.", "success");
    } catch (err: any) {
      onNotify(err?.message || "Failed to save release growth plan", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <h3 className="text-sm font-bold text-[var(--bento-text)]">
              Release Growth Plan, Reach &amp; A/B Experiments
            </h3>
          </div>
          <p className="text-xs text-[var(--bento-muted)]">
            {gp.primaryGoal
              ? `Goal: ${gp.primaryGoal}`
              : "Set target listener persona, promo hooks, artist-entered reach milestones, and content hook tests."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-1.5 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer"
        >
          {expanded ? "Hide Growth Plan" : "Configure Growth Plan"}
        </button>
      </div>

      {/* Compact Summary Strip (Always visible) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
          <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
            Streams (Artist-Entered)
          </p>
          <p className="text-base font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
            {gp.actualReachSummary?.streamsEntered !== undefined
              ? gp.actualReachSummary.streamsEntered.toLocaleString()
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
          <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
            Pre-Saves (Entered)
          </p>
          <p className="text-base font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
            {gp.actualReachSummary?.preSavesEntered !== undefined
              ? gp.actualReachSummary.preSavesEntered.toLocaleString()
              : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
          <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
            Channels Planned
          </p>
          <p className="text-base font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
            {channels.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-3">
          <p className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
            A/B Experiments
          </p>
          <p className="text-base font-bold text-[var(--bento-text)] tabular-nums mt-0.5">
            {experiments.length}
          </p>
        </div>
      </div>

      {expanded && (
        <div className="space-y-5 pt-3 border-t border-[var(--bento-border)]">
          {/* Strategy & Window */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Primary Growth Goal
              </label>
              <input
                type="text"
                value={primaryGoal}
                onChange={(e) => setPrimaryGoal(e.target.value)}
                placeholder="e.g. Convert 500 email fans & pitch 10 Alté playlists"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Target Listener Persona
              </label>
              <input
                type="text"
                value={persona}
                onChange={(e) => setPersona(e.target.value)}
                placeholder="e.g. Late-night R&B/Afrofusion listeners in Lagos & London"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Campaign Start
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Campaign End
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Key Story Themes (comma-separated)
              </label>
              <input
                type="text"
                value={themesText}
                onChange={(e) => setThemesText(e.target.value)}
                placeholder="e.g. Analog midnight studio, Homecoming story, Acoustic chorus"
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          {/* Channels */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[var(--bento-text)]">
              Selected Reach Channels
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GROWTH_CHANNELS.map((ch) => {
                const active = channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      active
                        ? "border-[var(--accent-color)] bg-[var(--accent-light)] text-[var(--accent-pill-text)]"
                        : "border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-muted)]"
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Core Promo Hooks (one per line)
              </label>
              <textarea
                rows={3}
                value={hooksText}
                onChange={(e) => setHooksText(e.target.value)}
                placeholder={"0:42 Chorus beat switch\nHow we recorded the intro chords"}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[var(--bento-text)] mb-1">
                Budget &amp; Outcome Notes
              </label>
              <textarea
                rows={3}
                value={outcomeNotes}
                onChange={(e) => setOutcomeNotes(e.target.value)}
                placeholder="Track promo spend, press replies, or listening session notes..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
              />
            </div>
          </div>

          {/* Artist-Entered Reach Log */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--bento-text)]">
                Artist-Entered DSP &amp; Reach Log
              </p>
              <span className="text-[10px] font-mono uppercase text-[var(--bento-subtle)]">
                Provenance: Artist-Entered (Manual)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-[var(--bento-muted)] mb-1">
                  Streams
                </label>
                <input
                  type="number"
                  min={0}
                  value={streamsEntered}
                  onChange={(e) => setStreamsEntered(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[var(--bento-muted)] mb-1">
                  Pre-Saves
                </label>
                <input
                  type="number"
                  min={0}
                  value={preSavesEntered}
                  onChange={(e) => setPreSavesEntered(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[var(--bento-muted)] mb-1">
                  Playlist Adds
                </label>
                <input
                  type="number"
                  min={0}
                  value={playlistAddsEntered}
                  onChange={(e) => setPlaylistAddsEntered(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[var(--bento-muted)] mb-1">
                  Shares
                </label>
                <input
                  type="number"
                  min={0}
                  value={sharesEntered}
                  onChange={(e) => setSharesEntered(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* A/B Experiments */}
          <div className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <p className="text-xs font-bold text-[var(--bento-text)]">
                Hook, Visual &amp; Timing A/B Experiments
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Test title (e.g. Chorus vs Verse Hook)"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={expA}
                onChange={(e) => setExpA(e.target.value)}
                placeholder="Variant A"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              />
              <input
                type="text"
                value={expB}
                onChange={(e) => setExpB(e.target.value)}
                placeholder="Variant B"
                className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-1.5 text-xs text-[var(--bento-text)]"
              />
              <button
                type="button"
                onClick={handleAddExperiment}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-light)] px-3 py-1.5 text-xs font-bold text-[var(--accent-pill-text)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Test
              </button>
            </div>

            {experiments.length > 0 && (
              <div className="space-y-2 pt-1">
                {experiments.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-[var(--bento-text)] truncate">{exp.title}</p>
                      <p className="text-[11px] text-[var(--bento-muted)]">
                        A: {exp.variantA} · B: {exp.variantB}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={exp.status}
                        onChange={(e) =>
                          setExperiments((prev) =>
                            prev.map((x) =>
                              x.id === exp.id ? { ...x, status: e.target.value as any } : x
                            )
                          )
                        }
                        className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 py-1 text-[11px] text-[var(--bento-text)]"
                      >
                        <option value="planned">Planned</option>
                        <option value="running">Running</option>
                        <option value="completed">Completed</option>
                      </select>
                      <select
                        value={exp.winner || ""}
                        onChange={(e) =>
                          setExperiments((prev) =>
                            prev.map((x) =>
                              x.id === exp.id
                                ? { ...x, winner: (e.target.value || undefined) as any }
                                : x
                            )
                          )
                        }
                        className="rounded-lg bg-[var(--bento-input)] border border-[var(--bento-border)] px-2 py-1 text-[11px] text-[var(--bento-text)]"
                      >
                        <option value="">No Winner Yet</option>
                        <option value="A">Winner: A</option>
                        <option value="B">Winner: B</option>
                        <option value="inconclusive">Inconclusive</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setExperiments((prev) => prev.filter((x) => x.id !== exp.id))}
                        className="p-1 text-[var(--bento-subtle)] hover:text-rose-500 cursor-pointer"
                        aria-label="Remove experiment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--bento-subtle)]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              All release reach metrics stay clearly labeled as artist-entered.
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="bg-theme-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Growth Plan"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
