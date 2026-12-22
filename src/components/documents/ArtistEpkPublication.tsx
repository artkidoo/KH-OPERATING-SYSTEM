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
  { page: 2, label: "Introduction", short: "02" },
  { page: 3, label: "Biography", short: "03" },
  { page: 4, label: "Discography", short: "04" },
  { page: 5, label: "Highlights", short: "05" },
  { page: 6, label: "Press", short: "06" },
  { page: 7, label: "Visual Identity", short: "07" },
  { page: 8, label: "Booking", short: "08" },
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
      {/* Top Signal Red Hairline */}
      <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: SIGNAL_RED }} />

      {/* Running Header */}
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

      {/* Main Page Body */}
      <div className="flex-1 px-6 sm:px-10 py-6 sm:py-8 flex flex-col min-h-0 overflow-hidden">
        {children}
      </div>

      {/* Running Folio Footer */}
      <footer
        className="px-6 sm:px-10 py-3.5 border-t flex items-center justify-between text-[9px] sm:text-[10px] tracking-[0.2em] uppercase"
        style={{ borderColor: rule, color: muted, fontFamily: MONO }}
      >
        <span className="truncate">Official Artist Press Dossier</span>
        <span className="tabular-nums shrink-0 font-semibold" style={{ color: isDark ? "#F5F2EB" : "#0B0B0B" }}>
          {num} <span style={{ color: SIGNAL_RED }}>/</span> 08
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
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div className="space-y-8 w-full max-w-[780px] mx-auto">
      {/* PAGE 01 — COVER */}
      {showPage(1) && (
        <PageShell num="01" label="Cover" artistName={artistName} theme="obsidian">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div
                  className="text-[10px] uppercase tracking-[0.26em] font-semibold"
                  style={{ color: SIGNAL_RED, fontFamily: MONO }}
                >
                  Electronic Press Kit · Edition {editionDate.slice(0, 4)}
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

            {/* Asymmetric Hero Image / Editorial Plate */}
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
                      Fig. 01 · Official Visual Plate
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
                <div className="h-[2px] w-10" style={{ backgroundColor: SIGNAL_RED }} />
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

            {/* Monumental Masthead Title */}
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

      {/* PAGE 02 — ARTIST INTRODUCTION */}
      {showPage(2) && (
        <PageShell num="02" label="Introduction" artistName={artistName} theme="paper">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section I · Artist Introduction
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-[1.02] tracking-[-0.02em]"
                style={{ fontFamily: SERIF }}
              >
                Sonic Identity &amp; Artistic Point of View
              </h2>
            </div>

            <div className="grid grid-cols-12 gap-6 sm:gap-8 flex-1 items-start pt-4 border-t border-black/15">
              <div className="col-span-12 sm:col-span-8 space-y-6">
                {positioning || headline ? (
                  <p
                    className="text-xl sm:text-2xl italic leading-snug text-[#0B0B0B]"
                    style={{ fontFamily: SERIF }}
                  >
                    {positioning || headline}
                  </p>
                ) : (
                  <MissingNotice label="Artist positioning statement" onEdit={onEditMissing} isDark={false} />
                )}

                {soundDesc ? (
                  <div className="space-y-2">
                    <h3
                      className="text-[10px] uppercase tracking-[0.22em] font-semibold"
                      style={{ color: SIGNAL_RED, fontFamily: MONO }}
                    >
                      Sound &amp; Aesthetic
                    </h3>
                    <p className="text-sm leading-relaxed text-[#1C1917] whitespace-pre-line">
                      {soundDesc}
                    </p>
                  </div>
                ) : (
                  <MissingNotice label="Sonic description & voice" onEdit={onEditMissing} isDark={false} />
                )}

                {audienceProfile && (
                  <div className="space-y-2 pt-4 border-t border-black/12">
                    <h3
                      className="text-[10px] uppercase tracking-[0.22em] font-semibold text-black/60"
                      style={{ fontFamily: MONO }}
                    >
                      Audience &amp; Cultural Territory
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#292524] whitespace-pre-line">
                      {audienceProfile}
                    </p>
                  </div>
                )}
              </div>

              <aside className="col-span-12 sm:col-span-4 space-y-5 sm:border-l border-black/15 sm:pl-6">
                {[
                  { k: "Artist", v: artistName },
                  { k: "Genre / Field", v: genre || "—" },
                  { k: "Base / Origin", v: location || "—" },
                  { k: "Representation", v: bookingContact || "—" },
                  { k: "Catalog Count", v: String(discography.length) },
                ].map((row) => (
                  <div key={row.k} className="pb-3 border-b border-black/10 space-y-0.5">
                    <div
                      className="text-[9px] uppercase tracking-[0.2em] text-black/45"
                      style={{ fontFamily: MONO }}
                    >
                      {row.k}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#0B0B0B] break-words">
                      {row.v}
                    </div>
                  </div>
                ))}
              </aside>
            </div>
          </div>
        </PageShell>
      )}

      {/* PAGE 03 — BIOGRAPHY */}
      {showPage(3) && (
        <PageShell num="03" label="Biography" artistName={artistName} theme="obsidian2">
          <div className="flex-1 flex flex-col gap-6">
            <div className="flex items-end justify-between gap-4 pb-4 border-b border-white/15">
              <div className="space-y-1.5">
                <div
                  className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                  style={{ color: SIGNAL_RED, fontFamily: MONO }}
                >
                  Section II · Press Biography
                </div>
                <h2
                  className="text-3xl sm:text-5xl font-semibold leading-none"
                  style={{ fontFamily: SERIF }}
                >
                  The Story of {artistName}
                </h2>
              </div>
              {effectiveShortBio && (
                <button
                  type="button"
                  onClick={handleCopyShortBio}
                  className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-white/70 hover:text-white cursor-pointer shrink-0 pb-1"
                  style={{ fontFamily: MONO }}
                >
                  {copiedBio ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedBio ? "Copied" : "Copy Short Bio"}
                </button>
              )}
            </div>

            {/* Short Press Bio */}
            <div className="space-y-2 pb-6 border-b border-white/12">
              <div
                className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                style={{ fontFamily: MONO }}
              >
                Short Press Bio · For Listings, Billboards &amp; Radio Intros
              </div>
              {effectiveShortBio ? (
                <p
                  className="text-lg sm:text-xl italic leading-relaxed text-[#F5F2EB]"
                  style={{ fontFamily: SERIF }}
                >
                  {effectiveShortBio}
                </p>
              ) : (
                <MissingNotice label="Short press biography" onEdit={onEditMissing} isDark />
              )}
            </div>

            {/* Extended Biography */}
            <div className="space-y-3 flex-1">
              <div
                className="text-[9px] uppercase tracking-[0.22em]"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Extended Editorial Biography
              </div>
              {effectiveExtendedBio ? (
                <div className="text-xs sm:text-[13px] leading-[1.8] text-white/80 whitespace-pre-line columns-1 sm:columns-2 gap-8">
                  <span
                    className="float-left text-5xl leading-[0.82] pr-2 pt-1 font-semibold"
                    style={{ fontFamily: SERIF, color: SIGNAL_RED }}
                  >
                    {effectiveExtendedBio.charAt(0)}
                  </span>
                  {effectiveExtendedBio.slice(1)}
                </div>
              ) : (
                <MissingNotice label="Extended artist biography" onEdit={onEditMissing} isDark />
              )}
            </div>
          </div>
        </PageShell>
      )}

      {/* PAGE 04 — MUSIC & DISCOGRAPHY */}
      {showPage(4) && (
        <PageShell num="04" label="Discography" artistName={artistName} theme="paper">
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-black/15 space-y-1.5">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section III · Music &amp; Discography
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-none"
                style={{ fontFamily: SERIF }}
              >
                Selected Releases
              </h2>
            </div>

            {discography.length > 0 ? (
              <div className="space-y-4">
                {discography.slice(0, 6).map((rel, idx) => (
                  <div
                    key={rel.id || idx}
                    className="grid grid-cols-12 gap-4 items-center pb-4 border-b border-black/12"
                  >
                    <div className="col-span-3 sm:col-span-2">
                      {isSafeHttpOrDataImageUrl(rel.coverUrl) ? (
                        <img
                          src={rel.coverUrl}
                          alt={rel.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square object-cover border border-black/15"
                        />
                      ) : (
                        <div
                          className="w-full aspect-square bg-[#0B0B0B] text-white/40 flex items-center justify-center text-lg font-semibold"
                          style={{ fontFamily: SERIF }}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </div>
                      )}
                    </div>
                    <div className="col-span-9 sm:col-span-7 space-y-1 min-w-0">
                      <div
                        className="text-[9px] uppercase tracking-[0.18em] text-black/50"
                        style={{ fontFamily: MONO }}
                      >
                        {rel.releaseType} · {rel.releaseDate || "Date TBA"}
                        {rel.genre ? ` · ${rel.genre}` : ""}
                      </div>
                      <h3
                        className="text-lg sm:text-xl font-semibold leading-tight text-[#0B0B0B] truncate"
                        style={{ fontFamily: SERIF }}
                      >
                        {rel.title}
                      </h3>
                      {rel.narrative && (
                        <p className="text-[11px] text-black/65 line-clamp-2 leading-relaxed">
                          {rel.narrative}
                        </p>
                      )}
                    </div>
                    <div className="col-span-12 sm:col-span-3 flex sm:flex-col sm:items-end gap-2 text-[10px]" style={{ fontFamily: MONO }}>
                      <span className="text-black/55 tabular-nums">
                        {rel.trackCount} {rel.trackCount === 1 ? "Track" : "Tracks"}
                      </span>
                      {rel.dspLinks?.[0] && safeHref(rel.dspLinks[0].url) && (
                        <a
                          href={safeHref(rel.dspLinks[0].url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 uppercase tracking-[0.14em] font-semibold hover:underline"
                          style={{ color: SIGNAL_RED }}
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
              <MissingNotice label="Canonical workspace releases" onEdit={onEditMissing} isDark={false} />
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 05 — ARTIST HIGHLIGHTS */}
      {showPage(5) && (
        <PageShell num="05" label="Highlights" artistName={artistName} theme="obsidian">
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-white/15 space-y-1.5">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section IV · Milestones &amp; Highlights
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-none"
                style={{ fontFamily: SERIF }}
              >
                Career Markers
              </h2>
            </div>

            {highlightsList.length > 0 ? (
              <ol className="divide-y divide-white/12">
                {highlightsList.map((item, i) => (
                  <li key={i} className="py-4 flex items-baseline gap-5">
                    <span
                      className="text-2xl sm:text-3xl font-semibold tabular-nums shrink-0 w-10"
                      style={{ color: SIGNAL_RED, fontFamily: SERIF }}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm sm:text-base text-white/90 leading-relaxed">
                      {item}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <MissingNotice
                label="Verified career milestones, performances, or placements"
                onEdit={onEditMissing}
                isDark
              />
            )}

            {ctx.careerGoals && (
              <div className="mt-auto pt-5 border-t border-white/15 space-y-1.5">
                <div
                  className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                  style={{ fontFamily: MONO }}
                >
                  Current Chapter &amp; Direction
                </div>
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed whitespace-pre-line">
                  {ctx.careerGoals}
                </p>
              </div>
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 06 — PRESS & RECOGNITION */}
      {showPage(6) && (
        <PageShell num="06" label="Press & Recognition" artistName={artistName} theme="paper">
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-black/15 space-y-1.5">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section V · Press &amp; Recognition
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-none"
                style={{ fontFamily: SERIF }}
              >
                Selected Coverage
              </h2>
            </div>

            {pressCoverage.length > 0 ? (
              <div className="space-y-6">
                {pressCoverage.map((mention, idx) => {
                  const link = safeHref(mention.url);
                  return (
                    <div key={idx} className="pb-6 border-b border-black/12 space-y-2">
                      <div
                        className="flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.2em] text-black/55"
                        style={{ fontFamily: MONO }}
                      >
                        <span className="font-semibold text-[#0B0B0B]">{mention.publication}</span>
                        <span>{mention.date || ""}</span>
                      </div>
                      {mention.quote ? (
                        <blockquote
                          className="text-xl sm:text-2xl italic leading-snug text-[#0B0B0B]"
                          style={{ fontFamily: SERIF }}
                        >
                          “{mention.quote}”
                        </blockquote>
                      ) : (
                        <h3
                          className="text-lg sm:text-xl font-semibold text-[#0B0B0B]"
                          style={{ fontFamily: SERIF }}
                        >
                          {mention.headline}
                        </h3>
                      )}
                      {link && (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] font-semibold hover:underline"
                          style={{ color: SIGNAL_RED, fontFamily: MONO }}
                        >
                          Read Article <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                <MissingNotice
                  label="Confirmed press quotes, interviews, or editorial coverage"
                  onEdit={onEditMissing}
                  isDark={false}
                />
                <p className="text-[11px] text-black/55 leading-relaxed">
                  KeedoHub never fabricates press quotes, publication mentions, or streaming milestones. Add confirmed clippings when available.
                </p>
              </div>
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 07 — VISUAL IDENTITY & IMAGERY */}
      {showPage(7) && (
        <PageShell num="07" label="Visual Identity" artistName={artistName} theme="obsidian2">
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-white/15 space-y-1.5">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section VI · Visual Identity &amp; Imagery
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-none"
                style={{ fontFamily: SERIF }}
              >
                Art Direction &amp; Plates
              </h2>
            </div>

            {/* Palette Swatches */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Primary", hex: primaryHex },
                { label: "Secondary", hex: secondaryHex },
                { label: "Accent", hex: accentHex },
              ].map((sw) => (
                <div key={sw.label} className="space-y-1.5">
                  <div
                    className="h-12 sm:h-16 border border-white/15"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.14em]" style={{ fontFamily: MONO }}>
                    <span className="text-white/55">{sw.label}</span>
                    <span className="text-white/90 tabular-nums">{sw.hex.toUpperCase()}</span>
                  </div>
                </div>
              ))}
            </div>

            {visualDirection && (
              <p className="text-xs sm:text-[13px] text-white/75 leading-relaxed whitespace-pre-line border-t border-white/12 pt-4">
                {visualDirection}
              </p>
            )}

            {/* Gallery Plates */}
            {approvedImages.length > 0 ? (
              <div className="grid grid-cols-2 gap-3.5 mt-auto">
                {approvedImages.slice(0, 4).map((img, i) => (
                  <figure key={img.id || i} className="space-y-1.5">
                    <div className="aspect-[4/3] overflow-hidden border border-white/15 bg-black">
                      <img
                        src={img.url}
                        alt={img.caption || `${artistName} press image ${i + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <figcaption
                      className="text-[9px] uppercase tracking-[0.16em] text-white/55 truncate"
                      style={{ fontFamily: MONO }}
                    >
                      Fig. {String(i + 1).padStart(2, "0")} · {img.caption || img.category}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <MissingNotice
                label="Approved press photography & campaign stills"
                onEdit={onEditMissing}
                isDark
              />
            )}
          </div>
        </PageShell>
      )}

      {/* PAGE 08 — CONTACT & BOOKING */}
      {showPage(8) && (
        <PageShell num="08" label="Contact & Booking" artistName={artistName} theme="obsidian">
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-2 pb-5 border-b border-white/15">
              <div
                className="text-[10px] uppercase tracking-[0.24em] font-semibold"
                style={{ color: SIGNAL_RED, fontFamily: MONO }}
              >
                Section VII · Representation &amp; Press Desk
              </div>
              <h2
                className="text-3xl sm:text-5xl font-semibold leading-none"
                style={{ fontFamily: SERIF }}
              >
                Bookings, Press &amp; Official Links
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
              <div className="space-y-4">
                <h3
                  className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                  style={{ fontFamily: MONO }}
                >
                  Direct Representation
                </h3>
                <div className="space-y-3 text-sm">
                  <div className="pb-3 border-b border-white/10">
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Contact</div>
                    <div className="font-semibold text-[#F5F2EB] mt-0.5">{bookingContact}</div>
                  </div>
                  <div className="pb-3 border-b border-white/10">
                    <div className="text-[10px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Email</div>
                    {emailVal ? (
                      <a href={`mailto:${emailVal}`} className="font-semibold text-[#F5F2EB] hover:underline mt-0.5 block break-all">
                        {emailVal}
                      </a>
                    ) : (
                      <div className="text-white/45 mt-0.5">Not set</div>
                    )}
                  </div>
                  {phoneVal && (
                    <div className="pb-3 border-b border-white/10">
                      <div className="text-[10px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Telephone</div>
                      <div className="font-semibold text-[#F5F2EB] mt-0.5">{phoneVal}</div>
                    </div>
                  )}
                  {websiteHref && (
                    <div className="pb-3 border-b border-white/10">
                      <div className="text-[10px] uppercase tracking-[0.16em] text-white/45" style={{ fontFamily: MONO }}>Website</div>
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold hover:underline mt-0.5 break-all"
                        style={{ color: SIGNAL_RED }}
                      >
                        {ctx.website} <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <h3
                  className="text-[9px] uppercase tracking-[0.22em] text-white/45"
                  style={{ fontFamily: MONO }}
                >
                  Official Platforms
                </h3>
                {socialLinks.length > 0 ? (
                  <ul className="divide-y divide-white/10">
                    {socialLinks.map((lnk, i) => {
                      const href = safeHref(lnk.url);
                      if (!href) return null;
                      return (
                        <li key={i} className="py-2.5 flex items-center justify-between gap-3">
                          <span className="text-xs sm:text-sm font-medium text-white/85 capitalize">
                            {lnk.label}
                          </span>
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] font-semibold hover:underline shrink-0"
                            style={{ color: SIGNAL_RED, fontFamily: MONO }}
                          >
                            Open <ArrowUpRight className="w-3 h-3" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <MissingNotice label="Official DSP & social links" onEdit={onEditMissing} isDark />
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-white/15 flex items-end justify-between gap-4">
              <div
                className="text-3xl sm:text-4xl font-semibold tracking-tight text-white/90"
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
