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
      {/* Editorial Hero */}
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>Studio Contact</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Direct Dispatch</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Let&apos;s make your next move <span className="text-theme-accent">intentional.</span>
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                Send a direct dispatch or start a project brief. Our studio producers respond within 24 hours.
              </p>
            </div>
          </div>

          {/* Transparent Animated Vector Contact Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-transparent text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between items-center relative overflow-hidden min-h-[300px]">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 font-mono text-[10px] text-[var(--bento-muted)] uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-red-500 kh-green-blink" />
              <span>Studio Communications · Secure Dispatch</span>
            </div>

            <div className="w-full max-w-[260px] aspect-square flex items-center justify-center relative my-auto">
              <svg viewBox="0 0 240 240" fill="none" className="w-full h-full drop-shadow-xl" aria-label="Animated Contact Radar Vector">
                <circle cx="120" cy="120" r="85" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
                <circle cx="120" cy="120" r="60" stroke="rgba(255,30,30,0.25)" strokeWidth="1.2" className="kh-vec-orbit" style={{ animationDuration: "14s" }} />
                <rect x="80" y="90" width="80" height="60" rx="10" fill="rgba(24,24,27,0.9)" stroke="#FF1E1E" strokeWidth="2" className="kh-vec-layer-pulse" />
                <path d="M80 100 L120 125 L160 100" stroke="rgba(255,255,255,0.7)" strokeWidth="2" strokeLinecap="round" />
                <circle cx="120" cy="120" r="8" fill="#FF1E1E" className="kh-vec-orbit" style={{ animationDuration: "6s" }} />
              </svg>
            </div>

            <div className="w-full pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
              <span>Secure Dispatch Node</span>
              <span className="text-[var(--bento-text)] font-bold">Transparent Vector</span>
            </div>
          </div>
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
