// Brand Profile — Phase 4 Brand Creative DNA
import React from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { CanonicalBrandIndustry } from "../../types";
import { Save, Building2, Palette, MessageSquare, FileText, Sparkles, Globe, Copy, ExternalLink, Check } from "lucide-react";

type Tab = "business" | "visual" | "voice" | "info";

const BRAND_INDUSTRY_OPTIONS: Array<{ id: CanonicalBrandIndustry; label: string }> = [
  { id: "restaurant_hospitality", label: "Restaurant & Hospitality" },
  { id: "fashion_retail", label: "Fashion, Apparel & Retail" },
  { id: "beauty_wellness", label: "Beauty, Skincare & Wellness" },
  { id: "real_estate", label: "Real Estate & Property" },
  { id: "professional_services", label: "Professional Services & Consulting" },
  { id: "technology_saas", label: "Technology, Software & SaaS" },
  { id: "education_coaching", label: "Education, Coaching & Academies" },
  { id: "events_entertainment", label: "Events, Conferences & Live Venues" },
  { id: "automotive", label: "Automotive & Mobility" },
  { id: "creator_media", label: "Media, Publishing & Branded Creators" },
  { id: "general_business", label: "General Business & Commerce" },
];

export function BrandProfileView({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection: (s: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const w = useWorkspace();
  const [tab, setTab] = React.useState<Tab>("business");
  const [saving, setSaving] = React.useState(false);
  const [f, setF] = React.useState({
    name: "",
    desc: "",
    industry: "general_business" as CanonicalBrandIndustry | string,
    subIndustry: "",
    geographicMarket: "",
    businessModel: "",
    website: "",
    email: "",
    phone: "",
    socials: "",
    founder: "",
    primary: "#DC2626",
    secondary: "#18181B",
    accent: "#F59E0B",
    heading: "Space Grotesk",
    body: "Plus Jakarta Sans",
    logoUrl: "",
    logoVariants: "",
    photo: "",
    refs: "",
    tone: "",
    tagline: "",
    mission: "",
    vision: "",
    values: "",
    audience: "",
    terms: "",
    avoid: "",
    businessObjectives: "",
    promotionalPriorities: "",
    recurringMoments: "",
    address: "",
    rc: "",
    tax: "",
    bank: "",
    publicEnabled: false,
    publishContactInfo: false,
    publicSlug: "",
  });

  const [copiedLink, setCopiedLink] = React.useState(false);
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));

  React.useEffect(() => {
    let live = true;
    (async () => {
      try {
        const d = await w.loadBrandDNA();
        if (live && d) {
          setF((p) => ({
            ...p,
            name: d.identity || "",
            industry: d.canonicalIndustry || d.businessCategory || "general_business",
            subIndustry: d.subIndustry || "",
            geographicMarket: d.geographicMarket || d.location || "",
            businessModel: d.businessModel || "",
            audience: d.audience || "",
            tagline: d.tagline || "",
            tone: d.voice || "",
            photo: d.visualIdentity || "",
            refs: d.refs || "",
            website: d.website || "",
            email: d.email || "",
            phone: d.phone || "",
            desc: d.description || "",
            founder: d.founder || "",
            mission: d.mission || "",
            vision: d.vision || "",
            values: Array.isArray(d.values) ? d.values.join(", ") : d.values || "",
            primary: d.primaryColor || p.primary,
            secondary: d.secondaryColor || p.secondary,
            accent: d.accentColor || p.accent,
            heading: d.headingFont || p.heading,
            body: d.bodyFont || p.body,
            logoUrl: d.logoUrl || "",
            logoVariants: d.logoVariants || "",
            terms: d.preferredTerms || "",
            avoid: Array.isArray(d.thingsToAvoid) ? d.thingsToAvoid.join(", ") : d.thingsToAvoid || "",
            businessObjectives: Array.isArray(d.businessObjectives || d.growthGoals)
              ? (d.businessObjectives || d.growthGoals).join(", ")
              : "",
            promotionalPriorities: Array.isArray(d.promotionalPriorities || d.marketingPriorities)
              ? (d.promotionalPriorities || d.marketingPriorities).join(", ")
              : "",
            recurringMoments: Array.isArray(d.recurringMoments) ? d.recurringMoments.join(", ") : "",
            address: d.address || "",
            socials: d.socials || "",
            rc: d.rc || "",
            tax: d.tax || "",
            bank: d.bank || "",
            publicEnabled: Boolean(d.publicEnabled),
            publishContactInfo: Boolean(d.publishContactInfo),
            publicSlug: d.publicSlug || "",
          }));
        }
      } catch {
        /* offline */
      }
      try {
        const bc: any = w.brandCore;
        if (live && bc) {
          setF((p) => ({
            ...p,
            name: p.name || bc.brandName || "",
            industry: p.industry || bc.industry || "general_business",
            tagline: p.tagline || bc.tagline || "",
            primary: bc.colorPalette?.[0]?.hex || p.primary,
            secondary: bc.colorPalette?.[1]?.hex || p.secondary,
            accent: bc.colorPalette?.[2]?.hex || p.accent,
            heading: bc.typographyPairing?.heading || bc.typography?.heading || p.heading,
            body: bc.typographyPairing?.body || bc.typography?.body || p.body,
            logoUrl: p.logoUrl || bc.logoAssets?.primaryLogoUrl || "",
            tone: p.tone || (bc.voiceAndTone?.traits || []).join(", "),
            terms: p.terms || (bc.voiceAndTone?.vocabulary || []).join(", "),
            avoid: p.avoid || (bc.voiceAndTone?.dontSay || []).join(", "),
            audience: p.audience || bc.audience?.primaryICP || "",
            mission: p.mission || bc.mission || "",
            vision: p.vision || bc.vision || "",
          }));
        }
      } catch {
        /* offline */
      }
    })();
    return () => {
      live = false;
    };
  }, [(w.workspace || activeWorkspace)?.id]);

  const save = async () => {
    setSaving(true);
    try {
      await w.saveBrandDNA({
        identity: f.name,
        positioning: f.tagline,
        businessCategory: f.industry,
        subIndustry: f.subIndustry,
        geographicMarket: f.geographicMarket,
        location: f.geographicMarket,
        businessModel: f.businessModel,
        audience: f.audience,
        valueProposition: f.mission,
        voice: f.tone,
        visualIdentity: f.photo,
        refs: f.refs,
        description: f.desc,
        website: f.website,
        email: f.email,
        phone: f.phone,
        socials: f.socials,
        founder: f.founder,
        tagline: f.tagline,
        mission: f.mission,
        vision: f.vision,
        values: f.values,
        primaryColor: f.primary,
        secondaryColor: f.secondary,
        accentColor: f.accent,
        headingFont: f.heading,
        bodyFont: f.body,
        logoUrl: f.logoUrl,
        logoVariants: f.logoVariants,
        preferredTerms: f.terms,
        thingsToAvoid: f.avoid,
        businessObjectives: f.businessObjectives,
        promotionalPriorities: f.promotionalPriorities,
        recurringMoments: f.recurringMoments,
        address: f.address,
        rc: f.rc,
        tax: f.tax,
        bank: f.bank,
        publicEnabled: f.publicEnabled,
        publishContactInfo: f.publishContactInfo,
        publicSlug: f.publicSlug.replace(/^-+|-+$/g, "").trim() || undefined,
      });
      onNotify("Brand DNA saved — Studio briefs and opportunities now reflect your updates.", "success");
    } catch (e: any) {
      onNotify(e?.message || "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const readiness = w.brandPlan?.readiness;
  const input =
    "w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-[var(--accent-color)]";
  const label = "block text-xs font-bold text-[var(--bento-text)] mb-1";
  const tabs: { id: Tab; name: string; icon: React.ReactNode }[] = [
    { id: "business", name: "Business Identity", icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: "visual", name: "Visual Identity", icon: <Palette className="w-3.5 h-3.5" /> },
    { id: "voice", name: "Brand Voice & Goals", icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: "info", name: "Company Info", icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  const F = ({ k, lab, ph, ta }: { k: string; lab: string; ph?: string; ta?: boolean }) => (
    <div
      className={
        [
          "desc",
          "socials",
          "founder",
          "logoVariants",
          "mission",
          "vision",
          "audience",
          "address",
          "bank",
          "businessObjectives",
          "promotionalPriorities",
        ].includes(k)
          ? "sm:col-span-2"
          : ""
      }
    >
      <label className={label}>{lab}</label>
      {ta ? (
        <textarea rows={2} value={(f as any)[k]} onChange={(e) => set(k, e.target.value)} className={input} placeholder={ph} />
      ) : (
        <input value={(f as any)[k]} onChange={(e) => set(k, e.target.value)} className={input} placeholder={ph} />
      )}
    </div>
  );

  const C = ({ k, lab }: { k: string; lab: string }) => {
    const rawVal = String((f as any)[k] || "");
    const pickerHex = /^#[0-9a-fA-F]{6}$/.test(rawVal) ? rawVal : "#DC2626";
    return (
      <div>
        <label className={label}>{lab}</label>
        <div className="flex gap-2">
          <input type="color" value={pickerHex} onChange={(e) => set(k, e.target.value)} className="h-9 w-12 rounded cursor-pointer border border-[var(--bento-border)]" />
          <input value={rawVal} onChange={(e) => set(k, e.target.value)} className={input} />
        </div>
      </div>
    );
  };

  return (
    <div className="workspace-page space-y-4 max-w-5xl mx-auto">
      <div className="bento-card-highlight rounded-3xl p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[var(--accent-pill-text)]">CANONICAL BRAND CREATIVE DNA</p>
            <h1 className="font-['Space_Grotesk'] text-xl font-bold text-[var(--bento-text)]">Brand Profile</h1>
            <p className="text-xs text-[var(--bento-muted)] mt-1">
              KeedoHub synchronizes these tokens across every Studio commission, opportunity ranking, and business document.
            </p>
          </div>
          {readiness && (
            <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-4 py-2.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--bento-muted)]">DNA Readiness</p>
              <p className="text-lg font-black text-[var(--bento-text)] tabular-nums">{readiness.score}%</p>
              <p className="text-[11px] text-[var(--bento-subtle)] tabular-nums">
                {readiness.completedCount}/{readiness.totalCount} core signals
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  tab === t.id
                    ? "bg-theme-accent shadow-xs"
                    : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
                }`}
              >
                {t.icon}
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => onNavigateSection("creative-department")}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-card)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-pill-text)]" />
            <span>Open Creative Department</span>
          </button>
        </div>
      </div>

      <div className="bento-card rounded-2xl p-5 grid gap-3 sm:grid-cols-2">
        {tab === "business" && (
          <>
            <F k="name" lab="Company / Brand name" ph="e.g. Ember & Oak Hospitality" />
            <div>
              <label className={label}>Industry Classification</label>
              <select
                value={f.industry}
                onChange={(e) => set("industry", e.target.value)}
                className={input}
              >
                {BRAND_INDUSTRY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <F k="subIndustry" lab="Sub-industry / Specialty" ph="e.g. Wood-fired Fine Dining, B2B Analytics" />
            <F k="geographicMarket" lab="Geographic Market" ph="e.g. Lagos, London, Nationwide US" />
            <F k="businessModel" lab="Business Model" ph="e.g. Dine-in + Catering, SaaS Subscription" />
            <F k="website" lab="Website URL" ph="https://..." />
            <F k="desc" lab="Business Description" ph="What you do, who you serve, and how customers buy" ta />
            <F k="email" lab="Business Email" />
            <F k="phone" lab="Business Phone" />
            <F k="socials" lab="Social Accounts" ph="@yourbrand across Instagram, LinkedIn, TikTok" ta />
            <F k="founder" lab="Founder / Leadership Story" ta />
            <div className="sm:col-span-2 rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-card)] p-4 space-y-3 mt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-theme-accent flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[var(--bento-text)]">Public Brand Showcase Page</h3>
                    <p className="text-[11px] text-[var(--bento-muted)]">
                      Publish a shareable web showcase featuring your brand identity, offerings, and studio portfolio.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--bento-text)] cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={f.publicEnabled}
                    onChange={(e) => set("publicEnabled", e.target.checked)}
                    className="rounded border-[var(--bento-border)] cursor-pointer"
                  />
                  <span>{f.publicEnabled ? "Showcase Enabled" : "Private Only"}</span>
                </label>
              </div>

              {f.publicEnabled && (
                <div className="space-y-3 pt-3 border-t border-[var(--bento-border)]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={label}>Public Brand Slug</label>
                      <input
                        value={f.publicSlug}
                        onChange={(e) =>
                          set(
                            "publicSlug",
                            e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-")
                          )
                        }
                        className={input}
                        placeholder="e.g. ember-oak-hospitality"
                      />
                      <p className="text-[10px] text-[var(--bento-subtle)] mt-1">
                        URL: /brand/{f.publicSlug.replace(/^-+|-+$/g, "") || "your-slug"}
                      </p>
                    </div>
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const cleanSlug = f.publicSlug.replace(/^-+|-+$/g, "");
                          if (!cleanSlug) {
                            onNotify("Enter a public brand slug first.", "info");
                            return;
                          }
                          const url = `${window.location.origin}/brand/${cleanSlug}`;
                          navigator.clipboard.writeText(url);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                          onNotify("Public brand link copied to clipboard", "success");
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-[var(--accent-border)] cursor-pointer transition-colors h-9"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                      </button>
                      <a
                        href={`/brand/${f.publicSlug.replace(/^-+|-+$/g, "") || "showcase"}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-3 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer transition-opacity h-9"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Page</span>
                      </a>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--bento-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={f.publishContactInfo}
                      onChange={(e) => set("publishContactInfo", e.target.checked)}
                      className="rounded border-[var(--bento-border)] cursor-pointer"
                    />
                    <span>Show business email and phone on my public showcase page (off by default for privacy)</span>
                  </label>
                </div>
              )}
            </div>
          </>
        )}
        {tab === "visual" && (
          <>
            <C k="primary" lab="Primary Colour" />
            <C k="secondary" lab="Secondary Colour" />
            <C k="accent" lab="Accent Colour" />
            <F k="logoUrl" lab="Primary Logo URL" ph="https://..." />
            <F k="heading" lab="Heading Typography" />
            <F k="body" lab="Body Typography" />
            <F k="logoVariants" lab="Logo Variants & Mark Notes" ta />
            <F k="photo" lab="Visual & Photography Direction" ta />
            <F k="refs" lab="Design Reference URLs" ph="https://..." ta />
          </>
        )}
        {tab === "voice" && (
          <>
            <F k="tone" lab="Brand Voice Traits" ph="e.g. Warm, Editorial, Confident" />
            <F k="tagline" lab="Tagline" ph="Short memorable positioning hook" />
            <F k="audience" lab="Target Customers / ICP" ph="Describe who buys and why" ta />
            <F k="mission" lab="Mission & Core Value Proposition" ta />
            <F k="vision" lab="Vision" ta />
            <F k="values" lab="Brand Values (comma-separated)" />
            <F k="terms" lab="Preferred Terminology" ph="Words & phrases to emphasize" />
            <F k="avoid" lab="Words & Visuals to Avoid" ph="Things Studio must avoid" />
            <F k="businessObjectives" lab="Business Objectives (comma-separated)" ph="e.g. Increase table bookings, Launch Q3 wholesale" ta />
            <F k="promotionalPriorities" lab="Promotional Priorities (comma-separated)" ph="e.g. Seasonal menus, Product hero reels" ta />
            <F k="recurringMoments" lab="Recurring Annual/Seasonal Moments" ph="e.g. Anniversary Week, Holiday Gifting" />
          </>
        )}
        {tab === "info" && (
          <>
            <F k="address" lab="Registered Address" ta />
            <F k="rc" lab="Registration / RC Number" />
            <F k="tax" lab="Tax ID" />
            <F k="bank" lab="Bank / Payment Terms" ta />
          </>
        )}
      </div>

      <div className="flex items-center justify-end">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-theme-accent px-5 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Brand DNA"}
        </button>
      </div>
    </div>
  );
}

export default BrandProfileView;
