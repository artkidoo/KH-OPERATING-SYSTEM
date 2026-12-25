import React from "react";
import { ArrowUpRight, Copy, Check, Edit3 } from "lucide-react";
import { isSafeHttpOrDataImageUrl } from "../../data/documentLayoutSpecs";
import type {
  DocumentDiscographyItemDto,
  DocumentIdentityContextDto,
  DocumentImageAssetDto,
  DocumentLinkItemDto,
  DocumentPressMentionDto,
} from "../../services/api";

export const ARTIST_EPK_PAGES = [
  { page: 1, label: "Cover", short: "01" },
  { page: 2, label: "Biography", short: "02" },
  { page: 3, label: "Discography", short: "03" },
  { page: 4, label: "Visual & Press", short: "04" },
  { page: 5, label: "Booking & Contact", short: "05" },
] as const;

interface ArtistEpkPublicationProps {
  identityContext?: Partial<DocumentIdentityContextDto> | Record<string, any> | null;
  values?: Record<string, string>;
  activePage?: number | "all";
  onPageChange?: (page: number | "all") => void;
  onEditMissing?: (hint?: string) => void;
  documentId?: string;
  updatedAt?: string;
}

const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";

const OBSIDIAN = "#080808";
const OBSIDIAN_2 = "#0B0B0B";
const PAPER = "#F1EEE7";
const SIGNAL_RED = "#FF1E1E";

function safeHref(raw?: string): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
  return null;
}

function splitLines(raw?: string): string[] {
  return String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[•*\-\d.)\s]+/, "").trim())
    .filter(Boolean);
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "AR"
  );
}

function hexOrFallback(hex: string | undefined, fallback: string): string {
  return hex && /^#[0-9a-f]{3,8}$/i.test(hex.trim()) ? hex.trim() : fallback;
}

function PageShell({
  num,
  label,
  artistName,
  theme,
  children,
}: {
  num: string;
  label: string;
  artistName: string;
  theme: "obsidian" | "obsidian2" | "paper";
  children: React.ReactNode;
}) {
  const isDark = theme !== "paper";
  const bg = theme === "obsidian" ? OBSIDIAN : theme === "obsidian2" ? OBSIDIAN_2 : PAPER;
  const fg = isDark ? "#F5F2EB" : "#0B0B0B";
  const muted = isDark ? "rgba(245,242,235,0.52)" : "rgba(11,11,11,0.56)";
  const rule = isDark ? "rgba(255,255,255,0.14)" : "rgba(11,11,11,0.16)";

  return (
    <article
      className="relative overflow-hidden shadow-2xl border select-text flex flex-col justify-between"
      style={{
        backgroundColor: bg,
        color: fg,
        borderColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(11,11,11,0.14)",
        fontFamily: SANS,
        aspectRatio: "210 / 297",
        minHeight: "640px",
      }}
    >
      <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: SIGNAL_RED }} />
      <header
        className="px-6 sm:px-10 pt-5 pb-3 flex items-center justify-between gap-4 border-b text-[9px] sm:text-[10px] uppercase tracking-[0.22em]"
        style={{ borderColor: rule, color: muted, fontFamily: MONO }}
      >
        <span className="truncate font-medium" style={{ color: isDark ? "#F5F2EB" : "#0B0B0B" }}>
          {artistName}
        </span>
        <span className="shrink-0">
          {label} <span style={{ color: SIGNAL_RED }}>·</span> EPK
        </span>
      </header>
      <div className="flex-1 px-6 sm:px-10 py-6 sm:py-8 flex flex-col min-h-0 overflow-hidden">
        {children}
      </div>
      <footer
        className="px-6 sm:px-10 py-3.5 border-t flex items-center justify-between text-[9px] sm:text-[10px] tracking-[0.2em] uppercase"
        style={{ borderColor: rule, color: muted, fontFamily: MONO }}
      >
        <span className="truncate">Official Artist Press Dossier</span>
        <span className="tabular-nums shrink-0 font-semibold" style={{ color: isDark ? "#F5F2EB" : "#0B0B0B" }}>
          {num} <span style={{ color: SIGNAL_RED }}>/</span> 05
        </span>
      </footer>
    </article>
  );
}

function MissingNotice({
  label,
  onEdit,
  isDark,
}: {
  label: string;
  onEdit?: (hint?: string) => void;
  isDark: boolean;
}) {
  return (
    <div
      className="py-5 px-4 border border-dashed flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      style={{
        borderColor: isDark ? "rgba(255,255,255,0.22)" : "rgba(11,11,11,0.24)",
        color: isDark ? "rgba(245,242,235,0.68)" : "rgba(11,11,11,0.68)",
      }}
    >
      <span className="text-xs leading-relaxed">
        {label} — not yet added to Artist DNA.
      </span>
      {onEdit && (
        <button
          type="button"
          onClick={() => onEdit(label)}
          className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] font-semibold cursor-pointer shrink-0 hover:opacity-80"
          style={{ color: SIGNAL_RED, fontFamily: MONO }}
        >
          <Edit3 className="w-3 h-3" /> Add Details
        </button>
      )}
    </div>
  );
}

export const ArtistEpkPublication: React.FC<ArtistEpkPublicationProps> = ({
  identityContext,
  values = {},
  activePage = "all",
  onEditMissing,
  documentId,
  updatedAt,
}) => {
  const [copiedBio, setCopiedBio] = React.useState(false);

  const ctx = (identityContext || {}) as Partial<DocumentIdentityContextDto>;
  const artistName = String(values.stageName || ctx.displayName || "Artist").trim();
  const headline = String(values.headline || ctx.tagline || ctx.positioning || "").trim();
  const genre = String(values.genre || ctx.sector || "").trim();
  const location = String(values.location || ctx.address || "").trim();
  const soundDesc = String(values.soundDescription || ctx.soundDescription || ctx.voiceSummary || "").trim();
  const positioning = String(ctx.positioning || ctx.tagline || "").trim();
  const audienceProfile = String(ctx.audienceProfile || ctx.audience || "").trim();
  const visualDirection = String(ctx.visualDirection || ctx.visualIdentity || "").trim();
  const shortBio = String(values.bioShort || ctx.artistBioShort || "").trim();
  const extendedBio = String(values.bio || ctx.artistBioExtended || ctx.bio || "").trim();
  const effectiveShortBio =
    shortBio ||
    (extendedBio
      ? extendedBio.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ")
      : "");
  const effectiveExtendedBio = extendedBio || shortBio;

  const discography: DocumentDiscographyItemDto[] = Array.isArray(ctx.discographyItems)
    ? ctx.discographyItems
    : [];
  const highlightsList: string[] =
    splitLines(values.highlights).length > 0
      ? splitLines(values.highlights)
      : Array.isArray(ctx.highlightsList)
      ? ctx.highlightsList.filter(Boolean)
      : splitLines(ctx.highlights);
  const pressCoverage: DocumentPressMentionDto[] = Array.isArray(ctx.pressCoverage)
    ? ctx.pressCoverage.filter((p) => p && (p.headline || p.quote))
    : [];
  const approvedImages: DocumentImageAssetDto[] = (
    Array.isArray(ctx.approvedImages) ? ctx.approvedImages : []
  ).filter((img) => img && isSafeHttpOrDataImageUrl(img.url));
  const heroImageUrl =
    (isSafeHttpOrDataImageUrl(ctx.logoUrl) ? ctx.logoUrl : "") ||
    approvedImages[0]?.url ||
    discography.find((d) => isSafeHttpOrDataImageUrl(d.coverUrl))?.coverUrl ||
    "";

  const socialLinks: DocumentLinkItemDto[] = (
    Array.isArray(ctx.socialLinksList) ? ctx.socialLinksList : []
  ).filter((l) => l && safeHref(l.url));
  const websiteHref = safeHref(ctx.website);
  const emailVal = String(ctx.email || "").trim();
  const bookingContact = String(values.bookingContact || ctx.ownerName || artistName).trim();
  const phoneVal = String(ctx.phone || "").trim();

  const primaryHex = hexOrFallback(ctx.primaryColor, SIGNAL_RED);
  const secondaryHex = hexOrFallback(ctx.secondaryColor, OBSIDIAN);
  const accentHex = hexOrFallback(ctx.accentColor, PAPER);
  const editionDate = (updatedAt || ctx.dnaUpdatedAt || new Date().toISOString()).slice(0, 10);

  const showPage = (p: number) => activePage === "all" || activePage === p;

  const handleCopyShortBio = async () => {
    if (!effectiveShortBio || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(effectiveShortBio);
      setCopiedBio(true);
      setTimeout(() => setCopiedBio(false), 1800);
    } catch {}
  };

  return (
    <div className="space-y-8 w-full max-w-[780px] mx-auto">
      {/* PAGE 01 — COVER & POSITIONING */}
      {showPage(1) && (
        <PageShell num="01" label="Cover" artistName={artistName} theme="obsidian">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div
                  className="text-[10px] uppercase tracking-[0.26em] font-semibold"
                  style={{ color: primaryHex, fontFamily: MONO }}
                >
                  Official Artist EPK · Edition {editionDate.slice(0, 4)}
                </div>
                <div
                  className="text-[10px] uppercase tracking-[0.18em] text-white/50"
                  style={{ fontFamily: MONO }}
                >
                  {[genre, location].filter(Boolean).join(" · ") || "Independent Artist Profile"}
                </div>
              </div>
              {documentId && (
                <div
                  className="text-[9px] uppercase tracking-[0.2em] text-white/40 text-right shrink-0"
                  style={{ fontFamily: MONO }}
                >
                  {documentId}
                </div>
              )}
            </div>

            <div className="grid grid-cols-12 gap-4 sm:gap-6 items-end my-auto">
              <div className="col-span-12 sm:col-span-8">
                {heroImageUrl ? (
                  <div className="relative overflow-hidden border border-white/15 bg-[#0C0C0C] aspect-[4/3] sm:aspect-[5/4]">
                    <img
                      src={heroImageUrl}
                      alt={`${artistName} editorial portrait`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(8,8,8,0) 55%, rgba(8,8,8,0.82) 100%)",
                      }}
                    />
                    <span
                      className="absolute bottom-3 left-3 text-[9px] uppercase tracking-[0.2em] text-white/80"
                      style={{ fontFamily: MONO }}
                    >
                      Fig. 01 · Artist Visual Plate
                    </span>
                  </div>
                ) : (
                  <div className="relative border border-white/15 bg-[#0C0C0C] aspect-[4/3] flex flex-col justify-between p-8">
                    <span
                      className="text-[9px] uppercase tracking-[0.22em] text-white/40"
                      style={{ fontFamily: MONO }}
                    >
                      Portrait Plate · Pending Press Photo
                    </span>
                    <div
                      className="text-7xl sm:text-9xl font-semibold leading-none tracking-tight"
                      style={{ fontFamily: SERIF, color: "rgba(245,242,235,0.16)" }}
                    >
                      {getInitials(artistName)}
                    </div>
                  </div>
                )}
              </div>

              <div className="col-span-12 sm:col-span-4 space-y-4 sm:pb-1">
                <div className="h-[2px] w-10" style={{ backgroundColor: primaryHex }} />
                {headline ? (
                  <p
                    className="text-base sm:text-lg italic leading-snug text-white/85"
                    style={{ fontFamily: SERIF }}
                  >
                    “{headline}”
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-white/50">
                    Add your artist tagline in Artist DNA to feature an editorial cover line.
                  </p>
                )}
                <div
                  className="pt-3 border-t border-white/15 space-y-1 text-[9px] uppercase tracking-[0.18em] text-white/55"
                  style={{ fontFamily: MONO }}
                >
                  <div>{discography.length} Catalog {discography.length === 1 ? "Release" : "Releases"}</div>
                  <div>{approvedImages.length} Press {approvedImages.length === 1 ? "Image" : "Images"}</div>
                  <div>Updated {editionDate}</div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/15">
              <h1
                className="text-4xl sm:text-6xl font-semibold leading-[0.94] tracking-[-0.025em] text-[#F5F2EB] break-words"
                style={{ fontFamily: SERIF }}
              >
                {artistName}
              </h1>
            </div>
          </div>
        </PageShell>
      )}

      {/* PAGE 02 — BIOGRAPHY & SOUND */}
      {showPage(2) && (
        <PageShell num="02" label="Biography" artistName={artistName} theme="paper">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-1.5">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: primaryHex, fontFamily: MONO }}
              >
                Section I · Narrative &amp; Sound
              </div>
              <h2
                className="text-3xl sm:text-4xl font-semibold leading-tight tracking-tight"
                style={{ fontFamily: SERIF }}
              >
                Biography &amp; Sonic Identity
              </h2>
            </div>

            <div className="grid grid-cols-12 gap-6 items-start pt-2 border-t border-black/15">
              <div className="col-span-12 sm:col-span-8 space-y-5">
                {effectiveShortBio ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase tracking-[0.2em] font-semibold text-black/50" style={{ fontFamily: MONO }}>
                        Short Press Bio
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyShortBio}
                        className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.16em] font-semibold text-black/70 hover:text-black cursor-pointer"
                        style={{ fontFamily: MONO }}
                      >
                        {copiedBio ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        {copiedBio ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className="text-sm sm:text-base italic leading-relaxed text-[#0B0B0B]" style={{ fontFamily: SERIF }}>
                      {effectiveShortBio}
                    </p>
                  </div>
                ) : (
                  <MissingNotice label="Short press bio" onEdit={onEditMissing} isDark={false} />
                )}

                {effectiveExtendedBio ? (
                  <div className="space-y-1.5 pt-3 border-t border-black/10">
                    <div className="text-[9px] uppercase tracking-[0.2em] font-semibold text-black/50" style={{ fontFamily: MONO }}>
                      Extended Story
                    </div>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-[#1C1917] whitespace-pre-line">
                      {effectiveExtendedBio}
                    </p>
                  </div>
                ) : null}
              </div>

              <aside className="col-span-12 sm:col-span-4 space-y-4 sm:border-l border-black/15 sm:pl-5">
                {soundDesc && (
                  <div className="space-y-1">
                    <div className="text-[9px] uppercase tracking-[0.2em] text-black/50" style={{ fontFamily: MONO }}>Sonic Signature</div>
                    <p className="text-xs text-[#292524] leading-relaxed">{soundDesc}</p>
                  </div>
                )}
                {audienceProfile && (
                  <div className="space-y-1 pt-3 border-t border-black/10">
                    <div className="text-[9px] uppercase tracking-[0.2em] text-black/50" style={{ fontFamily: MONO }}>Audience Territory</div>
                    <p className="text-xs text-[#292524] leading-relaxed">{audienceProfile}</p>
                  </div>
                )}
              </aside>
            </div>
          </div>
        </PageShell>
      )}

      {/* PAGE 03 — DISCOGRAPHY */}
      {showPage(3) && (
        <PageShell num="03" label="Discography" artistName={artistName} theme="obsidian2">
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-3 border-b border-white/15 space-y-1">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: primaryHex, fontFamily: MONO }}
              >
                Section II · Canonical Releases
              </div>
              <h2
                className="text-3xl sm:text-4xl font-semibold leading-tight"
                style={{ fontFamily: SERIF }}
              >
                Selected Discography
              </h2>
            </div>

            {discography.length > 0 ? (
              <div className="space-y-3.5 overflow-y-auto pr-1">
                {discography.slice(0, 5).map((rel, idx) => (
                  <div
                    key={rel.id || idx}
                    className="grid grid-cols-12 gap-3.5 items-center pb-3.5 border-b border-white/10"
                  >
                    <div className="col-span-2">
                      {isSafeHttpOrDataImageUrl(rel.coverUrl) ? (
                        <img
                          src={rel.coverUrl}
                          alt={rel.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square object-cover border border-white/20"
                        />
                      ) : (
                        <div
                          className="w-full aspect-square bg-[#121212] text-white/40 flex items-center justify-center text-base font-semibold"
                          style={{ fontFamily: SERIF }}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </div>
                      )}
                    </div>
                    <div className="col-span-7 space-y-0.5 min-w-0">
                      <div
                        className="text-[9px] uppercase tracking-[0.18em] text-white/45 truncate"
                        style={{ fontFamily: MONO }}
                      >
                        {rel.releaseType} · {rel.releaseDate || "Date TBA"}
                      </div>
                      <h3
                        className="text-base sm:text-lg font-semibold leading-tight text-white truncate"
                        style={{ fontFamily: SERIF }}
                      >
                        {rel.title}
                      </h3>
                      {rel.narrative && (
                        <p className="text-[11px] text-white/60 line-clamp-1 leading-relaxed">
                          {rel.narrative}
                        </p>
                      )}
                    </div>
                    <div className="col-span-3 flex flex-col items-end gap-1 text-[10px]" style={{ fontFamily: MONO }}>
                      <span className="text-white/50 tabular-nums">
                        {rel.trackCount} {rel.trackCount === 1 ? "Track" : "Tracks"}
                      </span>
                      {rel.dspLinks?.[0] && safeHref(rel.dspLinks[0].url) && (
                        <a
                          href={safeHref(rel.dspLinks[0].url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 uppercase tracking-[0.14em] font-semibold hover:underline"
                          style={{ color: primaryHex }}
                        >
                          {rel.dspLinks[0].platform}
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <MissingNotice label="Canonical workspace releases" onEdit={onEditMissing} isDark />
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 04 — VISUAL IDENTITY & PRESS */}
      {showPage(4) && (
        <PageShell num="04" label="Visual & Press" artistName={artistName} theme="paper">
          <div className="flex-1 flex flex-col gap-5">
            <div className="pb-3 border-b border-black/15 space-y-1">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: primaryHex, fontFamily: MONO }}
              >
                Section III · Visual Identity &amp; Coverage
              </div>
              <h2
                className="text-3xl sm:text-4xl font-semibold leading-tight"
                style={{ fontFamily: SERIF }}
              >
                Art Direction &amp; Press Highlights
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Primary Palette", hex: primaryHex },
                { label: "Secondary Base", hex: secondaryHex },
                { label: "Surface Accent", hex: accentHex },
              ].map((sw) => (
                <div key={sw.label} className="space-y-1">
                  <div
                    className="h-10 sm:h-12 border border-black/15"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.14em]" style={{ fontFamily: MONO }}>
                    <span className="text-black/55">{sw.label}</span>
                    <span className="text-black/90 tabular-nums">{sw.hex.toUpperCase()}</span>
                  </div>
                </div>
              ))}
            </div>

            {highlightsList.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-black/12">
                <div className="text-[9px] uppercase tracking-[0.2em] font-semibold text-black/50" style={{ fontFamily: MONO }}>
                  Key Career Markers
                </div>
                <ul className="space-y-1 text-xs text-[#1C1917]">
                  {highlightsList.slice(0, 3).map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-bold" style={{ color: primaryHex }}>—</span>
                      <span className="line-clamp-1">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {approvedImages.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 mt-auto">
                {approvedImages.slice(0, 2).map((img, i) => (
                  <figure key={img.id || i} className="space-y-1">
                    <div className="aspect-[4/3] overflow-hidden border border-black/15 bg-black">
                      <img
                        src={img.url}
                        alt={img.caption || `${artistName} press image ${i + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption
                      className="text-[9px] uppercase tracking-[0.16em] text-black/50 truncate"
                      style={{ fontFamily: MONO }}
                    >
                      Plate {String(i + 1).padStart(2, "0")} · {img.caption || img.category}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <MissingNotice label="Approved press photography" onEdit={onEditMissing} isDark={false} />
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 05 — BOOKING & CONTACT */}
      {showPage(5) && (
        <PageShell num="05" label="Booking & Contact" artistName={artistName} theme="obsidian">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-1.5 pb-4 border-b border-white/15">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: primaryHex, fontFamily: MONO }}
              >
                Section IV · Representation &amp; Channels
              </div>
              <h2
                className="text-3xl sm:text-4xl font-semibold leading-tight"
                style={{ fontFamily: SERIF }}
              >
                Booking, Press Desk &amp; Links
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3
                  className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                  style={{ fontFamily: MONO }}
                >
                  Representation
                </h3>
                <div className="space-y-2.5 text-sm">
                  <div className="pb-2 border-b border-white/10">
                    <div className="text-[9px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Contact</div>
                    <div className="font-semibold text-white mt-0.5">{bookingContact}</div>
                  </div>
                  <div className="pb-2 border-b border-white/10">
                    <div className="text-[9px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Email</div>
                    {emailVal ? (
                      <a href={`mailto:${emailVal}`} className="font-semibold text-white hover:underline mt-0.5 block break-all">
                        {emailVal}
                      </a>
                    ) : (
                      <div className="text-white/45 mt-0.5">Not set</div>
                    )}
                  </div>
                  {websiteHref && (
                    <div className="pb-2 border-b border-white/10">
                      <div className="text-[9px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Website</div>
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold hover:underline mt-0.5 break-all"
                        style={{ color: primaryHex }}
                      >
                        {ctx.website} <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h3
                  className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                  style={{ fontFamily: MONO }}
                >
                  Official Channels
                </h3>
                {socialLinks.length > 0 ? (
                  <ul className="divide-y divide-white/10 text-xs">
                    {socialLinks.map((lnk, i) => {
                      const href = safeHref(lnk.url);
                      if (!href) return null;
                      return (
                        <li key={i} className="py-2 flex items-center justify-between gap-3">
                          <span className="font-medium text-white/85 capitalize">{lnk.label}</span>
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.16em] font-semibold hover:underline"
                            style={{ color: primaryHex, fontFamily: MONO }}
                          >
                            Open <ArrowUpRight className="w-3 h-3" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <MissingNotice label="Official social & DSP links" onEdit={onEditMissing} isDark />
                )}
              </div>
            </div>

            <div className="pt-5 border-t border-white/15 flex items-end justify-between gap-4">
              <div
                className="text-3xl font-semibold tracking-tight text-white/90"
                style={{ fontFamily: SERIF }}
              >
                {artistName}
              </div>
              <div
                className="text-[9px] uppercase tracking-[0.2em] text-white/45 text-right"
                style={{ fontFamily: MONO }}
              >
                Published via KeedoHub
                <br />
                {editionDate}
              </div>
            </div>
          </div>
        </PageShell>
      )}
    </div>
  );
};
