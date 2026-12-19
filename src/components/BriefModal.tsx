import React, { useState } from "react";
import { X, Send, ShieldCheck, Music2, CalendarClock, Sparkles, Copy, Check } from "lucide-react";
import { usePublicBrandContact } from "../hooks/usePublicBrandContact";

interface BriefModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (msg: string, type?: "success" | "info" | "error") => void;
  initialProjectType?: "artist";
}

const PROJECT_OPTIONS = {
  artist: [
    "Cover Artwork & Release Visuals",
    "DSP Canvas & Lyric Visualizers",
    "Artist Identity & Press EPK",
  ],
  promotion: [
    "30-Day Post-Release Content Pack",
    "Pre-Save & Launch Countdown Kit",
    "Show, Tour & Opportunity Press Pack",
  ],
  other: [
    "Motion Graphics & Animated Cover",
    "Artist Link Hub & Digital Press Kit",
    "Custom Creative Production Brief",
  ],
} as const;

const PROJECT_LABELS = {
  artist: "Release & Artwork",
  promotion: "Content & Rollout",
  other: "Custom Artist Studio",
} as const;

export const BriefModal: React.FC<BriefModalProps> = ({
  isOpen,
  onClose,
  onNotify,
  initialProjectType: _initialProjectType = "artist",
}) => {
  const publicContact = usePublicBrandContact();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [projectType, setProjectType] = useState<"artist" | "promotion" | "other">("artist");
  const [service, setService] = useState<string>(PROJECT_OPTIONS.artist[0]);
  const [budget, setBudget] = useState("₦30,000 - ₦80,000 ($40 - $100)");
  const [timeline, setTimeline] = useState("Flexible");
  const [details, setDetails] = useState("");
  const [readyBrief, setReadyBrief] = useState<{ message: string; whatsappUrl: string } | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    setProjectType("artist");
    setService(PROJECT_OPTIONS.artist[0]);
    setReadyBrief(null);
    setCopiedBrief(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const projectOptions = PROJECT_OPTIONS;
  const projectLabels = PROJECT_LABELS;

  const handleProjectTypeChange = (type: "artist" | "promotion" | "other") => {
    setProjectType(type);
    setService(projectOptions[type][0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !contact) {
      onNotify("Please fill in your name and contact details.", "info");
      return;
    }

    const message = `🚀 *NEW ARTIST CREATIVE BRIEF — KEEDOHUB*

*Artist Name / Project:* ${name}
*Contact:* ${contact}
*Creative Track:* ${projectLabels[projectType]}
*Requested Deliverable:* ${service}
*Budget Tier:* ${budget}
*Target Timeline:* ${timeline}

*Release Details, Links & Vision:*
${details || "Standard high-priority artist production request."}

— Sent via Keedohub Artist OS Brief Portal`;

    const whatsappUrl = `${publicContact.whatsappHref}?text=${encodeURIComponent(message)}`;
    setReadyBrief({ message, whatsappUrl });
    onNotify(
      "Your brief is ready. Open WhatsApp below or copy it to send to KeedoHub.",
      "success"
    );
  };

  const handleCopyBrief = async () => {
    if (!readyBrief) return;
    try {
      await navigator.clipboard.writeText(readyBrief.message);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
      onNotify("Brief copied to clipboard.", "success");
    } catch {
      onNotify("Clipboard copy unavailable in this browser.", "error");
    }
  };

  return (
    <div
      id="brief-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="brief-modal-container"
        className="relative w-full max-w-xl rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150 text-left"
        role="dialog"
        aria-modal="true"
        aria-labelledby="brief-modal-title"
        onClick={(e) => e.stopPropagation()}
      >

        {/* OS Window Chrome */}
        <div className="relative z-10 px-5 sm:px-6 pt-3.5 pb-2 border-b border-[var(--bento-border)] flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--bento-muted)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-color)] shrink-0" />
            <span className="truncate font-bold text-[var(--bento-text)]">
              keedohub.os / brief-portal
            </span>
          </div>
          <button
            id="close-brief-modal-btn"
            onClick={onClose}
            aria-label="Close project brief"
            className="p-1 rounded-lg hover:bg-[var(--bento-elevated)] text-[var(--bento-muted)] hover:text-[var(--bento-text)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Header */}
        <div className="relative z-10 px-5 sm:px-6 py-4 border-b border-[var(--bento-border)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
              Creative Request · Studio Follow-Up
            </div>
            <h2
              id="brief-modal-title"
              className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)] mt-0.5"
            >
              Tell us what you need
            </h2>
          </div>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="relative z-10 p-5 sm:p-6 overflow-y-auto space-y-4 text-xs"
        >
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
              Your Name / Artist Name *
            </label>
            <input
              id="brief-input-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. KAYDO or Luna Vance"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-2">
              What release stage are you preparing for?
            </label>
            <div className="workspace-os-panel grid grid-cols-3 gap-1 p-1">
              {(
                [
                  ["artist", Music2, "Release & Art"],
                  ["promotion", CalendarClock, "Promo Rollout"],
                  ["other", Sparkles, "Custom"],
                ] as const
              ).map(([type, Icon, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleProjectTypeChange(type)}
                  className={`flex min-h-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[10px] font-semibold transition-all cursor-pointer sm:px-2 sm:text-xs ${
                    projectType === type
                      ? "bg-theme-accent font-bold shadow-sm"
                      : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] workspace-os-row"
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                Email / WhatsApp *
              </label>
              <input
                id="brief-input-contact"
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="email@test.com or +234..."
                className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium focus:outline-none focus:border-[var(--accent-color)]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                Required Studio
              </label>
              <select
                id="brief-select-service"
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
              >
                {projectOptions[projectType].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                Estimated Budget
              </label>
              <select
                id="brief-select-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
              >
                <option value="₦30,000 - ₦80,000 ($40 - $100)">₦30k - ₦80k ($40 - $100)</option>
                <option value="₦80,000 - ₦250,000 ($100 - $350)">₦80k - ₦250k ($100 - $350)</option>
                <option value="₦250,000 - ₦800,000 ($350 - $1k)">₦250k - ₦800k ($350 - $1k)</option>
                <option value="₦1M+ ($1.5k+ Enterprise)">₦1M+ ($1.5k+ Enterprise)</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
                Timeline
              </label>
              <select
                id="brief-select-timeline"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                className="w-full px-3 sm:px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium cursor-pointer focus:outline-none focus:border-[var(--accent-color)]"
              >
                <option value="24-48 Hours (subject to confirmation)">
                  24-48 Hours (subject to confirmation)
                </option>
                <option value="1 Week">1 Week</option>
                <option value="2-3 Weeks">2-3 Weeks</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)] mb-1.5">
              Release Details, Song Links &amp; Promotion Goals
            </label>
            <textarea
              id="brief-textarea-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Tell us about your song, release date, reference links, or promo goals..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] text-[var(--bento-text)] font-medium focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {readyBrief ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <a
                  href={readyBrief.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onClose()}
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-3 text-center text-xs sm:text-sm font-['Space_Grotesk'] font-bold tracking-wide text-white shadow-lg transition-opacity hover:opacity-95"
                >
                  <Send className="h-4 w-4 shrink-0" />
                  <span>Open WhatsApp ({publicContact.whatsappNumber})</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-3 text-xs font-bold text-[var(--bento-text)] cursor-pointer hover:border-[var(--accent-border)]"
                >
                  {copiedBrief ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedBrief ? "Copied" : "Copy Brief"}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setReadyBrief(null)}
                className="w-full text-[11px] font-semibold text-[var(--bento-muted)] hover:text-[var(--bento-text)] cursor-pointer"
              >
                Edit Brief Details
              </button>
            </div>
          ) : (
            <div className="pt-1">
              <button
                id="brief-submit-btn"
                type="submit"
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-3 text-center text-xs sm:text-sm font-['Space_Grotesk'] font-bold tracking-wide shadow-lg transition-opacity hover:opacity-95 cursor-pointer"
              >
                <Send className="h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  Prepare Brief for WhatsApp{" "}
                  <span className="whitespace-nowrap">({publicContact.whatsappNumber})</span>
                </span>
              </button>
            </div>
          )}

          <div className="text-[10px] font-mono text-[var(--bento-muted)] text-center flex items-center justify-center gap-1.5 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Review your brief in WhatsApp, then send it to start the conversation.</span>
          </div>
        </form>
      </div>
    </div>
  );
};
