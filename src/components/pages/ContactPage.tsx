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

interface PageProps {
  onNavigateTab: (tab: ActiveTab) => void;
  openBriefModal: () => void;
}

export const ContactPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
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
      {/* Concise Page Hero */}
      <section className="relative overflow-hidden rounded-3xl bento-card border border-[var(--bento-border)] p-6 sm:p-8 bg-gradient-to-b from-[var(--bento-card)] to-[var(--bento-bg)]">
        <div className="max-w-2xl space-y-3">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
            <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
            <span>Studio Contact</span>
          </div>
          <h1 className="font-['Space_Grotesk'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--bento-text)]">
            Let’s make your next move <span className="text-theme-accent">intentional.</span>
          </h1>
          <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed">
            Send a direct dispatch or start a project brief. We reply within 24 hours.
          </p>
        </div>
      </section>

      {/* Main Content Grid: Form + Direct Channels */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        {/* Contact Form */}
        <section className="bento-card rounded-3xl border border-[var(--bento-border)] p-6 sm:p-8">
          <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] mb-6">
            Send a direct message
          </h2>

          {isSubmitted ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-emerald-300 animate-fade-in">
              <CheckCircle2 className="mb-3 h-6 w-6" />
              <h3 className="font-['Space_Grotesk'] text-lg font-bold">Dispatch received.</h3>
              <p className="mt-1 text-xs sm:text-sm text-[var(--bento-muted)] leading-relaxed">
                A KeedoHub producer will reply to your email within 12–24 hours.
              </p>
              <button
                onClick={() => setIsSubmitted(false)}
                className="mt-4 text-xs font-bold underline underline-offset-4 hover:text-[var(--bento-text)] cursor-pointer"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)]">Your name</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tunde Adeyemi"
                    className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)]">Email address</span>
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
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)]">Inquiry topic</span>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                >
                  <option value="Artist Workspace Setup">Artist Workspace Setup</option>
                  <option value="Brand Workspace Setup">Brand Workspace Setup</option>
                  <option value="Cover Artwork Commission">Cover Artwork Commission</option>
                  <option value="Partnership & Press">Partnership & Press</option>
                  <option value="Technical Support">Technical Support</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--bento-text)]">Message</span>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your release, project goals or question..."
                  className="w-full resize-none rounded-xl border border-[var(--bento-border)] bg-[var(--bento-input)] px-3.5 py-2.5 text-sm text-[var(--bento-text)] focus:border-[var(--accent-color)] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-sm font-bold text-white shadow-md transition-transform hover:scale-[1.02] disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {isSubmitting ? "Sending..." : "Send message"}
                </button>
                <span className="text-xs font-mono text-[var(--bento-muted)] flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5" /> &lt; 24h reply
                </span>
              </div>
            </form>
          )}
        </section>

        {/* Direct Channels & Quick Actions Sidebar */}
        <aside className="space-y-4">
          <div className="bento-card rounded-3xl border border-[var(--bento-border)] p-6">
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)] mb-4">
              Direct channels
            </h2>
            <div className="space-y-3">
              {publicContact.officialEmail ? (
                <a
                  href={`mailto:${publicContact.officialEmail}`}
                  className="group flex items-center gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 transition-colors hover:border-[var(--accent-border)]"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--bento-text)] group-hover:text-theme-accent">Email</div>
                    <div className="text-[11px] text-[var(--bento-muted)] truncate">{publicContact.officialEmail}</div>
                  </div>
                </a>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--bento-text)]">Studio Email Desk</div>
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
                className="group flex items-center gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5 transition-colors hover:border-emerald-500/40"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                  <PhoneCall className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--bento-text)] group-hover:text-emerald-400">WhatsApp hotline</div>
                  <div className="text-[11px] text-[var(--bento-muted)] truncate">{publicContact.whatsappNumber}</div>
                </div>
              </a>

              <div className="flex items-center gap-3 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--bento-text)]">Location</div>
                  <div className="text-[11px] text-[var(--bento-muted)] truncate">{publicContact.location}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-6 text-left">
            <Sparkles className="mb-3 h-5 w-5 text-theme-accent" />
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--bento-text)]">
              Need a project brief?
            </h2>
            <p className="mt-1 text-xs text-[var(--bento-muted)] leading-relaxed">
              Launch an interactive brief to get clear creative scope in minutes.
            </p>
            <button
              onClick={openBriefModal}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white transition-transform hover:scale-[1.02] cursor-pointer"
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
