import React, { useState } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  DOC_TEMPLATES,
  DocType,
  templateFor,
  DocTemplate,
} from "../../domain/documentTemplates";
import {
  FileText,
  Plus,
  Copy,
  Download,
  Printer,
  Link as LinkIcon,
  CheckCircle2,
  Trash2,
  Share2,
  Clock,
  Briefcase,
  Layers,
  ArrowUpRight,
} from "lucide-react";

type DocStatus = "draft" | "sent" | "signed" | "paid" | "active";

export function DocumentsHub({
  onNotify,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
}) {
  const {
    businessDocuments,
    projects,
    createBusinessDocument,
    updateBusinessDocument,
    deleteBusinessDocument,
    brandCore,
  } = useWorkspace();

  const [selectedType, setSelectedType] = useState<DocType>("proposal");
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || "");
  const [openDocId, setOpenDocId] = useState<string | null>(
    businessDocuments[0]?.id || null
  );
  const [form, setForm] = useState<Record<string, string>>({});
  const [docStatus, setDocStatus] = useState<DocStatus>("draft");
  const [externalUrl, setExternalUrl] = useState<string>("");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("All");

  const currentTemplate: DocTemplate = templateFor(selectedType);

  const openDoc = businessDocuments.find((d: any) => d.id === openDocId) || null;

  // Auto-fill template form with Brand Core / Workspace settings if available
  const getPreloadedForm = (type: DocType): Record<string, string> => {
    const brandName = brandCore?.brandName || "Brand Co.";
    const tagline = brandCore?.tagline || "High Impact Design & Creative Operating System";
    const paletteStr =
      brandCore?.colorPalette?.map((p) => `${p.name} (${p.hex})`).join(", ") ||
      "#EF4444 (Primary), #09090B (Obsidian Canvas), #F4F4F5 (Chalk)";
    const typographyStr = `${brandCore?.typography?.heading || brandCore?.typographyPairing?.heading || "Space Grotesk (Bold)"} + ${
      brandCore?.typography?.body || brandCore?.typographyPairing?.body || "Plus Jakarta Sans"
    }`;

    switch (type) {
      case "company_profile":
        return {
          companyName: brandName,
          tagline: tagline,
          foundedYear: "2024 · Global Operations",
          mission:
            brandCore?.positioning?.valueProposition ||
            "Empowering modern audiences through uncompromising creative craft, strategic positioning, and operational excellence.",
          coreValues:
            "• Precision Craft: Mathematical rigor applied to every creative deliverable.\n• Radical Integrity: Direct communications and shared visibility.\n• Velocity with Purpose: Rapid turnaround without sacrificing aesthetic integrity.",
          capabilities:
            brandCore?.positioning?.uniqueSellingPoints?.join("\n") ||
            "• Brand Identity & Master Vector Systems\n• Executive Collateral & Commercial Documents\n• Digital Campaign & Motion Production\n• Turnkey Media & Presentation Kits",
          leadership: "Executive Leadership & Senior Creative Direction",
          contactInfo: `Email: contact@${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}.com | Web: https://${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}.com`,
        };
      case "brand_proposal":
      case "proposal":
        return {
          fromName: "KeedoHub Creative Studio",
          clientName: brandName,
          subject: `${brandName} — Master Brand Proposal & Creative Systems`,
          amount: "$4,500 USD",
          validUntil: "30 Days from issue",
          creativeDirection:
            "High-contrast, authoritative visual design powered by bespoke typography, clear space standards, and unified digital collateral.",
          deliverables:
            "1. Brand Identity System (Master Vectors, Typography System, Color Rules)\n2. Social Media Launch Kit (1:1 Posts, 9:16 Stories, 4:5 Carousels)\n3. Corporate Stationery (Executive Letterhead, Invoice, Business Cards)\n4. Master Pitch Deck & Presentation Architecture",
          details: `Phase 1: Brand DNA Discovery & Vector Calibration for ${brandName}\nPhase 2: Typographic System & Palette Finalization\nPhase 3: Turnkey Rollout of Social Packs, Letterhead & Pitch Deck`,
          timeline:
            "Phase 1: Brand DNA Calibration (Week 1)\nPhase 2: Master Vector System (Week 2)\nPhase 3: Collateral & Documents Rollout (Week 3)\nPhase 4: Studio QA & Final Asset Hand-off (Week 4)",
        };
      case "quotation":
      case "quote":
        return {
          fromName: "KeedoHub Creative Studio",
          clientName: brandName,
          subject: `QUO-${new Date().getFullYear()}-001`,
          amount: "$3,800.00",
          validUntil: "14 days from issue",
          details:
            "1. Brand Identity System (Vectors, Guidelines, Color Tokens) — $1,800.00\n2. Corporate Stationery Suite (Letterhead, Invoice, Profile) — $600.00\n3. Social Media Launch Package (12 Multi-Format Assets) — $800.00\n4. Executive Master Deck Template (10 Slide Architecture) — $600.00",
          paymentTerms:
            "• 50% milestone payment on commencement to secure production queue.\n• 50% balance upon final deliverable package sign-off.\n• Includes 2 rounds of studio creative revisions.",
        };
      case "invoice":
        return {
          fromName: "KeedoHub Creative Group Ltd.",
          clientName: brandName,
          subject: `INV-${new Date().getFullYear()}-001`,
          amount: "$2,400.00",
          paymentDetails: "Stripe Invoice / ACH Wire Transfer: routing verified.",
          details: `1. Studio Creative Production — Milestone Finalization\n2. Master Vector Package & Export Suite for ${brandName}\n3. High-Resolution Documentation & Digital Guidelines`,
        };
      case "letterhead":
        return {
          fromName: brandName,
          tagline: tagline,
          recipient: "Executive Partners / Client Stakeholders",
          subject: "Corporate Notice & Strategic Collaboration",
          date: new Date().toLocaleDateString(),
          signatory: "Managing Director",
          details: `We are pleased to share our latest corporate update. All creative and business documentation for ${brandName} is certified and produced through the KeedoHub Creative Operating System.`,
        };
      case "capability_statement":
        return {
          companyName: brandName,
          coreCompetencies:
            "• Brand Strategy & Architecture\n• Multi-Platform Digital Creative Production\n• Corporate Documentation & Investor Decks\n• Production Pipeline & Asset Governance",
          pastPerformance:
            "• Executed turnkey visual systems for 25+ fast-growth ventures.\n• Maintained 100% on-time delivery across all commercial milestones.\n• Awarded top-tier brand consistency ratings across digital channels.",
          differentiators:
            "• Direct integration with KeedoHub Studio Creative Operating System.\n• Centralized Brand DNA guarantees absolute typographic and aesthetic fidelity.\n• Zero customer design friction: turnkey, production-grade assets ready for deployment.",
          companyData: "Registration: Active Commercial Entity | Certified Creative Provider",
          contactDetails: `Executive Office · contact@${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}.com`,
        };
      case "business_presentation":
      case "company_presentation":
      case "presentation":
        return {
          presenter: brandName,
          fromName: brandName,
          clientName: "Investors, Partners & Board",
          audience: "Executive Board / Strategic Investors",
          subject: `${brandName} — Strategic Growth & Brand Presentation`,
          agenda:
            "1. Executive Overview & Problem Statement\n2. Market Opportunity & Addressable Audience\n3. Our Product/Service Ecosystem\n4. Unit Economics & Traction\n5. Strategic Growth Roadmap",
          slideNarrative:
            "Slide 1: Corporate Cover & Identity\nSlide 2: Who We Are & Heritage\nSlide 3: What We Build & Products\nSlide 4: Flagship Case Studies\nSlide 5: Global Partners & Testimonials\nSlide 6: Corporate Governance & Leadership\nSlide 7: Partnership Inquiry & Contact",
          details: `Slide 1: Executive Vision & Mission (${tagline})\nSlide 2: Industry Problem & Cultural Void\nSlide 3: Our Core Value Proposition\nSlide 4: Product & Service Architecture\nSlide 5: Visual Ecosystem & Brand Authority\nSlide 6: Phased Roadmap & Commercial Objectives`,
        };
      case "media_kit":
        return {
          brandName: brandName,
          overview: `${brandName} delivers culture-defining creative experiences and digital engagement to an influential global audience.`,
          audienceDemographics:
            "• Age: 20-36 (68% Millennial & Gen-Z)\n• Geography: North America (42%), Western Europe (30%), Global (28%)\n• High Affinity: Design, Creative Tech, Audio Culture, Premium Lifestyle",
          reachMetrics: "250K+ Monthly Impressions | 5.4% Avg. Engagement Rate | 45K Active Community Members",
          partnershipTiers:
            "Tier 1: Dedicated Social Integration & Editorial Feature\nTier 2: Co-branded Multi-Format Content Rollout\nTier 3: Full Marquee Sponsorship & Broadcast Campaign",
          rateCard: "Standard Feature: $1,200 | Integrated Campaign: $3,500 | Marquee: Inquire",
          contactInfo: `press@${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}.com`,
        };
      case "press_kit":
        return {
          brandName: brandName,
          headline: `${brandName} Announces Strategic Expansion and Flagship Creative Systems`,
          date: new Date().toLocaleDateString(),
          pressReleaseBody: `${brandName} today announced the official rollout of its enhanced creative operations and brand architecture, setting a new benchmark for industry leadership and customer experience.`,
          mediaAssetsLinks: "High-resolution vector marks, executive headshots, and media collateral available in the KeedoHub Asset Vault.",
          mediaContact: `Communications Department · press@${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}.com`,
        };
      case "marketing_documents":
        return {
          campaignTitle: `${brandName} — Q4 Integrated Marketing Campaign`,
          targetAudience: "High-Intent Early Adopters & Design-Conscious Professionals",
          keyMessaging: "Authoritative, uncompromising quality delivered with modern velocity.",
          channelPlan:
            "• 9:16 Vertical Video (TikTok & Reels Teasers)\n• 4:5 Editorial Carousels (Deep-dive breakdowns)\n• High-Impact Web & Social Banners\n• Targeted Executive Email Newsletter Announcements",
          kpis: "• Target Impressions: 150,000+\n• Engagement Benchmark: > 4.5%\n• Direct Inquiries / Conversions: +30% Quarter-over-Quarter",
        };
      case "agreements":
      case "contract":
        return {
          title: "Master Creative Services Agreement",
          parties: `Between KeedoHub Creative Group Ltd. ('Provider') and ${brandName} ('Client')`,
          fromName: "KeedoHub Creative Studio",
          clientName: brandName,
          subject: `${brandName} — Creative Services Agreement`,
          amount: "$4,500.00",
          effectiveDate: new Date().toLocaleDateString(),
          scope: `Provision of creative production services including brand identity, corporate documents, and digital marketing collateral for ${brandName}.`,
          ipTerms:
            "Upon full receipt of agreed commercial fees, all right, title, and interest in and to final delivered artwork, vectors, and documents shall transfer exclusively to Client for commercial use.",
          confidentiality:
            "Both parties agree to hold in strict confidence all proprietary technical, business, and creative materials exchanged during the engagement.",
          signatures: `Provider: KeedoHub Studio ____________  Client: ${brandName} ____________`,
          details: "1. Deliverable approvals\n2. Copyright assignment upon full settlement\n3. Mutual confidentiality obligations.",
        };
      case "social_kit":
        return {
          fromName: brandName,
          subject: `${brandName} — Social Media Launch Pack`,
          contentPillars:
            brandCore?.contentPillars?.join(", ") ||
            "Craft, Operational Precision, Creative Leadership, Innovation",
          palette: paletteStr,
          details: `1. 1:1 Feed Posts (1080x1080): 3x weekly brand value breakdowns\n2. 9:16 Stories & Reels (1080x1920): Daily interactive touchpoints\n3. 4:5 Portrait Carousels (1080x1350): Deep-dive editorial slides\n4. YouTube / Web Banners: High-resolution header assets\n5. Typographic Pairings: ${typographyStr}`,
        };
      case "guidelines":
        return {
          fromName: brandName,
          subject: tagline,
          palette: paletteStr,
          typography: typographyStr,
          details: `Maintain generous padding (min 24px). Maintain high contrast. Logo clearspace at least 1.5x mark height. Never distort proportions.`,
        };
      default:
        return {};
    }
  };

  // Sync open doc form when openDocId changes
  React.useEffect(() => {
    if (openDoc) {
      setForm(openDoc.content || {});
      setDocStatus((openDoc.status as DocStatus) || "draft");
      setExternalUrl(openDoc.content?.externalUrl || "");
    }
  }, [openDocId]);

  // When selectedType changes, auto-fill form with defaults if empty
  const handleTypeChange = (type: DocType) => {
    setSelectedType(type);
    const prefill = getPreloadedForm(type);
    setForm(prefill);
  };

  // Filtered list
  const filteredDocs = businessDocuments.filter((d: any) => {
    if (activeCategoryFilter === "All") return true;
    const tpl = templateFor(d.documentType);
    return tpl.category === activeCategoryFilter;
  });

  const handleGenerateBrandStarterKit = async () => {
    const types: DocType[] = [
      "company_profile",
      "brand_proposal",
      "quotation",
      "invoice",
      "letterhead",
      "capability_statement",
      "business_presentation",
      "media_kit",
      "press_kit",
      "marketing_documents",
      "agreements",
    ];
    try {
      for (const t of types) {
        const tpl = templateFor(t);
        const prefill = getPreloadedForm(t);
        await createBusinessDocument({
          documentType: t,
          title: `${tpl.label} — ${brandCore?.brandName || "Brand Co."}`,
          status: "active",
          projectId: selectedProjectId || undefined,
          content: prefill,
        } as never);
      }
      onNotify("Generated full Brand Documents suite (11 finished business documents).", "success");
    } catch (e: unknown) {
      onNotify("Error generating brand documents suite", "error");
    }
  };

  const handleCreate = async () => {
    try {
      const title = `${currentTemplate.label} — ${
        projects.find((p) => p.id === selectedProjectId)?.title || "General"
      }`;
      const res = await createBusinessDocument({
        documentType: selectedType,
        title,
        status: docStatus,
        projectId: selectedProjectId || undefined,
        content: {
          ...form,
          externalUrl,
        },
      } as never);

      setForm({});
      setExternalUrl("");
      setOpenDocId((res as { id: string }).id);
      onNotify(`${currentTemplate.label} generated.`, "success");
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : "Failed to create document", "error");
    }
  };

  const handleSave = async () => {
    if (!openDoc) return;
    try {
      await updateBusinessDocument(openDoc.id, {
        status: docStatus,
        content: {
          ...(openDoc.content || {}),
          ...form,
          externalUrl: externalUrl || openDoc.content?.externalUrl,
        },
      } as never);
      onNotify("Document saved successfully.", "success");
    } catch (e: unknown) {
      onNotify("Failed to update document", "error");
    }
  };

  const handleDuplicate = async () => {
    if (!openDoc) return;
    try {
      const res = await createBusinessDocument({
        documentType: openDoc.documentType,
        title: `${openDoc.title} (Copy)`,
        status: "draft",
        projectId: openDoc.projectId,
        content: openDoc.content,
      } as never);
      setOpenDocId((res as { id: string }).id);
      onNotify("Document duplicated.", "success");
    } catch (e: unknown) {
      onNotify("Failed to duplicate", "error");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportText = () => {
    if (!openDoc) return;
    const content = templateFor(openDoc.documentType).body({
      ...(openDoc.content || {}),
      ...form,
    });
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${openDoc.title}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    onNotify("Exported document dossier.", "success");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-6 backdrop-blur-md shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-red-500 uppercase">
              STUDIO-PRODUCED BUSINESS ASSETS
            </span>
            <h1 className="mt-1 text-2xl md:text-3xl font-bold text-white tracking-tight">
              My Documents
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Finished business documents created by KeedoHub Studio for your brand. Company profiles, proposals, invoices, letterheads, and presentations with preserved professional design and editable business fields.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:text-white transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-zinc-800/80 pt-4">
          {["All", "Company", "Sales", "Finance", "Presentations", "Press", "Marketing", "Legal"].map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategoryFilter(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                activeCategoryFilter === cat
                  ? "bg-red-600 text-white shadow-sm"
                  : "bg-zinc-900/70 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left Column: Creator & Directory */}
        <div className="space-y-5">
          {/* Creator Box */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-5 space-y-4 shadow-md">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-red-400" />
              New Document Generator
            </h3>

            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-semibold text-zinc-300">
                Document Template
              </label>
              <button
                type="button"
                onClick={() => setForm(getPreloadedForm(selectedType))}
                className="text-[10px] font-bold text-red-400 hover:text-red-300 transition-colors cursor-pointer"
              >
                ✨ Auto-fill from Brand DNA
              </button>
            </div>
            <div>
              <select
                value={selectedType}
                onChange={(e) => handleTypeChange(e.target.value as DocType)}
                className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-red-500 cursor-pointer"
              >
                {DOC_TEMPLATES.map((t) => (
                  <option key={t.type} value={t.type}>
                    [{t.category}] {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                Attach to Project
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-red-500 cursor-pointer"
              >
                <option value="">General (No Project)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Template Specific Fields */}
            <div className="space-y-2.5 pt-1">
              {currentTemplate.fields.map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                    {f.label}
                  </label>
                  {f.multiline ? (
                    <textarea
                      value={form[f.key] || ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || f.label}
                      rows={3}
                      className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
                    />
                  ) : (
                    <input
                      type="text"
                      value={form[f.key] || ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || f.label}
                      className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
                    />
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                External Link or Attachment URL (Optional)
              </label>
              <input
                type="text"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full rounded-xl bg-zinc-900 border border-zinc-700/80 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <button
              onClick={handleCreate}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-500 transition-colors cursor-pointer shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Generate {currentTemplate.label}
            </button>
          </div>

          {/* Directory of Saved Documents */}
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                Workspace Documents ({filteredDocs.length})
              </h3>
              <button
                type="button"
                onClick={handleGenerateBrandStarterKit}
                className="text-[10px] font-bold text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                title="Auto-create Proposal, Letterhead, Pitch Deck, Social Kit, Invoice"
              >
                + Full Suite
              </button>
            </div>
            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
              {filteredDocs.map((doc: any) => {
                const isActive = doc.id === openDocId;
                const tpl = templateFor(doc.documentType);
                return (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setOpenDocId(doc.id);
                      setDocStatus((doc.status as DocStatus) || "draft");
                      setExternalUrl(doc.content?.externalUrl || "");
                    }}
                    className={`w-full text-left rounded-2xl p-3 text-xs transition-all cursor-pointer ${
                      isActive
                        ? "bg-red-500/15 border border-red-500/40 text-white shadow-sm"
                        : "bg-zinc-900/50 border border-zinc-800/80 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-semibold uppercase text-red-400">
                        {tpl.label}
                      </span>
                      <span className="text-[9px] font-bold uppercase rounded-md bg-black/40 px-1.5 py-0.5 text-zinc-400">
                        {doc.status || "Draft"}
                      </span>
                    </div>
                    <p className="font-bold truncate mt-1">{doc.title}</p>
                  </button>
                );
              })}

              {filteredDocs.length === 0 && (
                <p className="text-xs text-zinc-500 py-3 text-center">
                  No documents in this category yet.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Document Dossier */}
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950/80 p-6 md:p-8 backdrop-blur-md shadow-xl flex flex-col justify-between space-y-6">
          {openDoc ? (
            <div className="space-y-6">
              {/* Dossier Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold tracking-widest text-red-400 uppercase">
                      {templateFor(openDoc.documentType).category} ·{" "}
                      {templateFor(openDoc.documentType).label}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <select
                      value={docStatus}
                      onChange={(e) => setDocStatus(e.target.value as DocStatus)}
                      className="rounded-full bg-zinc-900 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase cursor-pointer"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                      <option value="signed">Signed</option>
                      <option value="paid">Paid</option>
                      <option value="active">Active</option>
                    </select>
                  </div>
                  <h2 className="text-xl md:text-2xl font-bold text-white mt-1">
                    {openDoc.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSave}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer shadow-sm"
                  >
                    Save Changes
                  </button>
                  <button
                    onClick={handleDuplicate}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" /> Duplicate
                  </button>
                  <button
                    onClick={handleExportText}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    title="Export File"
                  >
                    <Download className="w-3.5 h-3.5" /> Export
                  </button>
                  <button
                    onClick={async () => {
                      await deleteBusinessDocument(openDoc.id);
                      setOpenDocId(null);
                      onNotify("Document archived.", "info");
                    }}
                    className="rounded-xl border border-zinc-800 p-2 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                    title="Archive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* External Link Pill if attached */}
              {openDoc.content?.externalUrl && (
                <div className="flex items-center gap-2 rounded-2xl bg-zinc-900/60 border border-zinc-800 p-3 text-xs">
                  <LinkIcon className="w-4 h-4 text-red-400 shrink-0" />
                  <span className="text-zinc-400">Attached Link:</span>
                  <a
                    href={openDoc.content.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-white hover:underline truncate flex items-center gap-1"
                  >
                    {openDoc.content.externalUrl}
                    <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500" />
                  </a>
                </div>
              )}

              {/* Printable High-Fidelity Pre-formatted Render */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 md:p-8 font-mono text-xs text-zinc-200 shadow-inner whitespace-pre-wrap leading-relaxed">
                {templateFor(openDoc.documentType).body({
                  ...(openDoc.content || {}),
                  ...form,
                })}
              </div>
            </div>
          ) : (
            <div className="py-20 text-center space-y-3">
              <FileText className="mx-auto w-12 h-12 text-zinc-600" />
              <h3 className="text-base font-bold text-white">No document selected</h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Select a document from the left directory or create an agency estimate, invoice, brief, or contract.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
