import React from "react";
import {
  BusinessDocumentTemplate,
  DocumentDesignFamily,
  DocumentPageFormat,
} from "../../data/businessDocuments";
import {
  computeFinancialSummary,
  formatMoney,
  isSafeHttpOrDataImageUrl,
  parseRolloutMilestones,
  parseSplitSheet,
  resolveDocumentArchetype,
  resolveVisualTokens,
} from "../../data/documentLayoutSpecs";
import { DocumentIdentityContextDto } from "../../services/api";
import { ArtistEpkPublication } from "./ArtistEpkPublication";
import { ReleaseEpkPublication } from "./ReleaseEpkPublication";

interface DocumentRendererProps {
  template: BusinessDocumentTemplate;
  values?: Record<string, string>;
  identityContext?: Partial<DocumentIdentityContextDto> | Record<string, any> | null;
  designFamily?: DocumentDesignFamily | string;
  pageFormat?: DocumentPageFormat | string;
  mode?: "thumbnail" | "full";
  watermarked?: boolean;
  documentId?: string;
  approvedAt?: string;
  updatedAt?: string;
  activePage?: number | "all";
  onEditMissing?: (hint?: string) => void;
}

export const DocumentRenderer: React.FC<DocumentRendererProps> = ({
  template,
  values = {},
  identityContext,
  designFamily,
  pageFormat,
  mode = "full",
  watermarked = false,
  documentId,
  approvedAt,
  updatedAt,
  activePage = "all",
  onEditMissing,
}) => {
  const tokens = resolveVisualTokens(template, identityContext, designFamily);
  const archetype = resolveDocumentArchetype(template.id, template.documentType);
  const isThumb = mode === "thumbnail";
  const accent = tokens.accent;
  const secondary = tokens.secondary;
  const ctx = (identityContext || {}) as Record<string, any>;

  const displayName =
    ctx.displayName || values.organizationName || values.stageName || "KeedoHub Workspace";
  const ownerName = ctx.ownerName || values.issuedBy || "Authorized Signatory";
  const currency = values.currency || ctx.currency || "USD";
  const refNum = values.reference || documentId || "DRAFT-01";
  const issueDate =
    values.date ||
    values.effectiveDate ||
    values.dispatchDate ||
    (approvedAt ? approvedAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
  const fmtLabel = String(pageFormat || template.pageFormat || "A4");

  const getVal = (key: string, fallbackKey?: string): string => {
    const direct = values[key];
    if (direct && direct.trim()) return direct;
    if (fallbackKey && values[fallbackKey]?.trim()) return values[fallbackKey];
    const field = (template.fields || []).find((f) => f.key === key);
    return field?.placeholder || "";
  };

  // Surface styling per family & archetype
  const isDark = archetype.isDarkTheme;
  const surfaceBg = isDark ? "#111216" : tokens.family.surfaceTint;
  const ink = isDark ? "#F8FAFC" : tokens.family.inkColor;
  const mutedInk = isDark ? "#94A3B8" : "#64748B";
  const hairline = isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)";

  // Thumbnail compact specimen preview that clearly differentiates every archetype visually
  if (isThumb) {
    if (archetype.id === "artist-epk" || archetype.id === "artist-release-onesheet") {
      const isRelease = archetype.id === "artist-release-onesheet";
      const thumbImg = isRelease
        ? (isSafeHttpOrDataImageUrl(ctx.releaseCoverUrl) ? ctx.releaseCoverUrl : "")
        : (isSafeHttpOrDataImageUrl(ctx.logoUrl) ? ctx.logoUrl : "") ||
          (Array.isArray(ctx.approvedImages)
            ? ctx.approvedImages.find((im: any) => isSafeHttpOrDataImageUrl(im?.url))?.url
            : "") ||
          (Array.isArray(ctx.discographyItems)
            ? ctx.discographyItems.find((d: any) => isSafeHttpOrDataImageUrl(d?.coverUrl))?.coverUrl
            : "") ||
          "";
      const heroTitle = isRelease
        ? String(values.releaseTitle || ctx.releaseTitle || "Release EPK")
        : String(values.stageName || ctx.displayName || "Artist EPK");
      const heroSub = isRelease
        ? String(ctx.releaseArtistName || ctx.displayName || "")
        : String(values.headline || ctx.tagline || ctx.sector || "Electronic Press Kit");
      const initials = heroTitle
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w: string) => w[0]?.toUpperCase() || "")
        .join("") || "KH";

      return (
        <div
          className="relative overflow-hidden select-none border border-white/15 bg-[#080808] text-[#F5F2EB] aspect-[4/3] sm:aspect-[210/148] flex flex-col justify-between"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          <div className="h-[2.5px] w-full bg-[#FF1E1E] shrink-0" />
          {thumbImg && (
            <img
              src={thumbImg}
              alt={heroTitle}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: thumbImg
                ? "linear-gradient(180deg, rgba(8,8,8,0.52) 0%, rgba(8,8,8,0.28) 42%, rgba(8,8,8,0.92) 100%)"
                : "radial-gradient(circle at 80% 20%, rgba(255,30,30,0.16), transparent 55%)",
            }}
          />
          {!thumbImg && (
            <div
              className="absolute right-3 bottom-6 text-5xl sm:text-6xl font-semibold leading-none text-white/10 pointer-events-none"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              {initials}
            </div>
          )}

          <div className="relative z-10 px-2.5 sm:px-3 pt-2 flex items-center justify-between gap-1 font-mono text-[7px] sm:text-[8px] uppercase tracking-[0.18em]">
            <span className="text-[#FF1E1E] font-bold truncate">
              {isRelease ? "AR-04 · 4P" : "AR-01 · 8P"}
            </span>
            <span className="text-white/60 shrink-0">
              {isRelease ? "RELEASE EPK" : "ARTIST EPK"}
            </span>
          </div>

          <div className="relative z-10 px-2.5 sm:px-3 pb-2.5 space-y-0.5 mt-auto">
            {heroSub && (
              <div className="text-[8px] sm:text-[9px] text-white/70 truncate font-mono uppercase tracking-[0.12em]">
                {heroSub}
              </div>
            )}
            <div
              className="text-base sm:text-xl font-semibold leading-[0.98] tracking-tight text-[#F5F2EB] line-clamp-2"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              {heroTitle}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="relative overflow-hidden rounded-lg border border-black/15 shadow-sm select-none p-3.5 text-[10px]"
        style={{
          backgroundColor: surfaceBg,
          color: ink,
          borderTopWidth: "4px",
          borderTopColor: accent,
          fontFamily: tokens.bodyFont,
        }}
      >
        {watermarked && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            <span
              className="font-mono font-bold uppercase tracking-[0.24em] -rotate-24 opacity-15 text-[11px]"
              style={{ color: isDark ? "#FFFFFF" : "#0F172A" }}
            >
              PREVIEW
            </span>
          </div>
        )}

        <div className="relative z-10 space-y-2">
          <div className="flex items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-wider" style={{ color: mutedInk }}>
            <span className="truncate font-bold" style={{ color: accent }}>
              {archetype.classificationCode}
            </span>
            <span className="truncate">{fmtLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            {archetype.layoutMode === "commercial-proposal" && (
              <div className="w-1.5 h-8 rounded-xs shrink-0" style={{ backgroundColor: accent }} />
            )}
            <div className="min-w-0 flex-1">
              <div
                className="font-bold text-xs leading-tight truncate"
                style={{ fontFamily: tokens.headingFont }}
              >
                {values.title || values.trackTitle || values.headline || template.name}
              </div>
              <div className="text-[9px] truncate mt-0.5" style={{ color: mutedInk }}>
                {displayName}
              </div>
            </div>
          </div>

          {/* Archetype Mini Structural Skeleton */}
          {(archetype.layoutMode === "financial-table" ||
            archetype.layoutMode === "rollout-matrix" ||
            archetype.layoutMode === "split-ledger") && (
            <div className="border rounded-xs overflow-hidden" style={{ borderColor: hairline }}>
              <div className="grid grid-cols-3 gap-1 px-1.5 py-1 text-[7px] font-mono uppercase text-white" style={{ backgroundColor: "#0F172A" }}>
                <span>Item</span>
                <span className="text-right">Qty/%</span>
                <span className="text-right">Value</span>
              </div>
              <div className="grid grid-cols-3 gap-1 px-1.5 py-1 text-[8px] border-t" style={{ borderColor: hairline }}>
                <span className="truncate opacity-80">Line 01</span>
                <span className="text-right font-mono opacity-70">{archetype.layoutMode === "split-ledger" ? "50%" : "1"}</span>
                <span className="text-right font-mono font-bold" style={{ color: accent }}>—</span>
              </div>
              <div className="grid grid-cols-3 gap-1 px-1.5 py-1 text-[8px] border-t" style={{ borderColor: hairline }}>
                <span className="truncate opacity-80">Line 02</span>
                <span className="text-right font-mono opacity-70">{archetype.layoutMode === "split-ledger" ? "50%" : "1"}</span>
                <span className="text-right font-mono font-bold" style={{ color: accent }}>—</span>
              </div>
            </div>
          )}

          {archetype.layoutMode === "stationery-suite" && (
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-xs p-1.5 text-[7px] text-white" style={{ backgroundColor: secondary, borderTop: `2px solid ${accent}` }}>
                <div className="font-bold truncate">{displayName}</div>
                <div className="opacity-70">Front 3.5×2"</div>
              </div>
              <div className="rounded-xs p-1.5 text-[7px] border" style={{ borderColor: hairline, borderLeft: `2px solid ${accent}` }}>
                <div className="font-bold truncate">{ownerName}</div>
                <div className="opacity-70">Reverse</div>
              </div>
            </div>
          )}

          {(archetype.layoutMode === "legal-covenant" ||
            archetype.layoutMode === "performance-contract") && (
            <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: hairline }}>
              <div className="text-[8px] font-mono uppercase font-bold" style={{ color: accent }}>
                Clauses I–IV · Dual Execution
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="border-t pt-0.5 text-[7px]" style={{ borderColor: mutedInk }}>Party A Sign</div>
                <div className="border-t pt-0.5 text-[7px]" style={{ borderColor: mutedInk }}>Party B Sign</div>
              </div>
            </div>
          )}

          {archetype.layoutMode === "settlement-voucher" && (
            <div className="flex items-center justify-between rounded-xs px-2 py-1.5 border" style={{ borderColor: hairline, borderLeft: `3px solid ${accent}` }}>
              <span className="font-mono text-[8px] font-bold">SETTLEMENT</span>
              <span className="font-mono text-[8px] font-bold text-emerald-600 border border-emerald-500/50 px-1 rounded-xs">PAID</span>
            </div>
          )}

          {(archetype.layoutMode === "letterhead" ||
            archetype.layoutMode === "editorial-profile" ||
            archetype.layoutMode === "editorial-monograph" ||
            archetype.layoutMode === "artist-epk-spread" ||
            archetype.layoutMode === "press-wire" ||
            archetype.layoutMode === "technical-rider" ||
            archetype.layoutMode === "commercial-proposal") && (
            <div className="space-y-1 pt-1 border-t" style={{ borderColor: hairline }}>
              <div className="h-1.5 rounded-xs w-5/6 opacity-25" style={{ backgroundColor: ink }} />
              <div className="h-1.5 rounded-xs w-4/6 opacity-20" style={{ backgroundColor: ink }} />
              <div className="flex items-center justify-between pt-1 text-[8px] font-mono" style={{ color: mutedInk }}>
                <span>{archetype.defaultBadge}</span>
                <span style={{ color: accent }}>{issueDate}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Flagship multi-page art-directed publications
  if (archetype.id === "artist-epk") {
    return (
      <ArtistEpkPublication
        identityContext={identityContext}
        values={values}
        activePage={activePage}
        onEditMissing={onEditMissing}
        documentId={documentId}
        updatedAt={updatedAt || approvedAt}
      />
    );
  }

  if (archetype.id === "artist-release-onesheet") {
    return (
      <ReleaseEpkPublication
        identityContext={identityContext}
        values={values}
        activePage={activePage}
        onEditMissing={onEditMissing}
        documentId={documentId}
        updatedAt={updatedAt || approvedAt}
      />
    );
  }

  // FULL BESPOKE RENDERING FOR REMAINING TEMPLATES
  const renderLogoOrMonogram = () =>
    isSafeHttpOrDataImageUrl(ctx.logoUrl) ? (
      <img
        src={ctx.logoUrl}
        alt={`${displayName} mark`}
        className="w-11 h-11 rounded-md object-contain bg-white/80 p-0.5 border border-black/10"
      />
    ) : (
      <div
        className="w-11 h-11 rounded-md flex items-center justify-center font-bold text-sm text-white shrink-0"
        style={{ backgroundColor: accent, fontFamily: tokens.headingFont }}
      >
        {String(displayName).slice(0, 2).toUpperCase()}
      </div>
    );

  const renderDualSignatures = (leftName: string, leftSub: string, rightName: string, rightSub: string) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 mt-4 border-t" style={{ borderColor: hairline }}>
      <div>
        <div className="h-8 border-b" style={{ borderColor: "#475569" }} />
        <div className="mt-1.5 font-bold text-xs">{leftName}</div>
        <div className="text-[10px]" style={{ color: mutedInk }}>{leftSub}</div>
      </div>
      <div>
        <div className="h-8 border-b" style={{ borderColor: "#475569" }} />
        <div className="mt-1.5 font-bold text-xs">{rightName}</div>
        <div className="text-[10px]" style={{ color: mutedInk }}>{rightSub}</div>
      </div>
    </div>
  );

  const renderFullBody = () => {
    switch (archetype.layoutMode) {
      case "letterhead":
        return (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {renderLogoOrMonogram()}
                <div>
                  <h2 className="text-xl font-bold leading-tight" style={{ fontFamily: tokens.headingFont }}>
                    {displayName}
                  </h2>
                  <p className="text-[11px] mt-0.5" style={{ color: mutedInk }}>
                    {getVal("headerLine", "tagline") || ctx.tagline || ctx.sector}
                  </p>
                </div>
              </div>
              <div className="text-[11px] sm:text-right leading-relaxed" style={{ color: mutedInk }}>
                {ctx.email && <div>{ctx.email}</div>}
                {ctx.phone && <div>{ctx.phone}</div>}
                {ctx.website && <div>{ctx.website}</div>}
                {ctx.address && <div>{ctx.address}</div>}
              </div>
            </div>
            <div className="h-0.5 w-full" style={{ background: `linear-gradient(90deg, ${accent}, ${secondary})` }} />
            <div className="flex items-center justify-between font-mono text-[10px]" style={{ color: mutedInk }}>
              <span>REF: {refNum}</span>
              <span>DATE: {issueDate}</span>
            </div>
            <div className="min-h-[220px] space-y-4 text-xs leading-relaxed">
              {values.salutation && <p className="font-semibold">{values.salutation}</p>}
              <div className="whitespace-pre-line">{getVal("body")}</div>
              <div className="pt-6 space-y-1">
                <p className="font-medium">{values.signoff || "Sincerely,"}</p>
                <div className="w-40 h-7 border-b" style={{ borderColor: "#475569" }} />
                <p className="font-bold">{ownerName}</p>
                <p className="text-[10px]" style={{ color: mutedInk }}>{displayName}</p>
              </div>
            </div>
            <div className="pt-3 border-t text-center text-[10px] tracking-wide" style={{ borderColor: hairline, color: mutedInk }}>
              {getVal("footerLine") || [ctx.registrationNumber && `Reg: ${ctx.registrationNumber}`, ctx.taxId && `Tax ID: ${ctx.taxId}`, ctx.address].filter(Boolean).join(" • ") || displayName}
            </div>
          </div>
        );

      case "editorial-profile":
        return (
          <div className="space-y-5">
            <div className="pb-4 border-b-2" style={{ borderColor: accent }}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
                {archetype.classificationCode} · {ctx.sector || getVal("sector")}
              </div>
              <h2 className="text-2xl font-bold mt-1" style={{ fontFamily: tokens.headingFont }}>
                {displayName}
              </h2>
              <p className="text-xs mt-1" style={{ color: mutedInk }}>
                {getVal("tagline") || ctx.tagline}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-2 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-2" style={{ borderColor: hairline, color: accent }}>
                    Executive Overview
                  </h3>
                  <p className="text-xs leading-relaxed whitespace-pre-line">{getVal("overview") || ctx.bio || "—"}</p>
                </div>
                {getVal("mission") && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider pb-1 border-b mb-2" style={{ borderColor: hairline, color: accent }}>
                      Mission &amp; Mandate
                    </h3>
                    <p className="text-xs leading-relaxed whitespace-pre-line">{getVal("mission")}</p>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <div className="rounded-md border p-3" style={{ borderColor: hairline, backgroundColor: "rgba(15,23,42,0.03)" }}>
                  <div className="font-mono text-[9px] font-bold uppercase tracking-wider mb-1.5" style={{ color: accent }}>
                    Core Capabilities
                  </div>
                  <div className="text-[11px] leading-relaxed whitespace-pre-line">{getVal("services") || ctx.services || "—"}</div>
                </div>
                {getVal("leadership") && (
                  <div className="rounded-md border p-3" style={{ borderColor: hairline, backgroundColor: "rgba(15,23,42,0.03)" }}>
                    <div className="font-mono text-[9px] font-bold uppercase tracking-wider mb-1.5" style={{ color: accent }}>
                      Leadership
                    </div>
                    <div className="text-[11px] leading-relaxed whitespace-pre-line">{getVal("leadership")}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );

      case "commercial-proposal":
        return (
          <div className="flex gap-4">
            <div
              className="w-5 shrink-0 rounded-xs flex flex-col justify-between items-center py-3 text-white font-mono text-[8px] font-bold tracking-widest uppercase"
              style={{ backgroundColor: accent }}
            >
              <span className="[writing-mode:vertical-rl] rotate-180">{archetype.classificationCode}</span>
              <span className="[writing-mode:vertical-rl] rotate-180">{displayName}</span>
            </div>
            <div className="flex-1 min-w-0 space-y-4">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
                  {archetype.classificationLabel} · VALID: {getVal("validity") || "30 Days"}
                </div>
                <h2 className="text-xl font-bold mt-1" style={{ fontFamily: tokens.headingFont }}>
                  {getVal("title") || template.name}
                </h2>
                {getVal("clientName") || getVal("recipientName") ? (
                  <p className="text-xs mt-1" style={{ color: mutedInk }}>
                    Prepared for <strong style={{ color: ink }}>{getVal("clientName") || getVal("recipientName")}</strong>
                  </p>
                ) : null}
              </div>
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                  01 · Strategic Objective &amp; Summary
                </div>
                <p className="text-xs whitespace-pre-line leading-relaxed">
                  {getVal("summary") || getVal("executiveSummary") || ctx.valueProposition || ctx.bio || "—"}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                    02 · Scope &amp; Deliverables
                  </div>
                  <p className="text-[11px] whitespace-pre-line leading-relaxed">{getVal("scope") || "—"}</p>
                </div>
                <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                    03 · Rollout &amp; Milestones
                  </div>
                  <p className="text-[11px] whitespace-pre-line leading-relaxed">{getVal("timeline") || "—"}</p>
                </div>
              </div>
              <div className="rounded-md p-3.5" style={{ backgroundColor: "rgba(15,23,42,0.04)", borderLeft: `4px solid ${accent}` }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                  04 · Commercial Investment &amp; Terms
                </div>
                <p className="text-xs whitespace-pre-line font-medium">
                  {getVal("pricing") || getVal("investment") || getVal("paymentTerms") || "As itemized in approved brief."}
                </p>
              </div>
              {renderDualSignatures(
                ownerName,
                `For ${displayName}`,
                getVal("clientName") || getVal("recipientName") || "Client Authorized Signatory",
                "Acceptance Signature"
              )}
            </div>
          </div>
        );

      case "financial-table": {
        const summary = computeFinancialSummary(getVal("lineItems"), getVal("taxRate"), currency);
        const isInv = archetype.id === "brand-invoice";
        const isPo = archetype.id === "brand-purchase-order";
        return (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between gap-4 pb-3 border-b-2" style={{ borderColor: "#0F172A" }}>
              <div>
                <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                  {archetype.classificationCode}
                </div>
                <h2 className="text-lg font-bold" style={{ fontFamily: tokens.headingFont }}>{displayName}</h2>
                <p className="text-[11px]" style={{ color: mutedInk }}>
                  {[ctx.address, ctx.email, ctx.phone].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="sm:text-right space-y-0.5 text-[11px]">
                <div className="font-bold text-sm tracking-wider uppercase" style={{ color: accent }}>{archetype.defaultBadge}</div>
                <div className="font-mono">Ref: <strong>{refNum}</strong></div>
                <div className="font-mono">Date: <strong>{issueDate}</strong></div>
                {(getVal("dueDate") || getVal("validUntil")) && (
                  <div className="font-mono">
                    {isInv ? "Due" : "Valid Until"}: <strong>{getVal("dueDate") || getVal("validUntil")}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                  {isPo ? "Vendor / Supplier" : "Billed / Quoted To"}
                </div>
                <div className="font-bold text-xs">{getVal("clientName") || "Client Organization"}</div>
                {getVal("clientEmail") && <div className="text-[11px]" style={{ color: mutedInk }}>{getVal("clientEmail")}</div>}
              </div>
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                  {isPo ? "Deliver To" : "Issuing Entity"}
                </div>
                <div className="font-bold text-xs">{displayName}</div>
                <div className="text-[11px]" style={{ color: mutedInk }}>{ctx.website || ctx.email || "—"}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-md border" style={{ borderColor: hairline }}>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white font-mono text-[9px] uppercase tracking-wider">
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((r, idx) => (
                    <tr key={idx} className="border-t" style={{ borderColor: hairline }}>
                      <td className="py-2 px-3">{r.description}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.qty}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{formatMoney(r.unitPrice, summary.currency)}</td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatMoney(r.lineTotal, summary.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-start">
              <div className="sm:col-span-3 space-y-2 text-[11px]">
                {(getVal("bankDetails") || ctx.bankSummary) && (
                  <div>
                    <div className="font-mono text-[9px] font-bold uppercase" style={{ color: accent }}>Remittance Instructions</div>
                    <p className="whitespace-pre-line">{getVal("bankDetails") || ctx.bankSummary}</p>
                  </div>
                )}
                {(getVal("notes") || getVal("deliveryTerms")) && (
                  <div>
                    <div className="font-mono text-[9px] font-bold uppercase" style={{ color: accent }}>Terms &amp; Notes</div>
                    <p className="whitespace-pre-line">{getVal("notes") || getVal("deliveryTerms")}</p>
                  </div>
                )}
              </div>
              <div className="sm:col-span-2 rounded-md border overflow-hidden text-xs tabular-nums" style={{ borderColor: hairline }}>
                <div className="flex justify-between px-3 py-1.5 border-b" style={{ borderColor: hairline }}>
                  <span style={{ color: mutedInk }}>Subtotal</span>
                  <span>{formatMoney(summary.subtotal, summary.currency)}</span>
                </div>
                <div className="flex justify-between px-3 py-1.5 border-b" style={{ borderColor: hairline }}>
                  <span style={{ color: mutedInk }}>Tax ({summary.taxRatePct}%)</span>
                  <span>{formatMoney(summary.taxAmount, summary.currency)}</span>
                </div>
                <div className="flex justify-between px-3 py-2 font-bold text-white" style={{ backgroundColor: accent }}>
                  <span>Grand Total</span>
                  <span>{formatMoney(summary.grandTotal, summary.currency)}</span>
                </div>
              </div>
            </div>
          </div>
        );
      }

      case "settlement-voucher":
        return (
          <div className="space-y-4">
            <div className="flex items-start justify-between border-b-2 pb-3" style={{ borderColor: "#0F172A" }}>
              <div>
                <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                  {archetype.classificationCode} · SETTLEMENT VOUCHER
                </div>
                <h2 className="text-lg font-bold" style={{ fontFamily: tokens.headingFont }}>{displayName}</h2>
              </div>
              <div className="border-2 border-emerald-600 text-emerald-700 font-mono font-extrabold text-xs px-3 py-1 rounded-xs -rotate-3">
                PAID · VERIFIED
              </div>
            </div>
            <div className="rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ backgroundColor: "rgba(15,23,42,0.04)", borderLeft: `4px solid ${accent}` }}>
              <div>
                <div className="font-mono text-[9px] font-bold uppercase" style={{ color: accent }}>Amount Settled</div>
                <div className="text-2xl font-extrabold tabular-nums">{getVal("amountPaid") || formatMoney(0, currency)}</div>
              </div>
              <div className="text-[11px] font-mono sm:text-right space-y-0.5">
                <div>Receipt #: <strong>{refNum}</strong></div>
                <div>Date: <strong>{issueDate}</strong></div>
                <div>Channel: <strong>{getVal("paymentMethod") || "Bank Transfer"}</strong></div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Received From</div>
                <div className="text-xs font-bold">{getVal("clientName") || "Payer"}</div>
              </div>
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Payment Purpose</div>
                <div className="text-xs whitespace-pre-line">{getVal("paymentPurpose") || "—"}</div>
              </div>
            </div>
            <div className="pt-3">
              <div className="w-48 h-7 border-b" style={{ borderColor: "#475569" }} />
              <div className="text-xs font-bold mt-1">{getVal("issuedBy") || ownerName}</div>
              <div className="text-[10px]" style={{ color: mutedInk }}>Issuing Officer · {displayName}</div>
            </div>
          </div>
        );

      case "legal-covenant": {
        const counterparty = getVal("clientName") || getVal("recipientName") || "Counterparty";
        const clauses =
          archetype.id === "brand-nda"
            ? [
                { n: "Clause 1 — Confidential Purpose", t: getVal("purpose") || "Protection of confidential business, product, and creative assets." },
                { n: "Clause 2 — Non-Disclosure Covenant", t: getVal("confidentiality") || "Receiving Party agrees not to disclose or reproduce Confidential Information outside authorized team members." },
                { n: "Clause 3 — Survival & Term", t: `Confidentiality covenant binds parties for ${getVal("termYears") || getVal("term") || "3 Years"} from ${issueDate}.` },
                { n: "Clause 4 — Governing Law", t: `Governed by the laws of ${getVal("jurisdiction") || "agreed jurisdiction"}.` },
              ]
            : archetype.id === "artist-collaboration-agreement"
            ? [
                { n: "Clause 1 — Creative Deliverables", t: getVal("deliverables") || getVal("scope") || "Agreed songwriting, vocal, production, and visual master contributions." },
                { n: "Clause 2 — Fees & Royalty Splits", t: getVal("fees") || getVal("compensation") || "Production compensation and publishing/master participation." },
                { n: "Clause 3 — Ownership & Credits", t: getVal("ipTerms") || "Ownership remains apportioned per executed split sheet." },
                { n: "Clause 4 — Dispute Resolution", t: getVal("disputeVenue") || "Mediation followed by binding arbitration." },
              ]
            : [
                { n: "Clause 1 — Scope & Mandate", t: getVal("scope") || "Defined creative or managerial engagement scope." },
                { n: "Clause 2 — Compensation & Accounting", t: getVal("paymentTerms") || getVal("compensation") || "Payment schedule, commission rates, and statement intervals." },
                { n: "Clause 3 — Intellectual Property", t: getVal("ipClause") || getVal("ipTerms") || "Transfer/licensing of rights upon full settlement." },
                { n: "Clause 4 — Term & Termination", t: getVal("termination") || getVal("confidentiality") || "Notice period and survival of accrued obligations." },
              ];
        return (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
                {archetype.classificationCode} · {archetype.classificationLabel}
              </div>
              <h2 className="text-xl font-bold" style={{ fontFamily: tokens.headingFont }}>
                {getVal("title") || template.name}
              </h2>
              <div className="font-mono text-[10px]" style={{ color: mutedInk }}>Ref {refNum} · Effective {issueDate}</div>
            </div>
            <div className="h-1.5 border-t-2 border-b" style={{ borderTopColor: accent, borderBottomColor: secondary }} />
            <p className="text-xs leading-relaxed">
              Entered between <strong>{displayName}</strong> ("First Party") and <strong>{counterparty}</strong> ("Counterparty") on <strong>{issueDate}</strong>.
            </p>
            <div className="space-y-2.5">
              {clauses.map((c) => (
                <div key={c.n} className="pb-2.5 border-b" style={{ borderColor: hairline }}>
                  <div className="font-bold text-xs" style={{ color: accent }}>{c.n}</div>
                  <div className="text-[11px] leading-relaxed whitespace-pre-line mt-0.5">{c.t}</div>
                </div>
              ))}
            </div>
            {renderDualSignatures(ownerName, `For ${displayName}`, counterparty, "Authorized Execution")}
          </div>
        );
      }

      case "stationery-suite":
        return (
          <div className="space-y-4">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                {archetype.classificationCode} · IDENTITY STATIONERY SUITE
              </div>
              <h2 className="text-lg font-bold" style={{ fontFamily: tokens.headingFont }}>
                {displayName} — Card &amp; Signature Specs
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg p-5 text-white flex flex-col justify-between min-h-[160px]" style={{ backgroundColor: secondary, borderTop: `4px solid ${accent}` }}>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-sm flex items-center justify-center font-bold text-xs text-white" style={{ backgroundColor: accent }}>
                    {displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold text-sm">{displayName}</div>
                    <div className="text-[9px] uppercase tracking-wider opacity-75">{ctx.sector}</div>
                  </div>
                </div>
                <div className="text-[11px] opacity-85">{ctx.tagline || "Brand Identity"}</div>
                <div className="font-mono text-[8px] opacity-60">FRONT · 3.5" × 2.0" (89 × 51 mm)</div>
              </div>
              <div className="rounded-lg p-5 border flex flex-col justify-between min-h-[160px] bg-white" style={{ borderColor: hairline, borderLeft: `4px solid ${accent}` }}>
                <div>
                  <div className="font-bold text-sm text-slate-900">{getVal("contactName") || ownerName}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                    {getVal("jobTitle") || "Director"}
                  </div>
                </div>
                <div className="text-[10.5px] text-slate-600 space-y-0.5">
                  {ctx.email && <div>E: {ctx.email}</div>}
                  {ctx.phone && <div>T: {ctx.phone}</div>}
                  {ctx.website && <div>W: {ctx.website}</div>}
                  {getVal("socialLinks") && <div>S: {getVal("socialLinks")}</div>}
                </div>
                <div className="font-mono text-[8px] text-slate-400">REVERSE · 300 DPI PRINT SPEC</div>
              </div>
            </div>
            <div className="rounded-md border p-3.5 bg-white" style={{ borderColor: hairline, borderLeft: `3px solid ${accent}` }}>
              <div className="font-mono text-[9px] font-bold uppercase mb-1 text-slate-500">HTML Email Signature Block</div>
              <div className="text-xs font-bold text-slate-900">{getVal("contactName") || ownerName}</div>
              <div className="text-[11px] text-slate-600">{getVal("jobTitle") || "Director"} · <strong>{displayName}</strong></div>
              <div className="text-[10.5px] mt-1" style={{ color: accent }}>
                {[ctx.email, ctx.phone, ctx.website, getVal("socialLinks")].filter(Boolean).join("  |  ")}
              </div>
            </div>
          </div>
        );

      case "artist-epk-spread":
        return (
          <div className="space-y-5">
            <div className="pb-4 border-b-2" style={{ borderColor: accent }}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
                {archetype.classificationCode} · ELECTRONIC PRESS KIT
              </div>
              <h2 className="text-2xl font-bold text-white mt-1" style={{ fontFamily: tokens.headingFont }}>
                {getVal("stageName") || displayName}
              </h2>
              <p className="text-xs text-slate-300 mt-1">{getVal("headline") || ctx.tagline || "Official Artist Press Dossier"}</p>
              <div className="flex flex-wrap gap-3 mt-2 font-mono text-[10px] text-slate-400">
                <span>{getVal("genre") || ctx.sector}</span>
                {getVal("location") && <span>· {getVal("location")}</span>}
                {ctx.releaseTitle && <span>· Focus: {ctx.releaseTitle}</span>}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div className="md:col-span-3 space-y-3">
                <div>
                  <div className="font-mono text-[9px] font-bold uppercase tracking-wider mb-1" style={{ color: accent }}>
                    Press Biography
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">{getVal("bio") || ctx.bio || "—"}</p>
                </div>
                {getVal("trackFocus") && (
                  <div>
                    <div className="font-mono text-[9px] font-bold uppercase tracking-wider mb-1" style={{ color: accent }}>
                      Focus Record &amp; Credits
                    </div>
                    <p className="text-xs text-slate-300 whitespace-pre-line">{getVal("trackFocus")}</p>
                  </div>
                )}
              </div>
              <div className="md:col-span-2 space-y-2.5">
                <div className="rounded-md border border-white/10 bg-white/5 p-3">
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Press &amp; Milestones</div>
                  <p className="text-[11px] text-slate-300 whitespace-pre-line">{getVal("highlights") || ctx.highlights || "—"}</p>
                </div>
                <div className="rounded-md border border-white/10 bg-white/5 p-3">
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Visual &amp; Color DNA</div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span className="w-3.5 h-3.5 rounded-xs border border-white/25" style={{ backgroundColor: accent }} />
                    <span className="w-3.5 h-3.5 rounded-xs border border-white/25" style={{ backgroundColor: secondary }} />
                    <span className="font-mono">{ctx.paletteSummary || accent}</span>
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-white/5 p-3">
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Booking &amp; Press</div>
                  <p className="text-[11px] text-slate-200">{getVal("bookingContact") || ownerName}</p>
                  {ctx.email && <p className="text-[10px] text-slate-400">{ctx.email}</p>}
                </div>
              </div>
            </div>
          </div>
        );

      case "editorial-monograph":
        return (
          <div className="space-y-4">
            <div className="pb-3 border-b-2" style={{ borderColor: accent }}>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest" style={{ color: accent }}>
                {archetype.classificationCode} · {getVal("genre") || ctx.sector}
              </div>
              <h2 className="text-2xl font-bold mt-1" style={{ fontFamily: tokens.headingFont }}>
                {getVal("stageName") || displayName}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-3">
                <div>
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Artistic Narrative</div>
                  <p className="text-xs leading-relaxed whitespace-pre-line">{getVal("bio") || ctx.bio || "—"}</p>
                </div>
                {getVal("sonicSignature") && (
                  <div>
                    <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Sonic &amp; Visual Worldbuilding</div>
                    <p className="text-xs leading-relaxed whitespace-pre-line">{getVal("sonicSignature")}</p>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Discography</div>
                  <p className="text-[11px] whitespace-pre-line">{getVal("discography") || ctx.discography || "Selected Releases"}</p>
                </div>
                <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                  <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Representation</div>
                  <p className="text-[11px]">{getVal("bookingContact") || ctx.email || ownerName}</p>
                </div>
              </div>
            </div>
          </div>
        );

      case "press-wire":
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b-2" style={{ borderColor: "#0F172A" }}>
              <span className="px-2.5 py-1 font-mono text-[10px] font-extrabold text-white tracking-wider" style={{ backgroundColor: accent }}>
                FOR IMMEDIATE RELEASE
              </span>
              <span className="font-mono text-[10px]" style={{ color: mutedInk }}>
                {issueDate} · {getVal("stageName") || displayName}
              </span>
            </div>
            <h2 className="text-2xl font-bold leading-snug" style={{ fontFamily: tokens.headingFont }}>
              {getVal("headline") || getVal("title") || template.name}
            </h2>
            {getVal("subheadline") && <p className="text-sm italic" style={{ color: mutedInk }}>{getVal("subheadline")}</p>}
            <p className="text-xs leading-relaxed whitespace-pre-line">{getVal("pressBody") || "—"}</p>
            {getVal("mediaAssets") && (
              <div className="rounded-md p-3 text-[11px]" style={{ backgroundColor: "rgba(15,23,42,0.04)", borderLeft: `3px solid ${accent}` }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Approved Media &amp; Audio Links</div>
                <p className="whitespace-pre-line">{getVal("mediaAssets")}</p>
              </div>
            )}
          </div>
        );

      case "rollout-matrix": {
        const milestones = parseRolloutMilestones(getVal("milestones"));
        return (
          <div className="space-y-4">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                {archetype.classificationCode} · {getVal("campaignWindow") || "CAMPAIGN WINDOW"}
              </div>
              <h2 className="text-xl font-bold" style={{ fontFamily: tokens.headingFont }}>
                {getVal("stageName") || displayName} — Release Rollout One-Sheet
              </h2>
            </div>
            <div className="overflow-x-auto rounded-md border" style={{ borderColor: hairline }}>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white font-mono text-[9px] uppercase tracking-wider">
                    <th className="py-2 px-3">Phase</th>
                    <th className="py-2 px-3">Timing</th>
                    <th className="py-2 px-3">Primary Deliverable</th>
                  </tr>
                </thead>
                <tbody>
                  {milestones.length > 0 ? (
                    milestones.map((m, i) => (
                      <tr key={i} className="border-t" style={{ borderColor: hairline }}>
                        <td className="py-2 px-3 font-semibold">{m.phase}</td>
                        <td className="py-2 px-3 font-mono text-[10px]">{m.timing}</td>
                        <td className="py-2 px-3">{m.deliverable}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={3} className="py-3 px-3 text-center opacity-70">Add Phase | Timing | Deliverable lines to populate schedule.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>DSP &amp; Editorial Pitch</div>
                <p className="text-[11px] whitespace-pre-line">{getVal("dspStrategy") || "—"}</p>
              </div>
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Team Credits</div>
                <p className="text-[11px] whitespace-pre-line">{getVal("teamCredits") || ownerName}</p>
              </div>
            </div>
          </div>
        );
      }

      case "split-ledger": {
        const splits = parseSplitSheet(getVal("splitsTable"), ownerName);
        return (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                {archetype.classificationCode} · SONGWRITER &amp; MASTER SPLIT SHEET
              </div>
              <h2 className="text-xl font-bold" style={{ fontFamily: tokens.headingFont }}>
                {getVal("trackTitle") || ctx.releaseTitle || "Musical Work"}
              </h2>
              <div className="font-mono text-[10px]" style={{ color: mutedInk }}>
                Ref: {refNum} · Date: {issueDate} · {getVal("stageName") || displayName}
              </div>
            </div>
            <div className="h-1.5 border-t-2 border-b" style={{ borderTopColor: accent, borderBottomColor: secondary }} />
            <div className="overflow-x-auto rounded-md border" style={{ borderColor: hairline }}>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-900 text-white font-mono text-[9px] uppercase tracking-wider">
                    <th className="py-2 px-3">Contributor</th>
                    <th className="py-2 px-3">Role</th>
                    <th className="py-2 px-3 text-right">Pub %</th>
                    <th className="py-2 px-3 text-right">Master %</th>
                    <th className="py-2 px-3">PRO</th>
                  </tr>
                </thead>
                <tbody>
                  {splits.rows.map((r, i) => (
                    <tr key={i} className="border-t" style={{ borderColor: hairline }}>
                      <td className="py-2 px-3 font-semibold">{r.name}</td>
                      <td className="py-2 px-3">{r.role}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.publishingPct}%</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.masterPct}%</td>
                      <td className="py-2 px-3 font-mono text-[10px]">{r.pro}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t font-bold text-slate-900">
                    <td colSpan={2} className="py-2 px-3">
                      Ownership Totals ({splits.isBalanced ? "100% Balanced" : "Check Imbalance"})
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">{splits.totalPublishingPct}%</td>
                    <td className="py-2 px-3 text-right tabular-nums">{splits.totalMasterPct}%</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {getVal("ipTerms") && (
              <div className="rounded-md border p-3 text-[11px]" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Administration Terms</div>
                <p className="whitespace-pre-line">{getVal("ipTerms")}</p>
              </div>
            )}
            {renderDualSignatures(
              splits.rows[0]?.name || ownerName,
              `Contributor 1 (${splits.rows[0]?.publishingPct || 50}% / ${splits.rows[0]?.masterPct || 50}%)`,
              splits.rows[1]?.name || "Collaborator",
              splits.rows[1] ? `Contributor 2 (${splits.rows[1].publishingPct}% / ${splits.rows[1].masterPct}%)` : "Counterparty Execution"
            )}
          </div>
        );
      }

      case "performance-contract":
        return (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                {archetype.classificationCode} · LIVE APPEARANCE CONTRACT
              </div>
              <h2 className="text-xl font-bold" style={{ fontFamily: tokens.headingFont }}>Performance Agreement</h2>
              <div className="font-mono text-[10px]" style={{ color: mutedInk }}>
                Booking #{refNum} · Artist: {getVal("stageName") || displayName}
              </div>
            </div>
            <div className="h-1.5 border-t-2 border-b" style={{ borderTopColor: accent, borderBottomColor: secondary }} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Date &amp; Call Time</div>
                <div className="text-xs font-semibold">{getVal("eventDate") || "TBA"}</div>
              </div>
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Venue &amp; Territory</div>
                <div className="text-xs font-semibold">{getVal("venue") || "TBA"}</div>
              </div>
            </div>
            <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
              <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Fee, Deposit &amp; Travel Terms</div>
              <p className="text-xs whitespace-pre-line">{getVal("feeAndTerms") || "—"}</p>
            </div>
            {getVal("techRider") && (
              <div className="rounded-md border p-3" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>Stage, Audio &amp; Hospitality Rider</div>
                <p className="text-[11px] whitespace-pre-line">{getVal("techRider")}</p>
              </div>
            )}
            {renderDualSignatures(getVal("stageName") || ownerName, "Artist / Authorized Agent", getVal("clientName") || getVal("recipientName") || "Promoter", "Authorized Venue / Promoter")}
          </div>
        );

      case "technical-rider": {
        const items = (getVal("manifest") || getVal("lineItems") || "Stage Plot, FOH Mixing Console, In-Ear Monitoring & Backline")
          .split(/\r?\n/)
          .filter(Boolean);
        return (
          <div className="space-y-4">
            <div className="border-b-2 pb-3" style={{ borderColor: "#0F172A" }}>
              <div className="font-mono text-[10px] font-bold uppercase" style={{ color: accent }}>
                {archetype.classificationCode} · STAGE &amp; TECHNICAL RIDER
              </div>
              <h2 className="text-xl font-bold" style={{ fontFamily: tokens.headingFont }}>
                {getVal("stageName") || displayName} — Production Manifest
              </h2>
              <div className="font-mono text-[10px]" style={{ color: mutedInk }}>
                Ref {refNum} · Venue / Promoter: {getVal("clientName") || getVal("recipientName") || "Production Contact"}
              </div>
            </div>
            <div className="space-y-1.5">
              {items.map((line, i) => (
                <div key={i} className="flex items-start gap-2.5 py-1.5 border-b text-xs" style={{ borderColor: hairline }}>
                  <span className="w-3.5 h-3.5 rounded-xs border-2 shrink-0 mt-0.5" style={{ borderColor: accent }} />
                  <span>{line}</span>
                </div>
              ))}
            </div>
            {getVal("notes") && (
              <div className="rounded-md border p-3 text-[11px]" style={{ borderColor: hairline }}>
                <div className="font-mono text-[9px] font-bold uppercase mb-1" style={{ color: accent }}>
                  Hospitality, Security &amp; Soundcheck Notes
                </div>
                <p className="whitespace-pre-line">{getVal("notes")}</p>
              </div>
            )}
            {renderDualSignatures(ownerName, "Tour / Production Manager", getVal("receivedBy") || getVal("clientName") || getVal("recipientName") || "Venue Technical Lead", "Site Technical Sign-Off")}
          </div>
        );
      }
    }
  };

  return (
    <div
      className="relative overflow-hidden rounded-lg border border-black/15 shadow-sm select-none p-6 sm:p-8 text-xs"
      style={{
        backgroundColor: surfaceBg,
        color: ink,
        borderTopWidth: "4px",
        borderTopColor: accent,
        fontFamily: tokens.bodyFont,
      }}
    >
      {watermarked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <span
            className="font-mono font-bold uppercase tracking-[0.28em] -rotate-24 opacity-15 text-2xl sm:text-3xl"
            style={{ color: isDark ? "#FFFFFF" : "#111827" }}
          >
            PREVIEW · WATERMARKED
          </span>
        </div>
      )}

      <div className="relative z-10">
        {renderFullBody()}

        <div
          className="mt-6 pt-3 border-t flex items-center justify-between text-[10px] font-mono opacity-75"
          style={{ borderColor: hairline }}
        >
          <span>{ctx.email || ctx.website || displayName}</span>
          <span>
            {documentId
              ? `Auth ${documentId}${approvedAt ? ` · Approved ${approvedAt.slice(0, 10)}` : ""}`
              : `${archetype.classificationCode} · ${tokens.family.name}`}
          </span>
        </div>
      </div>
    </div>
  );
};
