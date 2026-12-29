import React, { useState } from "react";
import { ActiveTab } from "../../types";
import { usePublicBrandContact } from "../../hooks/usePublicBrandContact";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Mail,
  MapPin,
  PhoneCall,
  Send,
  Sparkles,
} from "lucide-react";
import { PageTitleBar, VectorArtwork } from "./PageVectorHero";

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const ContactPage: React.FC<PageProps> = ({ openBriefModal }) => {
  const publicContact = usePublicBrandContact();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("Artist Workspace Setup");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !message) return;
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
      setName("");
      setEmail("");
      setMessage("");
    }, 900);
  };

  return (
    <div className="space-y-8 sm:space-y-10 py-3 sm:py-6 animate-fade-in text-left max-w-5xl mx-auto">
      <PageTitleBar
        kicker="Studio Contact · Direct Dispatch"
        title={
          <>
            Let&apos;s make your next release{" "}
            <span className="text-theme-accent">intentional.</span>
          </>
        }
        description="Send a direct message, start a project brief, or connect on WhatsApp—our studio producers respond within 24 hours."
      />

      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr] items-start">
        {/* Direct Dispatch Form */}
        <section className="workspace-os-glass p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--bento-border)] pb-3.5 mb-5">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-theme-accent">
                Direct Dispatch
              </div>
              <h2 className="font-['Space_Grotesk'] text-lg sm:text-xl font-bold text-[var(--bento-text)]">
                Send a message to the studio
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[var(--bento-muted)] inline-flex items-center gap-1.5 tabular-nums">
              <Clock3 className="h-3.5 w-3.5 text-theme-accent" /> &lt; 24h reply
            </span>
          </div>

          {isSubmitted ? (
            <div className="workspace-os-panel border-emerald-500/30 p-6 animate-fade-in space-y-3">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h3 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                Dispatch received.
              </h3>
              <p className="text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                A KeedoHub producer will review your inquiry and reply within 12–24 hours.
              </p>
              <button
                type="button"
                onClick={() => setIsSubmitted(false)}
                className="text-xs font-bold text-theme-accent hover:underline underline-offset-4 cursor-pointer"
              >
                Send another message →
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 block">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Your name
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tunde Adeyemi"
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                    Email address
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Inquiry topic
                </span>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                >
                  <option value="Artist Workspace Setup">Artist Workspace Setup</option>
                  <option value="Cover Artwork Commission">Cover Artwork Commission</option>
                  <option value="Partnership & Press">Partnership &amp; Press</option>
                  <option value="Technical Support">Technical Support</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--bento-muted)]">
                  Message
                </span>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your release, visual direction goals, or question..."
                  className="w-full resize-none rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-theme-accent text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  {isSubmitting ? "Sending..." : "Send message"}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Direct Channels & Quick Brief */}
        <aside className="space-y-4">
          <div className="workspace-os-glass p-4 flex items-center justify-center">
            <VectorArtwork kind="contact" className="w-full max-w-[230px] h-auto select-none" />
          </div>

          <div className="workspace-os-glass p-5 sm:p-6">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-theme-accent">
              Studio Channels
            </div>
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)] mt-1 mb-4">
              Direct lines
            </h2>

            <div className="space-y-2.5">
              {publicContact.officialEmail ? (
                <a
                  href={`mailto:${publicContact.officialEmail}`}
                  className="workspace-os-panel group flex items-center gap-3 p-3.5 transition-colors hover:border-[var(--accent-border)]"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-light)] border border-[var(--accent-border)] text-theme-accent">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--bento-text)] group-hover:text-theme-accent">
                      Email
                    </div>
                    <div className="text-[11px] text-[var(--bento-muted)] truncate">
                      {publicContact.officialEmail}
                    </div>
                  </div>
                </a>
              ) : (
                <div className="workspace-os-panel flex items-center gap-3 p-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-500">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--bento-text)]">
                      Studio Email Desk
                    </div>
                    <div className="text-[11px] text-[var(--bento-muted)]">
                      Pending owner verification — use direct dispatch form or WhatsApp
                    </div>
                  </div>
                </div>
              )}

              <a
                href={publicContact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="workspace-os-panel group flex items-center gap-3 p-3.5 transition-colors hover:border-emerald-500/40"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-500">
                  <PhoneCall className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--bento-text)] group-hover:text-emerald-500">
                    WhatsApp hotline
                  </div>
                  <div className="text-[11px] text-[var(--bento-muted)] truncate tabular-nums">
                    {publicContact.whatsappNumber}
                  </div>
                </div>
              </a>

              <div className="workspace-os-panel flex items-center gap-3 p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/25 text-blue-500">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--bento-text)]">Location</div>
                  <div className="text-[11px] text-[var(--bento-muted)] truncate">
                    {publicContact.location}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="workspace-os-stage bg-bento-grid p-5 sm:p-6 text-left space-y-3">
            <Sparkles className="h-5 w-5 text-theme-accent" />
            <div>
              <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
                Need a project brief?
              </h2>
              <p className="mt-1 text-xs text-[var(--bento-muted)] leading-relaxed">
                Launch an interactive brief to lock in creative scope and studio timeline in minutes.
              </p>
            </div>
            <button
              type="button"
              onClick={openBriefModal}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-theme-accent text-white px-4 py-2.5 text-xs font-bold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              Launch brief <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ContactPage;
