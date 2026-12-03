import React, { useState, useMemo } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import {
  Sparkles,
  Send,
  Download,
  Share2,
  CheckCircle2,
  Clock,
  Circle,
  Eye,
  Layers,
  Presentation,
  FileText,
  Image as ImageIcon,
  Film,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import { BRAND_KITS, deriveKitStatus, kitStatusColor } from "../../domain/brandKits";

export function BrandMarketingView({
  onNotify,
  onRequest,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onRequest: (reqType: string, title: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const {
    creativeRequests,
    assets,
    businessDocuments,
    projects,
    brandCore,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<"overview" | "social" | "promotional" | "presentations">("overview");

  // Derive status of key marketing deliverables
  const marketingKits = useMemo(() => {
    return BRAND_KITS.filter((k) =>
      ["social-media-kit", "presentation-kit", "marketing-kit", "digital-brand-kit"].includes(k.id)
    ).map((kit) => {
      const relatedReqs = creativeRequests.filter(
        (r: any) => r.requestType === kit.requestType || r.serviceName === kit.requestType
      );
      const hasReq = relatedReqs.length > 0;
      const inRev = relatedReqs.some((r: any) =>
        ["IN_REVIEW", "REVIEWING", "REVISION_REQUESTED"].includes(String(r.lifecycleStatus || r.status))
      );
      const appr = relatedReqs.some((r: any) =>
        ["COMPLETED", "DELIVERED", "APPROVED_FOR_PRODUCTION"].includes(String(r.lifecycleStatus || r.status))
      );
      const del = assets.filter((a: any) =>
        (a.tags || []).some((t: string) => t.toLowerCase().includes(kit.id.split("-")[0]))
      ).length > 0;

      return {
        kit,
        status: deriveKitStatus({
          profileComplete: true,
          hasRequest: hasReq,
          requestInReview: inRev,
          requestApproved: appr,
          hasDeliveredAsset: del,
        }),
      };
    });
  }, [creativeRequests, assets]);

  // Delivered marketing assets
  const marketingAssets = assets.filter((a) =>
    ["marketing", "social", "presentation", "banner", "motion"].includes(
      (a.category || "").toLowerCase()
    ) || (a.tags || []).some((t) => ["marketing", "social", "presentation", "promo"].includes(t.toLowerCase()))
  );

  // Presentations / pitch decks
  const presentationDocs = businessDocuments.filter((d: any) =>
    ["presentation", "pitch-deck", "company-presentation", "investor-deck", "sales-deck", "deck"].includes(
      String(d.documentType || d.type || "")
    )
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950/30 p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-0.5 text-[10px] font-bold tracking-wider text-red-400 uppercase">
              <Sparkles className="w-3 h-3" />
              <span>MARKETING & PROMOTION SUITE</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              My Marketing
            </h1>
            <p className="text-sm text-zinc-400 max-w-xl">
              Turnkey marketing collateral created by KeedoHub Studio for your brand. Social kits, promotional graphics, presentations, and digital launch assets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onRequest("social_content_pack", "Social Media Content Kit")}
              className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 px-4 py-2.5 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4 text-red-400" />
              <span>Request Social Kit</span>
            </button>
            <button
              onClick={() => onRequest("presentation", "Company / Pitch Deck")}
              className="flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-950/60 transition-all cursor-pointer"
            >
              <Presentation className="w-4 h-4" />
              <span>Request Presentation</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="mt-6 pt-4 border-t border-zinc-800/80 flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: "overview", label: "Marketing Overview", count: marketingKits.length },
            { id: "social", label: "Social Media Kit", count: undefined },
            { id: "promotional", label: "Promotional Graphics", count: marketingAssets.length },
            { id: "presentations", label: "Presentations & Decks", count: presentationDocs.length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-red-600 text-white shadow-sm"
                  : "bg-zinc-900/60 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  activeTab === tab.id ? "bg-white/20 text-white" : "bg-zinc-800 text-zinc-400"
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: OVERVIEW & READINESS */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Readiness Grid */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Marketing Readiness & Turnkey Kits</h2>
                <p className="text-xs text-zinc-400">Everything your brand needs to engage customers and partners</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {marketingKits.map(({ kit, status }) => (
                <div
                  key={kit.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 flex flex-col justify-between space-y-4 hover:border-zinc-700 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{kit.name}</span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${kitStatusColor(status)}`}>
                        {status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400">{kit.description}</p>
                    <div className="grid grid-cols-2 gap-1.5 pt-2">
                      {kit.deliverables.map((d) => (
                        <div key={d} className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate">{d}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between">
                    <span className="text-[11px] text-zinc-500">Produced by KeedoHub Studio</span>
                    <button
                      onClick={() => onRequest(kit.requestType, kit.name)}
                      className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Request Kit</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Delivered Marketing Assets Showcase */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 space-y-4">
            <h3 className="text-base font-bold text-white">Delivered Marketing Assets</h3>
            {marketingAssets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center space-y-2">
                <Layers className="w-8 h-8 mx-auto text-zinc-600" />
                <p className="text-sm font-bold text-zinc-300">No delivered marketing assets yet</p>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                  When KeedoHub Studio delivers your social kits, promotional graphics, or presentation slides, they appear here ready to download.
                </p>
                <button
                  onClick={() => onRequest("marketing_materials", "Promotional Graphics")}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Request Marketing Work
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {marketingAssets.map((asset) => (
                  <div key={asset.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                    <div className="aspect-video w-full rounded-xl bg-zinc-950 overflow-hidden relative flex items-center justify-center border border-zinc-800">
                      {asset.url && (asset.category === "image" || asset.category === "cover" || asset.category === "social" || (asset.category as string) === "artwork" || (asset.category as string) === "marketing" || asset.url.endsWith(".png") || asset.url.endsWith(".jpg") || asset.url.startsWith("data:image")) ? (
                        <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-zinc-700" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white truncate">{asset.name || asset.title}</h4>
                      <p className="text-[11px] text-zinc-400 capitalize">{asset.category || "Marketing deliverable"}</p>
                    </div>
                    {asset.url && (
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Asset
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SOCIAL MEDIA KIT */}
      {activeTab === "social" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Social Media Launch & Growth Kit</h2>
                <p className="text-xs text-zinc-400">Cohesive visual identity for Instagram, LinkedIn, X, TikTok and YouTube</p>
              </div>
              <button
                onClick={() => onRequest("social_content_pack", "Social Media Pack")}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Request Social Assets
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 pt-2">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <span className="text-xs font-bold text-white">1:1 Square Feed Posts</span>
                <p className="text-[11px] text-zinc-400">High-contrast announcements, brand value highlights, and client testimonials.</p>
                <span className="text-[10px] text-zinc-500 block">Format: 1080×1080px Master PNG</span>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <span className="text-xs font-bold text-white">9:16 Vertical Stories & Reels</span>
                <p className="text-[11px] text-zinc-400">Vertical full-screen motion graphics and story frames for dynamic updates.</p>
                <span className="text-[10px] text-zinc-500 block">Format: 1080×1920px 4K Story Frames</span>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <span className="text-xs font-bold text-white">4:5 Editorial Carousels</span>
                <p className="text-[11px] text-zinc-400">Multi-slide educational and product showcase carousels engineered for reach.</p>
                <span className="text-[10px] text-zinc-500 block">Format: 1080×1350px Seamless Slides</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PROMOTIONAL GRAPHICS */}
      {activeTab === "promotional" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Promotional & Advertising Assets</h2>
                <p className="text-xs text-zinc-400">Digital ads, campaign flyers, web headers, and product showcases</p>
              </div>
              <button
                onClick={() => onRequest("marketing_materials", "Promotional Ad Suite")}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Request Ad Creative
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-2">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <h4 className="text-sm font-bold text-white">Digital Ads & Web Banners</h4>
                <p className="text-xs text-zinc-400">
                  Google Display, Meta Ads, and LinkedIn Sponsored Content formatted to exact platform specifications.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                <h4 className="text-sm font-bold text-white">Event & Promotional Print Materials</h4>
                <p className="text-xs text-zinc-400">
                  Print-ready vector flyers, roll-up banners, and product one-sheets with calibrated CMYK bleeds.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRESENTATIONS & DECKS */}
      {activeTab === "presentations" && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Brand Presentations & Pitch Decks</h2>
                <p className="text-xs text-zinc-400">Investor-grade decks, company overviews, and client proposals built from Brand DNA</p>
              </div>
              <button
                onClick={() => onRequest("presentation", "Pitch Deck")}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <Presentation className="w-3.5 h-3.5" /> Request New Presentation
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 pt-2">
              {[
                { name: "Company Presentation", desc: "Master company overview, capability showcase, and credentials." },
                { name: "Pitch Deck", desc: "Compelling narrative structure engineered for high-stakes investor meetings." },
                { name: "Investor Deck", desc: "Detailed market opportunity, business model, and financial projections." },
                { name: "Sales Deck", desc: "Value-focused presentation tailored for prospective enterprise clients." },
              ].map((deck) => (
                <div key={deck.name} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between space-y-3">
                  <div>
                    <h4 className="text-xs font-bold text-white">{deck.name}</h4>
                    <p className="text-[11px] text-zinc-400 mt-1">{deck.desc}</p>
                  </div>
                  <button
                    onClick={() => onRequest("presentation", deck.name)}
                    className="self-start flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> Request Deck
                  </button>
                </div>
              ))}
            </div>

            {presentationDocs.length > 0 && (
              <div className="mt-4 pt-4 border-t border-zinc-800/80 space-y-2">
                <h4 className="text-xs font-bold text-white">Delivered Presentations ({presentationDocs.length})</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {presentationDocs.map((doc: any) => (
                    <div key={doc.id} className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-white block">{doc.title}</span>
                        <span className="text-[10px] text-zinc-500 capitalize">{doc.status || "ready"}</span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                        Ready
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default BrandMarketingView;
