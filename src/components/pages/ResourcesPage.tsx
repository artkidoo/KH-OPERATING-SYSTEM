import React, { useEffect, useState } from "react";
import { ActiveTab, CultureResourceDrop } from "../../types";
import { api } from "../../services/api";
import {
  ArrowRight,
  BookOpen,
  Disc3,
  Download,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { NativePromotionSlot } from "../culture/NativePromotionSlot";

interface PageProps {
  onNavigateTab: (tab: ActiveTab, section?: any) => void;
  openBriefModal: () => void;
}

export const ResourcesPage: React.FC<PageProps> = ({ onNavigateTab, openBriefModal }) => {
  const [drops, setDrops] = useState<CultureResourceDrop[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.publicContent
      .getCultureFeed("all")
      .then((res) => {
        if (active && Array.isArray(res.drops)) {
          setDrops(res.drops);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadDrop = async (drop: CultureResourceDrop) => {
    setDownloadingId(drop.id);
    try {
      const res = await api.publicContent.downloadCultureDrop(drop.id);
      setDrops((prev) => prev.map((d) => (d.id === res.drop.id ? res.drop : d)));
      const blob = new Blob([res.contentMarkdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename || `${drop.slug}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore error
    } finally {
      setDownloadingId(null);
    }
  };

  const pathways = [
    {
      id: "release-readiness",
      icon: Disc3,
      tone: "text-red-500 bg-red-500/10 border-red-500/20 hover:border-red-500/40",
      title: "Release planning",
      desc: "Organize release details, artwork, press materials, and promo assets around your music.",
      cta: "Release OS",
      onClick: () => onNavigateTab("command-center", "releases"),
    },
    {
      id: "press-materials",
      icon: FileText,
      tone: "text-blue-500 bg-blue-500/10 border-blue-500/20 hover:border-blue-500/40",
      title: "Press & artist kits",
      desc: "Keep artist bios, press sheets, and release narratives ready inside your workspace.",
      cta: "Documents",
      onClick: () => onNavigateTab("command-center", "documents"),
    },
    {
      id: "cover-artwork",
      icon: Layers,
      tone: "text-amber-500 bg-amber-500/10 border-amber-500/20 hover:border-amber-500/40",
      title: "Cover & promo art",
      desc: "Commission DSP-ready 3000×3000 artwork and rollout visuals aligned to your brief.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
    {
      id: "brand-identity",
      icon: Sparkles,
      tone: "text-purple-500 bg-purple-500/10 border-purple-500/20 hover:border-purple-500/40",
      title: "Brand identity",
      desc: "Establish brand DNA, marks, palettes, and campaign standards for consistent output.",
      cta: "Brand OS",
      onClick: () => onNavigateTab("command-center", "brand-profile"),
    },
    {
      id: "business-docs",
      icon: ShieldCheck,
      tone: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20 hover:border-emerald-500/40",
      title: "Business documents",
      desc: "Prepare company profiles, proposals, invoices, and brand guidelines from one vault.",
      cta: "Documents",
      onClick: () => onNavigateTab("command-center", "documents"),
    },
    {
      id: "managed-studio",
      icon: BookOpen,
      tone: "text-rose-500 bg-rose-500/10 border-rose-500/20 hover:border-rose-500/40",
      title: "Managed studio",
      desc: "Share your goal and references—KeedoHub directors review scope and ship finals.",
      cta: "Start Brief",
      onClick: openBriefModal,
    },
  ];

  return (
    <div className="space-y-8 sm:space-y-12 py-3 sm:py-8 animate-fade-in text-left">
      <section className="rounded-3xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-5 sm:p-9 lg:p-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent-pill-text)]">
                <span className="h-[2px] w-4 bg-theme-accent shrink-0" />
                <span>Curated Creative Resources &amp; Drops</span>
                <span aria-hidden="true" className="text-[var(--bento-subtle)]">·</span>
                <span className="text-[var(--bento-muted)]">Resource Vault</span>
              </div>

              <h1
                className="font-['Space_Grotesk'] text-3xl sm:text-5xl font-bold tracking-tight text-[var(--bento-text)] leading-[1.06]"
                style={{ textWrap: "balance" }}
              >
                Creative Resources for Releases and Brand Growth.
              </h1>

              <p className="text-sm sm:text-base text-[var(--bento-muted)] leading-relaxed max-w-2xl">
                Explore release, identity, marketing, and executive document pathways alongside downloadable playbooks synced from KH / CULTURE.
              </p>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab("journal")}
                className="px-4 sm:px-5 py-2.5 rounded-xl bg-theme-accent text-white font-bold text-xs sm:text-sm font-['Space_Grotesk'] inline-flex items-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                <span>Open Tools Lab &amp; KH Culture</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={openBriefModal}
                className="px-4 sm:px-5 py-2.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] text-[var(--bento-text)] font-semibold text-xs sm:text-sm hover:bg-[var(--bento-card-hover)] transition-colors cursor-pointer"
              >
                Start Studio Brief
              </button>
            </div>
          </div>

          {/* Transparent Animated Vector Resources Showcase */}
          <div className="lg:col-span-5 rounded-2xl border border-[var(--bento-border)] bg-transparent text-[var(--bento-text)] p-5 sm:p-6 flex flex-col justify-between items-center relative overflow-hidden min-h-[300px]">
            <div className="absolute top-3 left-3 flex items-center gap-1.5 font-mono text-[10px] text-[var(--bento-muted)] uppercase tracking-wider">
              <span className="h-2 w-2 rounded-full bg-red-500 kh-green-blink" />
              <span>Resource Vault · Download Streams</span>
            </div>

            <div className="w-full max-w-[260px] aspect-square flex items-center justify-center relative my-auto">
              <svg viewBox="0 0 240 240" fill="none" className="w-full h-full drop-shadow-xl" aria-label="Animated Resource Vault Vector">
                <circle cx="120" cy="120" r="85" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="6 6" className="kh-vec-orbit" />
                <rect x="75" y="75" width="90" height="90" rx="12" stroke="rgba(255,30,30,0.25)" strokeWidth="1.2" className="kh-vec-orbit" style={{ animationDuration: "20s" }} />
                <rect x="90" y="85" width="60" height="20" rx="5" fill="#FF1E1E" fillOpacity="0.85" className="kh-vec-layer-pulse" />
                <rect x="90" y="115" width="60" height="20" rx="5" fill="rgba(255,255,255,0.25)" />
                <rect x="90" y="145" width="60" height="20" rx="5" fill="rgba(255,255,255,0.15)" className="kh-vec-layer-pulse" style={{ animationDelay: "0.5s" }} />
              </svg>
            </div>

            <div className="w-full pt-3 border-t border-[var(--bento-border)] flex items-center justify-between text-[11px] font-mono text-[var(--bento-muted)]">
              <span>Curated Playbooks &amp; Kits</span>
              <span className="text-[var(--bento-text)] font-bold">Transparent Vector</span>
            </div>
          </div>
        </div>
      </section>

      {/* Downloadable Creative Drops */}
      {drops.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[var(--bento-border)] pb-3">
            <div>
              <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                Creative Drops
              </div>
              <h2 className="font-['Space_Grotesk'] text-xl sm:text-2xl font-bold text-[var(--bento-text)]">
                Downloadable Playbooks &amp; Checklists
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("journal")}
              className="text-xs font-bold text-[var(--accent-pill-text)] hover:underline cursor-pointer"
            >
              See All in KH / CULTURE
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {drops.slice(0, 3).map((drop) => (
              <div
                key={drop.id}
                className="bento-card p-5 rounded-2xl border border-[var(--bento-border)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pill-text)]">
                    {drop.category} · {drop.track}
                  </div>
                  <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--bento-text)]">
                    {drop.title}
                  </h3>
                  <p className="text-xs text-[var(--bento-muted)] leading-relaxed">{drop.summary}</p>
                </div>
                <div className="pt-3 border-t border-[var(--bento-border)] flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[var(--bento-subtle)]">
                    {drop.downloadCount} downloads
                  </span>
                  <button
                    type="button"
                    disabled={downloadingId === drop.id}
                    onClick={() => handleDownloadDrop(drop)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-theme-accent text-white font-['Space_Grotesk'] font-bold text-xs cursor-pointer hover:opacity-95"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingId === drop.id ? "Preparing..." : "Download"}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4 sm:space-y-6">
        <div className="space-y-1">
          <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--bento-muted)]">
            Artist &amp; Business Pathways
          </div>
          <h2 className="font-['Space_Grotesk'] text-xl sm:text-3xl font-bold text-[var(--bento-text)]">
            Structured Creative Systems
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
          {pathways.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="bento-card p-3 sm:p-5 transition-colors text-left flex flex-col justify-between gap-3 hover:border-[var(--accent-border)]"
              >
                <div className="space-y-2">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center ${item.tone}`}
                  >
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <h3 className="font-['Space_Grotesk'] font-bold text-xs sm:text-base text-[var(--bento-text)] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--bento-muted)] leading-snug sm:leading-relaxed line-clamp-3">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-9 py-1.5 px-2.5 rounded-xl bg-[var(--bento-input)] hover:bg-[var(--bento-card-hover)] border border-[var(--bento-border)] text-[11px] sm:text-xs font-semibold text-[var(--bento-text)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="truncate">{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <NativePromotionSlot
        placement="resource_drop"
        audience="all"
        surfacePath="/resources"
        onNavigateTab={onNavigateTab}
      />
    </div>
  );
};

export default ResourcesPage;
