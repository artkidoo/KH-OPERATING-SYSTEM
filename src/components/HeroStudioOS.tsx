import React, { useState } from "react";
import { ActiveTab } from "../types";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { 
  ArrowRight, 
  Check,
  Music2,
  Building2,
  Send,
} from "lucide-react";

interface HeroStudioOSProps {
  setActiveTab: (tab: ActiveTab, section?: string) => void;
  openBriefModal: (identity: "artist" | "brand") => void;
  openSignup: (identity: "artist" | "brand", destination?: "membership") => void;
}

export const HeroStudioOS: React.FC<HeroStudioOSProps> = ({
  setActiveTab,
  openBriefModal,
  openSignup,
}) => {
  const { currentThemeConfig } = useTheme();
  const { user, workspaces, activeWorkspace, switchWorkspace } = useAuth();
  const [activeRole, setActiveRole] = useState<'artist' | 'brand'>('artist');

  const roleConfigs = {
    artist: {
      tag: "FOR ARTISTS",
      title: "Creative support for every release and career move.",
      description: "Find curated release resources and request professional artwork, promotional visuals, artist identity and press materials—all organized around your music and career.",
    },
    brand: {
      tag: "FOR BUSINESSES",
      title: "Keep your business looking ready to grow.",
      description: "Build a consistent brand identity, prepare everyday business documents and marketing materials, and request promotional creative that fits your industry.",
    }
  };

  const handleOpenWorkspace = (identity: "artist" | "brand") => {
    if (!user) {
      openSignup(identity);
      return;
    }
    const targetWs = workspaces.find((w) => w.identityType === identity);
    if (!targetWs && activeWorkspace && activeWorkspace.identityType !== identity) {
      openBriefModal(identity);
      return;
    }
    if (targetWs) {
      switchWorkspace(targetWs.id);
    }
    setActiveTab("command-center");
  };

  const handleEnterWorkspace = () => handleOpenWorkspace(activeRole);

  const currentRole = roleConfigs[activeRole];
  const workspaceForRole = workspaces.some((workspace) => workspace.identityType === activeRole);
  const primaryCtaText = !user
    ? `Create a ${activeRole === "artist" ? "artist" : "business"} workspace`
    : workspaceForRole
      ? `Open your ${activeRole === "artist" ? "artist" : "business"} workspace`
      : `Discuss ${activeRole === "artist" ? "artist" : "business"} creative support`;

  return (
    <div className="relative overflow-hidden pt-2 sm:pt-4 pb-8 sm:pb-12">
      {/* Background radial glows and cyber grid */}
      <div className="absolute inset-0 bg-bento-grid opacity-40 pointer-events-none"></div>
      <div 
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] sm:w-[600px] h-[350px] sm:h-[600px] rounded-full blur-[100px] sm:blur-[140px] pointer-events-none opacity-20"
        style={{ backgroundColor: currentThemeConfig.primaryColor }}
      ></div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-10 space-y-5 sm:space-y-8">
        {/* Positioning Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3.5 px-3 sm:px-5 rounded-xl sm:rounded-2xl bg-[var(--bento-card)] border border-[var(--bento-border)] shadow-sm backdrop-blur-md">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono text-[var(--bento-text)]">
            <span className="w-2 h-2 rounded-full bg-red-500"></span>
            <span className="text-[var(--bento-muted)] font-semibold uppercase tracking-wider">KEEDOHUB</span>
            <span className="text-[var(--bento-text)] font-bold">Creative infrastructure for artists and businesses</span>
          </div>

          <span className="text-[10px] sm:text-[11px] font-mono text-[var(--bento-muted)]">Curated resources · Managed creative production</span>
        </div>

        {/* Hero Bento Matrix Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
          {/* Main Left Bento Card: Mission & Interactive Role Engine (7 cols) */}
          <div className="lg:col-span-7 bento-card p-4 sm:p-7 flex flex-col justify-between space-y-4 sm:space-y-6 text-left relative overflow-hidden">
            {/* Ambient Bento glow */}
            <div 
              className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl to-transparent pointer-events-none rounded-tr-3xl opacity-15"
              style={{ backgroundImage: `linear-gradient(to bottom left, ${currentThemeConfig.primaryColor}, transparent)` }}
            ></div>

            <div className="space-y-4 sm:space-y-5 relative z-10">
              {/* Identity Role Badges (Artist & Brand OS) */}
              <div className="flex items-center gap-1.5 p-1 sm:p-1.5 rounded-xl sm:rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)]">
                {(['artist', 'brand'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={activeRole === r}
                    aria-controls="homepage-visitor-path"
                    onClick={() => setActiveRole(r)}
                    className={`flex-1 px-3 sm:px-4 py-2 rounded-lg sm:rounded-xl text-xs font-mono font-semibold transition-all cursor-pointer uppercase text-center truncate ${
                      activeRole === r
                        ? "bg-theme-accent font-bold text-white shadow-sm"
                        : "text-[var(--bento-muted)] hover:text-[var(--bento-text)] hover:bg-[var(--bento-card)]"
                    }`}
                  >
                    {r === 'artist' ? 'For Artists' : 'For Businesses'}
                  </button>
                ))}
              </div>

              {/* Main Headline */}
              <div className="space-y-2 sm:space-y-3">
                <div className="bento-pill text-[10px] sm:text-xs">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: currentThemeConfig.primaryColor }}></span>
                  <span>{currentRole.tag}</span>
                </div>
                <h1 className="font-['Space_Grotesk'] text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.15]">
                  {currentRole.title}
                </h1>
                <p className="text-xs sm:text-sm md:text-base text-[var(--bento-muted)] max-w-xl leading-relaxed">
                  {currentRole.description}
                </p>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-row items-center gap-2 sm:gap-2.5 pt-1">
                <button
                  id="hero-primary-cta-btn"
                  onClick={handleEnterWorkspace}
                  className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 sm:px-4.5 py-2 sm:py-2.5 rounded-xl bg-theme-accent font-bold text-xs font-['Space_Grotesk'] text-white shadow-md transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer border border-[var(--accent-border)]"
                >
                  <span className="truncate">{primaryCtaText}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  id="hero-request-brief-btn"
                  onClick={() => openBriefModal(activeRole)}
                  className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[var(--bento-elevated)] hover:bg-[var(--bento-border)] text-[var(--bento-text)] font-semibold text-xs border border-[var(--bento-border)] transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                >
                  <span className="truncate">Request a brief</span>
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2 border-t border-[var(--bento-border)] pt-4 text-xs leading-relaxed text-[var(--bento-muted)] relative z-10">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pill-text)]" />
              <span>One place to find relevant resources, request expert creative work, and keep project files and feedback together.</span>
            </div>
          </div>

          {/* Right Column: Open laptop showing the active creative workspace */}
          <div className="lg:col-span-5 flex items-center justify-center relative overflow-hidden px-1 sm:px-4 py-4 sm:py-7">
            <div className="w-full max-w-lg">
              <div className="relative mx-auto w-[92%]">
                <div className="relative rounded-t-[14px] sm:rounded-t-[20px] border-[5px] sm:border-[7px] border-zinc-700 bg-zinc-950 p-1.5 sm:p-2 shadow-2xl">
                  <div className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-zinc-600"></div>
                  <div className="aspect-[16/10] overflow-hidden rounded-[5px] sm:rounded-[8px] bg-[#111116]">
                    <div className="flex h-full text-left">
                      <aside className="hidden sm:flex w-[24%] flex-col justify-between border-r border-white/10 bg-[#19191f] p-2.5">
                        <div><div className="mb-4 flex items-center gap-1.5 text-[8px] font-bold text-white"><span className="h-2 w-2 rounded-sm bg-red-500"></span>KEEDOHUB</div><div className="space-y-2 text-[7px] font-mono text-zinc-500"><div className="text-zinc-200">Workspace</div><div>Assets</div><div>Guidelines</div><div>Timeline</div></div></div>
                        <div className="text-[7px] font-mono text-zinc-500">PROJECT FILES</div>
                      </aside>
                      <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2"><div><div className="text-[7px] font-mono uppercase tracking-widest text-red-400">A TYPICAL PROJECT</div><div className="mt-0.5 truncate text-[11px] sm:text-sm font-bold text-white">{activeRole === "artist" ? "Release creative support" : "Business creative support"}</div></div><span className="rounded border border-white/10 px-1.5 py-1 text-[6px] font-mono text-zinc-400">ILLUSTRATIVE</span></div>
                        <div className="grid min-h-0 flex-1 grid-cols-[1.4fr_1fr] gap-2.5 pt-3">
                          <div className="relative overflow-hidden rounded-md border border-white/10 bg-gradient-to-br from-red-950 via-zinc-900 to-black p-2.5"><div className="absolute -right-5 -top-5 h-24 w-24 rounded-full border-[12px] border-red-500/20"></div><div className="relative flex h-full flex-col justify-between"><span className="w-fit rounded bg-black/60 px-1 py-0.5 text-[6px] font-mono uppercase tracking-wider text-zinc-300">CREATIVE DIRECTION</span><div><div className="text-[7px] font-mono uppercase tracking-widest text-red-300">{activeRole === "artist" ? "ARTIST RELEASE" : "BUSINESS IDENTITY"}</div><div className="mt-1 text-base sm:text-xl font-bold leading-none text-white">{activeRole === "artist" ? <>ARTWORK<br />& PRESS</> : <>IDENTITY<br />& PROMOTION</>}</div></div></div></div>
                          <div className="space-y-2"><div className="rounded-md border border-white/10 bg-white/[0.04] p-2 text-[7px] font-mono text-zinc-400"><div className="mb-1 text-zinc-200">HOW SUPPORT WORKS</div><div className="space-y-1"><div>01 · Share your brief</div><div>02 · Confirm direction</div><div>03 · Review the work</div><div>04 · Keep approved files</div></div></div></div>
                        </div>
                        <div className="mt-2 text-[7px] font-mono text-zinc-500">Resources, managed requests and approved project files</div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="h-1.5 bg-zinc-800 shadow-inner"></div>
                <div className="relative -mx-[7%] h-14 sm:h-20 rounded-b-[8px] sm:rounded-b-[14px] bg-gradient-to-b from-zinc-600 to-zinc-800 px-[13%] pt-2 shadow-2xl [clip-path:polygon(5%_0,95%_0,100%_100%,0_100%)]"><div className="grid grid-cols-12 gap-0.5 sm:gap-1">{Array.from({ length: 48 }).map((_, index) => <span key={index} className="h-1.5 sm:h-2 rounded-[2px] bg-zinc-950/70"></span>)}</div><div className="mx-auto mt-2 h-4 w-16 sm:h-6 sm:w-24 rounded border border-zinc-500/60 bg-zinc-700/50"></div></div>
              </div>
            </div>
          </div>
        </div>

        <div id="homepage-visitor-path" className="space-y-5 sm:space-y-8">
          <section className="grid gap-3 sm:gap-5 lg:grid-cols-2">
            <article id="artists" className="bento-card scroll-mt-28 p-5 text-left sm:p-7">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400"><Music2 className="h-5 w-5" /></span>
                <div><p className="font-mono text-[10px] font-bold uppercase tracking-wider text-red-400">For artists</p><h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-2xl">Make every release feel considered.</h2></div>
              </div>
              <p className="mb-4 max-w-xl text-sm leading-relaxed text-[var(--bento-muted)]">Get the creative support around the music—not just a file from a one-off transaction. Use artist resources, shape your release identity, and request work that stays organized with your projects.</p>
              <ul className="grid gap-2 text-xs text-[var(--bento-text)] sm:grid-cols-2">
                {["Release and cover artwork", "Promotional and social visuals", "Artist identity and press materials", "Release resources and project files"].map((item) => <li key={item} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />{item}</li>)}
              </ul>
              <button onClick={() => handleOpenWorkspace("artist")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-theme-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]">
                Create an artist workspace <ArrowRight className="h-4 w-4" />
              </button>
            </article>

            <article id="businesses" className="bento-card scroll-mt-28 p-5 text-left sm:p-7">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400"><Building2 className="h-5 w-5" /></span>
                <div><p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-400">For businesses</p><h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-2xl">Show up consistently, at every stage.</h2></div>
              </div>
              <p className="mb-4 max-w-xl text-sm leading-relaxed text-[var(--bento-muted)]">Bring your brand foundations and everyday creative needs into one working relationship. Find relevant business resources, request design support, and keep approved materials and projects together.</p>
              <ul className="grid gap-2 text-xs text-[var(--bento-text)] sm:grid-cols-2">
                {["Brand identity and guidelines", "Marketing and promotional materials", "Menus, packaging and business documents", "Industry-relevant creative resources"].map((item) => <li key={item} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />{item}</li>)}
              </ul>
              <button onClick={() => handleOpenWorkspace("brand")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]">
                Create a business workspace <ArrowRight className="h-4 w-4" />
              </button>
            </article>
          </section>

          <section id="how-it-works" className="scroll-mt-28 rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 text-left sm:p-7">
            <div className="max-w-2xl">
              <p className="bento-pill mb-2 text-[10px]">A CLEARER WAY TO GET CREATIVE WORK DONE</p>
              <h2 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-3xl">From a real need to work you can keep using.</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bento-muted)]">Unlike downloading a mismatched template or coordinating disconnected freelancers, KeedoHub connects relevant resources, managed creative requests and your project workspace.</p>
            </div>
            <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["01", "Choose your path", "Create an artist or business workspace to organize your needs."],
                ["02", "Find or brief", "Use available resources, or describe the creative work you need."],
                ["03", "Work with KeedoHub", "For a managed request, the team reviews your brief and confirms the next steps."],
                ["04", "Review and organize", "Follow project updates and keep approved deliverables with your workspace."],
              ].map(([number, title, description]) => <li key={number} className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-4">
                <span className="font-mono text-xs font-bold text-[var(--accent-pill-text)]">{number}</span>
                <h3 className="mt-2 font-['Space_Grotesk'] text-sm font-bold text-[var(--bento-text)]">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--bento-muted)]">{description}</p>
              </li>)}
            </ol>
          </section>

          <section id="membership" className="flex flex-col gap-4 rounded-3xl border border-[var(--accent-border)] bg-[var(--accent-light)] p-5 text-left sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="max-w-2xl">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">Your next step</p>
              <h2 className="mt-1 font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)] sm:text-2xl">Start with the workspace. Bring in the right support when you need it.</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bento-muted)]">Artist and business workspaces include Free and Pro membership tiers. Membership is managed through KeedoHub—not an instant checkout. For custom production, send a brief and the team will follow up.</p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:w-auto">
              <button onClick={() => user ? setActiveTab("membership") : openSignup(activeRole, "membership")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-theme-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]">
                {user ? "Explore membership" : "Join to explore membership"} <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={() => openBriefModal(activeRole)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-xs font-bold text-[var(--bento-text)] transition-colors hover:bg-[var(--bento-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-pill-text)]">
                <Send className="h-3.5 w-3.5" /> Discuss managed creative work
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
