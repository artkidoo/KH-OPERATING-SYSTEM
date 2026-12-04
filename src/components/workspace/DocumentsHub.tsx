import React, { useState, useEffect, useMemo } from "react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import { useMembership } from "../../hooks/useMembership";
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
  Trash2,
  ArrowUpRight,
  Sparkles,
  FolderOpen,
} from "lucide-react";

type DocStatus = "draft" | "sent" | "signed" | "paid" | "active";

export function DocumentsHub({
  onNotify,
  onNavigateSection,
}: {
  onNotify: (m: string, t?: "success" | "info" | "error") => void;
  onNavigateSection?: (sec: string) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { identity } = useMembership();
  const {
    businessDocuments,
    projects,
    releases,
    activeRelease,
    overview,
    createBusinessDocument,
    updateBusinessDocument,
    deleteBusinessDocument,
    brandCore,
  } = useWorkspace();

  const isArtist = identity === "artist";

  const visibleTemplates = useMemo(
    () => DOC_TEMPLATES.filter((t) => t.tracks.includes(identity)),
    [identity]
  );

  const visibleCategories = useMemo(() => {
    const cats = Array.from(new Set(visibleTemplates.map((t) => t.category)));
    return ["All", ...cats];
  }, [visibleTemplates]);

  const [selectedType, setSelectedType] = useState<DocType>(
    isArtist ? "epk" : "company_profile"
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || "");
  const [openDocId, setOpenDocId] = useState<string | null>(
    businessDocuments[0]?.id || null
  );
  const [form, setForm] = useState<Record<string, string>>({});
  const [docStatus, setDocStatus] = useState<DocStatus>("draft");
  const [externalUrl, setExternalUrl] = useState<string>("");
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("All");

  useEffect(() => {
    const defaultType: DocType = isArtist ? "epk" : "company_profile";
    if (!visibleTemplates.some((t) => t.type === selectedType)) {
      setSelectedType(defaultType);
    }
    if (!visibleCategories.includes(activeCategoryFilter)) {
      setActiveCategoryFilter("All");
    }
  }, [isArtist, visibleTemplates, visibleCategories, selectedType, activeCategoryFilter]);

  const currentTemplate: DocTemplate = templateFor(selectedType);
  const openDoc = businessDocuments.find((d: { id: string }) => d.id === openDocId) || null;

  const primaryRelease = activeRelease || releases[0] || null;
  const artistMemory = overview?.creativeMemory;

  // Auto-fill template form using real Artist DNA / Release data or Brand DNA with honest placeholders
  const getPreloadedForm = (type: DocType): Record<string, string> => {
    const wsName = activeWorkspace?.name || (isArtist ? "Artist Workspace" : "Brand Co.");
    const brandName = brandCore?.brandName || wsName;
    const slug = (brandName || "workspace").toLowerCase().replace(/[^a-z0-9]/g, "") || "workspace";
    const tagline = brandCore?.tagline || (isArtist ? (artistMemory?.identitySummary || "Authentic Sonic Direction") : "Creative Operations & Brand Architecture");
    const paletteStr =
      brandCore?.colorPalette?.map((p) => `${p.name} (${p.hex})`).join(", ") ||
      "Obsidian Canvas (#09090B), Brand Accent, Chalk Neutral";
    const typographyStr = `${brandCore?.typography?.heading || brandCore?.typographyPairing?.heading || "Space Grotesk (Bold)"} + ${
      brandCore?.typography?.body || brandCore?.typographyPairing?.body || "Plus Jakarta Sans"
    }`;

    const artistName = primaryRelease?.artistName || wsName;
    const releaseTitle = primaryRelease?.title || "Upcoming Release";
    const releaseGenre = primaryRelease?.genre || activeWorkspace?.genreOrNiche || "Contemporary / Independent";
    const releaseDate = primaryRelease?.releaseDate || "TBD";

    switch (type) {
      case "epk":
        return {
          fromName: artistName,
          subject: `${artistName} — ${releaseTitle}`,
          genre: releaseGenre,
          streamingStats: "[Add verified streaming milestones, radio plays, or festival bookings]",
          details:
            activeWorkspace?.bio ||
            artistMemory?.coreNarrative ||
            artistMemory?.identitySummary ||
            "[Add artist biography, creative story, and selected press quotes.]",
        };
      case "schedule":
        return {
          fromName: artistName,
          subject: releaseTitle,
          targetDate: releaseDate,
          details:
            "T-21 Days: Lock master audio & 3000×3000px artwork; submit DSP editorial pitch\nT-14 Days: Publish smart pre-save link and teaser clips\nT-7 Days: Distribute EPK one-sheet to press & playlist curators\nRelease Day: Official DSP release & launch visuals\nT+14 Days: Follow-up visual / acoustic session rollout",
        };
      case "company_profile":
        return {
          companyName: brandName,
          tagline,
          foundedYear: "[Year Established · City / Region]",
          mission:
            brandCore?.positioning?.valueProposition ||
            "[Enter company mission statement and core value proposition.]",
          coreValues:
            "• Precision Craft: Deliberate quality across every deliverable.\n• Clear Communication: Structured reviews and shared visibility.\n• Consistent Execution: Cohesive brand presentation across channels.",
          capabilities:
            brandCore?.positioning?.uniqueSellingPoints?.join("\n") ||
            "• Brand Identity & Visual Systems\n• Executive Collateral & Business Documents\n• Campaign & Motion Production\n• Presentation & Launch Kits",
          leadership: "[Enter leadership team and key contacts]",
          contactInfo: `Email: contact@${slug}.com | Web: https://${slug}.com`,
        };
      case "brand_proposal":
      case "proposal":
        return {
          fromName: "KeedoHub Creative Studio",
          clientName: brandName,
          subject: `${brandName} — Brand & Creative Scope Proposal`,
          amount: "[Enter Proposed Budget]",
          validUntil: "30 days from issue",
          creativeDirection:
            "High-contrast, consistent visual direction grounded in Brand DNA, clear typographic hierarchy, and reusable collateral.",
          deliverables:
            "1. Brand Identity System (Vector Marks, Typography, Color Rules)\n2. Social Launch Kit (1:1 Posts, 9:16 Stories, 4:5 Carousels)\n3. Business Stationery & Document Templates\n4. Presentation Architecture",
          details: `Phase 1: Brand DNA Calibration for ${brandName}\nPhase 2: Visual System & Typography Finalization\nPhase 3: Collateral & Document Rollout`,
          timeline:
            "Phase 1: Discovery & Brief Alignment\nPhase 2: Design & Direction Review\nPhase 3: Collateral & Document Production\nPhase 4: QA Approval & Library Delivery",
        };
      case "quotation":
      case "quote":
        return {
          fromName: "KeedoHub Creative Studio",
          clientName: brandName,
          subject: `QUO-${new Date().getFullYear()}-001`,
          amount: "[Enter Total Quoted Amount]",
          validUntil: "14 days from issue",
          details:
            "1. Brand Identity System — [Enter Amount]\n2. Corporate Stationery Suite — [Enter Amount]\n3. Social Launch Package — [Enter Amount]\n4. Executive Pitch Deck Template — [Enter Amount]",
          paymentTerms:
            "• Agree milestone schedule prior to production kickoff.\n• Balance due upon final deliverable approval.\n• Includes structured studio revision rounds.",
        };
      case "invoice":
        return {
          fromName: brandName,
          clientName: "[Client / Bill-To Organization]",
          subject: `INV-${new Date().getFullYear()}-001`,
          amount: "[Enter Balance Due]",
          paymentDetails: "[Enter verified bank wire, ACH, or invoice payment link]",
          details: `1. Creative Production Deliverable — [Line Item Amount]\n2. Final Approved Asset Suite — [Line Item Amount]`,
        };
      case "letterhead":
        return {
          fromName: brandName,
          tagline,
          recipient: "[Recipient Name & Title]",
          subject: "[Letter Reference / Subject]",
          date: new Date().toLocaleDateString(),
          signatory: "[Authorized Signatory & Title]",
          details: `[Enter official correspondence for ${brandName}.]`,
        };
      case "capability_statement":
        return {
          companyName: brandName,
          coreCompetencies:
            "• Brand Strategy & Visual Systems\n• Digital Campaign & Creative Production\n• Executive Documents & Pitch Decks\n• Asset Governance & Brand Consistency",
          pastPerformance:
            "• [Add verified client engagements and systems delivered]\n• [Include documented delivery milestones]",
          differentiators:
            "• Centralized Brand DNA ensures consistent typography and color accuracy.\n• Managed production workflow with structured client reviews and permanent asset storage.",
          companyData: "[Enter Company Registration / Tax ID / Classification]",
          contactDetails: `Executive Office · contact@${slug}.com`,
        };
      case "business_presentation":
      case "company_presentation":
      case "presentation":
        return {
          presenter: brandName,
          fromName: brandName,
          clientName: "[Target Stakeholders / Partners]",
          audience: "[Executive Board / Strategic Partners]",
          subject: `${brandName} — Company & Strategy Presentation`,
          agenda:
            "1. Executive Overview & Problem Statement\n2. Market Opportunity\n3. Core Offerings & Capabilities\n4. Verified Traction & Case Studies\n5. Next Steps",
          slideNarrative:
            "Slide 1: Cover & Identity\nSlide 2: Who We Are\nSlide 3: Products & Services\nSlide 4: Case Studies\nSlide 5: Leadership & Governance\nSlide 6: Contact & Next Steps",
          details: `Slide 1: Vision & Positioning (${tagline})\nSlide 2: Audience Problem\nSlide 3: Core Value Proposition\nSlide 4: Offerings & Architecture\nSlide 5: Strategic Roadmap`,
        };
      case "media_kit":
        return {
          brandName,
          overview: `${brandName} builds cohesive creative experiences and partner-ready brand communications.`,
          audienceDemographics:
            "• [Enter primary age range and regions]\n• [Enter key audience interests and buyer profiles]",
          reachMetrics: "[Enter verified monthly impressions, subscribers, or engagement rate]",
          partnershipTiers:
            "Tier 1: Dedicated Feature & Social Integration\nTier 2: Multi-Format Campaign Rollout\nTier 3: Custom Marquee Sponsorship",
          rateCard: "[Enter standard partnership rates or 'Upon Request']",
          contactInfo: `press@${slug}.com`,
        };
      case "press_kit":
        return {
          brandName: isArtist ? artistName : brandName,
          headline: isArtist
            ? `${artistName} Announces "${releaseTitle}"`
            : `${brandName} Official Press Release`,
          date: new Date().toLocaleDateString(),
          pressReleaseBody: isArtist
            ? `[Share the story behind "${releaseTitle}", creative collaborators, and upcoming release milestones.]`
            : `[Draft official announcement details, launch timeline, and leadership commentary for ${brandName}.]`,
          mediaAssetsLinks:
            "Approved photography, cover artwork, and press materials are stored in the KeedoHub Workspace Library.",
          mediaContact: `press@${slug}.com`,
        };
      case "marketing_documents":
        return {
          campaignTitle: `${brandName} — Integrated Campaign Brief`,
          targetAudience: "[Define target customer segment]",
          keyMessaging: "[Define primary campaign message and call to action]",
          channelPlan:
            "• 9:16 Vertical Video Clips\n• 4:5 Editorial Carousels\n• Web & Social Banners\n• Email Announcements",
          kpis: "• [Enter target reach, engagement, or conversion KPIs]",
        };
      case "agreements":
      case "contract":
        return {
          title: isArtist ? "Creative Collaboration & Split Agreement" : "Master Creative Services Agreement",
          parties: isArtist
            ? `Between ${artistName} and [Collaborator / Producer Name]`
            : `Between [Service Provider] and ${brandName}`,
          fromName: isArtist ? artistName : "KeedoHub Creative Studio",
          clientName: isArtist ? "[Collaborator Name]" : brandName,
          subject: isArtist ? `${releaseTitle} — Rights & Split Schedule` : `${brandName} — Services Agreement`,
          amount: isArtist ? "[Enter Master / Publishing Split Percentages]" : "[Enter Commercial Fee]",
          effectiveDate: new Date().toLocaleDateString(),
          scope: isArtist
            ? `Master recording, production, and visual rights allocation for "${releaseTitle}".`
            : `Provision of creative production deliverables for ${brandName}.`,
          ipTerms:
            "Upon satisfaction of agreed terms, intellectual property and usage rights apply strictly as recorded in this schedule.",
          confidentiality:
            "All unreleased audio, artwork, pricing, and business materials remain confidential unless approved for release.",
          signatures: `Party A: ____________________  Party B: ____________________`,
          details: "1. Deliverable & credit schedule\n2. Rights / split allocation\n3. Confidentiality obligations.",
        };
      case "social_kit":
        return {
          fromName: isArtist ? artistName : brandName,
          subject: isArtist ? `${releaseTitle} — Social Launch Kit` : `${brandName} — Social Media Kit`,
          contentPillars:
            brandCore?.contentPillars?.join(", ") ||
            (isArtist ? "Release Teasers, Studio Behind-the-Scenes, Lyric Stories" : "Brand Story, Offers, Editorial Highlights"),
          palette: paletteStr,
          details: `1. 1:1 Feed Posts (1080×1080)\n2. 9:16 Vertical Stories & Reels (1080×1920)\n3. 4:5 Portrait Carousels (1080×1350)\n4. Typography: ${typographyStr}`,
        };
      case "guidelines":
        return {
          fromName: isArtist ? artistName : brandName,
          subject: tagline,
          palette: paletteStr,
          typography: typographyStr,
          details:
            "Maintain generous negative space, consistent margins, high contrast, and approved typography across all digital and print formats.",
        };
      default:
        return {};
    }
  };

  useEffect(() => {
    if (openDoc) {
      setForm(openDoc.content || {});
      setDocStatus((openDoc.status as DocStatus) || "draft");
      setExternalUrl(openDoc.content?.externalUrl || "");
    }
  }, [openDocId, openDoc]);

  const handleTypeChange = (type: DocType) => {
    setSelectedType(type);
    setForm(getPreloadedForm(type));
  };

  const trackDocTypes = useMemo(
    () => new Set<string>(visibleTemplates.map((t) => t.type)),
    [visibleTemplates]
  );

  const filteredDocs = businessDocuments.filter((d: { documentType: string }) => {
    if (!trackDocTypes.has(d.documentType) && d.documentType !== "brief") {
      return false;
    }
    if (activeCategoryFilter === "All") return true;
    const tpl = templateFor(d.documentType);
    return tpl.category === activeCategoryFilter;
  });

  const handleGenerateStarterKit = async () => {
    const types: DocType[] = isArtist
      ? ["epk", "schedule", "press_kit"]
      : [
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
      const labelBase = isArtist
        ? primaryRelease?.title || activeWorkspace?.name || "Artist"
        : brandCore?.brandName || activeWorkspace?.name || "Brand Co.";

      for (const t of types) {
        const tpl = templateFor(t);
        const prefill = getPreloadedForm(t);
        await createBusinessDocument({
          documentType: t,
          title: `${tpl.label} — ${labelBase}`,
          status: "active",
          projectId: selectedProjectId || undefined,
          content: prefill,
        } as never);
      }
      onNotify(
        isArtist
          ? "Generated Artist Release Document Starter Pack (EPK, Release Schedule, Press Kit)."
          : "Generated Business Document Starter Suite (11 templates prefilled from Brand DNA).",
        "success"
      );
    } catch {
      onNotify("Error generating starter documents", "error");
    }
  };

  const handleCreate = async () => {
    try {
      const title = `${currentTemplate.label} — ${
        projects.find((p) => p.id === selectedProjectId)?.title ||
        (isArtist ? primaryRelease?.title : brandCore?.brandName) ||
        activeWorkspace?.name ||
        "General"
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
    } catch {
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
    } catch {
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
      <div className="bento-card p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-red-600 dark:text-red-500 uppercase">
              {isArtist ? "ARTIST PRESS & RELEASE DOCUMENTS" : "STUDIO-PRODUCED BUSINESS DOCUMENTS"}
            </span>
            <h1 className="mt-1 text-2xl md:text-3xl font-bold text-[var(--bento-text)] tracking-tight">
              Documents
            </h1>
            <p className="mt-1 text-xs text-[var(--bento-muted)] max-w-2xl">
              {isArtist
                ? "Prepare your artist EPK one-sheets, release rollout schedules, press releases, visual guidelines, and split agreements."
                : "Create and maintain structured company profiles, proposals, quotations, invoices, letterheads, and pitch outlines synced with your Brand DNA."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateSection && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateSection("creative-department")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-theme-accent px-3.5 py-2 text-xs font-bold hover:brightness-110 transition-all cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Request Custom Design
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection("my-work")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  My Work & Library
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-[var(--bento-border)] pt-4">
          {visibleCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategoryFilter(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                activeCategoryFilter === cat
                  ? "bg-theme-accent shadow-sm"
                  : "bg-[var(--bento-elevated)] border border-[var(--bento-border)] text-[var(--bento-muted)] hover:text-[var(--bento-text)]"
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
          <div className="bento-card p-5 space-y-4 shadow-md">
            <h3 className="text-sm font-bold text-[var(--bento-text)] flex items-center gap-2">
              <FileText className="w-4 h-4 text-red-500" />
              New Document Generator
            </h3>

            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-semibold text-[var(--bento-text)]">
                Document Template
              </label>
              <button
                type="button"
                onClick={() => setForm(getPreloadedForm(selectedType))}
                className="text-[10px] font-bold text-red-600 dark:text-red-400 hover:underline transition-colors cursor-pointer"
              >
                Auto-fill from {isArtist ? "Artist DNA" : "Brand DNA"}
              </button>
            </div>
            <div>
              <select
                value={selectedType}
                onChange={(e) => handleTypeChange(e.target.value as DocType)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-red-500 cursor-pointer"
              >
                {visibleTemplates.map((t) => (
                  <option key={t.type} value={t.type}>
                    [{t.category}] {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--bento-text)] mb-1">
                Attach to Project
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs font-semibold text-[var(--bento-text)] focus:outline-none focus:border-red-500 cursor-pointer"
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
                  <label className="block text-[10px] font-bold text-[var(--bento-muted)] uppercase tracking-wider mb-1">
                    {f.label}
                  </label>
                  {f.multiline ? (
                    <textarea
                      value={form[f.key] || ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || f.label}
                      rows={3}
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500"
                    />
                  ) : (
                    <input
                      type="text"
                      value={form[f.key] || ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || f.label}
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500"
                    />
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[var(--bento-muted)] uppercase tracking-wider mb-1">
                External Link or Attachment URL (Optional)
              </label>
              <input
                type="text"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] placeholder-[var(--bento-subtle)] focus:outline-none focus:border-red-500"
              />
            </div>

            <button
              type="button"
              onClick={handleCreate}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-theme-accent px-4 py-2.5 text-xs font-bold hover:brightness-110 transition-all cursor-pointer shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Generate {currentTemplate.label}
            </button>
          </div>

          {/* Directory of Saved Documents */}
          <div className="bento-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[var(--bento-muted)] uppercase tracking-wider">
                Workspace Documents ({filteredDocs.length})
              </h3>
              <button
                type="button"
                onClick={handleGenerateStarterKit}
                className="text-[10px] font-bold text-red-600 dark:text-red-400 hover:underline transition-colors cursor-pointer"
                title={isArtist ? "Create EPK, Release Schedule, and Press Kit" : "Create full corporate document suite"}
              >
                + Starter Pack
              </button>
            </div>
            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
              {filteredDocs.map((doc: { id: string; documentType: string; status?: string; title: string; content?: { externalUrl?: string } }) => {
                const isActive = doc.id === openDocId;
                const tpl = templateFor(doc.documentType);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setOpenDocId(doc.id);
                      setDocStatus((doc.status as DocStatus) || "draft");
                      setExternalUrl(doc.content?.externalUrl || "");
                    }}
                    className={`w-full text-left rounded-2xl p-3 text-xs transition-all cursor-pointer border ${
                      isActive
                        ? "bg-red-500/15 border-red-500/40 text-[var(--bento-text)] shadow-sm"
                        : "bg-[var(--bento-elevated)] border-[var(--bento-border)] text-[var(--bento-text)] hover:border-red-500/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-semibold uppercase text-red-600 dark:text-red-400">
                        {tpl.label}
                      </span>
                      <span className="text-[9px] font-bold uppercase rounded-md border border-[var(--bento-border)] bg-[var(--bento-card)] px-1.5 py-0.5 text-[var(--bento-muted)]">
                        {doc.status || "Draft"}
                      </span>
                    </div>
                    <p className="font-bold truncate mt-1">{doc.title}</p>
                  </button>
                );
              })}

              {filteredDocs.length === 0 && (
                <p className="text-xs text-[var(--bento-muted)] py-3 text-center">
                  No documents in this category yet.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Document Dossier */}
        <div className="bento-card p-6 md:p-8 shadow-xl flex flex-col justify-between space-y-6">
          {openDoc ? (
            <div className="space-y-6">
              {/* Dossier Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--bento-border)] pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold tracking-widest text-red-600 dark:text-red-400 uppercase">
                      {templateFor(openDoc.documentType).category} ·{" "}
                      {templateFor(openDoc.documentType).label}
                    </span>
                    <span className="text-[var(--bento-subtle)]">·</span>
                    <select
                      value={docStatus}
                      onChange={(e) => setDocStatus(e.target.value as DocStatus)}
                      className="rounded-full bg-[var(--bento-input)] border border-[var(--bento-border)] px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase cursor-pointer"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                      <option value="signed">Signed</option>
                      <option value="paid">Paid</option>
                      <option value="active">Active</option>
                    </select>
                  </div>
                  <h2 className="text-xl md:text-2xl font-bold text-[var(--bento-text)] mt-1">
                    {openDoc.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer shadow-sm"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={handleExportText}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] px-3 py-2 text-xs font-bold text-[var(--bento-text)] hover:border-red-500/40 transition-colors cursor-pointer"
                    title="Export File"
                  >
                    <Download className="w-3.5 h-3.5" /> Export
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteBusinessDocument(openDoc.id);
                      setOpenDocId(null);
                      onNotify("Document archived.", "info");
                    }}
                    className="rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-2 text-[var(--bento-muted)] hover:text-red-500 transition-colors cursor-pointer"
                    title="Archive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* External Link Pill if attached */}
              {openDoc.content?.externalUrl && (
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] p-3 text-xs">
                  <LinkIcon className="w-4 h-4 text-red-500 shrink-0" />
                  <span className="text-[var(--bento-muted)]">Attached Link:</span>
                  <a
                    href={openDoc.content.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[var(--bento-text)] hover:underline truncate flex items-center gap-1"
                  >
                    {openDoc.content.externalUrl}
                    <ArrowUpRight className="w-3.5 h-3.5 text-[var(--bento-subtle)]" />
                  </a>
                </div>
              )}

              {/* Printable Pre-formatted Render */}
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-6 md:p-8 font-mono text-xs text-[var(--bento-text)] shadow-inner whitespace-pre-wrap leading-relaxed">
                {templateFor(openDoc.documentType).body({
                  ...(openDoc.content || {}),
                  ...form,
                })}
              </div>
            </div>
          ) : (
            <div className="py-20 text-center space-y-3">
              <FileText className="mx-auto w-12 h-12 text-[var(--bento-subtle)]" />
              <h3 className="text-base font-bold text-[var(--bento-text)]">No document selected</h3>
              <p className="text-xs text-[var(--bento-muted)] max-w-sm mx-auto">
                {isArtist
                  ? "Select a document from your directory or generate an EPK one-sheet, release schedule, or press release."
                  : "Select a document from the left directory or generate a company profile, proposal, quotation, invoice, or agreement."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
