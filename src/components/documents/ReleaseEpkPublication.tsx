import React from "react";
import { ArrowUpRight, Disc3, Edit3 } from "lucide-react";
import { isSafeHttpOrDataImageUrl } from "../../data/documentLayoutSpecs";
import type {
  DocumentCreditItemDto,
  DocumentIdentityContextDto,
  DocumentLinkItemDto,
  DocumentTrackItemDto,
} from "../../services/api";

export const RELEASE_EPK_PAGES = [
  { page: 1, label: "Cover Spread", short: "01" },
  { page: 2, label: "Fact Sheet", short: "02" },
  { page: 3, label: "Tracks & Credits", short: "03" },
  { page: 4, label: "Artist & Press", short: "04" },
] as const;

interface ReleaseEpkPublicationProps {
  identityContext?: Partial<DocumentIdentityContextDto> | Record<string, any> | null;
  values?: Record<string, string>;
  activePage?: number | "all";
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

function ReleasePageShell({
  num,
  label,
  releaseTitle,
  artistName,
  theme,
  children,
}: {
  num: string;
  label: string;
  releaseTitle: string;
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
          {artistName} · {releaseTitle}
        </span>
        <span className="shrink-0">
          {label} <span style={{ color: SIGNAL_RED }}>·</span> Release EPK
        </span>
      </header>
      <div className="flex-1 px-6 sm:px-10 py-6 sm:py-8 flex flex-col min-h-0 overflow-hidden">
        {children}
      </div>
      <footer
        className="px-6 sm:px-10 py-3.5 border-t flex items-center justify-between text-[9px] sm:text-[10px] tracking-[0.2em] uppercase"
        style={{ borderColor: rule, color: muted, fontFamily: MONO }}
      >
        <span className="truncate">Official Release Press Kit</span>
        <span className="tabular-nums shrink-0 font-semibold" style={{ color: isDark ? "#F5F2EB" : "#0B0B0B" }}>
          {num} <span style={{ color: SIGNAL_RED }}>/</span> 04
        </span>
      </footer>
    </article>
  );
}

export const ReleaseEpkPublication: React.FC<ReleaseEpkPublicationProps> = ({
  identityContext,
  values = {},
  activePage = "all",
  onEditMissing,
  documentId,
  updatedAt,
}) => {
  const ctx = (identityContext || {}) as Partial<DocumentIdentityContextDto>;
  const artistName = String(
    values.stageName || ctx.releaseArtistName || ctx.displayName || "Artist"
  ).trim();
  const releaseTitle = String(values.releaseTitle || ctx.releaseTitle || "Untitled Release").trim();
  const releaseType = String(values.releaseType || ctx.releaseType || "Release").trim();
  const releaseDate = String(values.releaseDate || ctx.releaseDate || "Date TBA").trim();
  const genre = String(values.genre || ctx.releaseGenre || ctx.sector || "").trim();
  const isrc = String(values.isrc || ctx.releaseIsrc || "").trim();
  const status = String(ctx.releaseStatus || "In Progress").trim();
  const narrative = String(
    values.dspStrategy || values.releaseNarrative || ctx.releaseNarrative || ""
  ).trim();
  const featured = Array.isArray(ctx.releaseFeaturedArtists)
    ? ctx.releaseFeaturedArtists.filter(Boolean)
    : [];
  const tracks: DocumentTrackItemDto[] = Array.isArray(ctx.releaseTracks)
    ? ctx.releaseTracks
    : [];
  const credits: DocumentCreditItemDto[] = Array.isArray(ctx.releaseCredits)
    ? ctx.releaseCredits
    : [];
  const dspLinks: DocumentLinkItemDto[] = [
    ...(Array.isArray(ctx.releaseDspLinks) ? ctx.releaseDspLinks : []),
    ...(Array.isArray(ctx.releaseSmartLinks) ? ctx.releaseSmartLinks : []),
  ].filter((l) => l && safeHref(l.url));
  const coverUrl = isSafeHttpOrDataImageUrl(ctx.releaseCoverUrl) ? ctx.releaseCoverUrl : "";
  const shortBio = String(ctx.artistBioShort || ctx.bio || "").trim();
  const emailVal = String(ctx.email || "").trim();
  const phoneVal = String(ctx.phone || "").trim();
  const websiteHref = safeHref(ctx.website);
  const issueDate = (updatedAt || ctx.releaseUpdatedAt || new Date().toISOString()).slice(0, 10);

  const showPage = (p: number) => activePage === "all" || activePage === p;

  return (
    <div className="space-y-8 w-full max-w-[780px] mx-auto">
      {/* PAGE 01 — RELEASE COVER SPREAD */}
      {showPage(1) && (
        <ReleasePageShell
          num="01"
          label="Cover Spread"
          releaseTitle={releaseTitle}
          artistName={artistName}
          theme="obsidian"
        >
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div
                  className="text-[10px] uppercase tracking-[0.26em] font-semibold"
                  style={{ color: SIGNAL_RED, fontFamily: MONO }}
                >
                  {releaseType} · Official Release EPK
                </div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-white/50" style={{ fontFamily: MONO }}>
                  {[releaseDate, genre].filter(Boolean).join(" · ")}
                </div>
              </div>
              {documentId && (
                <div className="text-[9px] uppercase tracking-[0.2em] text-white/40" style={{ fontFamily: MONO }}>
                  {documentId}
                </div>
              )}
            </div>

            <div className="my-auto flex flex-col items-center text-center gap-6">
              {coverUrl ? (
                <div className="w-full max-w-[340px] aspect-square overflow-hidden border border-white/15 shadow-2xl">
                  <img
                    src={coverUrl}
                    alt={`${releaseTitle} cover artwork`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-full max-w-[320px] aspect-square border border-dashed border-white/25 bg-[#0C0C0C] flex flex-col items-center justify-center gap-3 p-6">
                  <Disc3 className="w-10 h-10 text-white/25" />
                  <span className="text-[10px] uppercase tracking-[0.2em] text-white/45" style={{ fontFamily: MONO }}>
                    Cover Artwork Pending
                  </span>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.22em] text-white/55 mb-1" style={{ fontFamily: MONO }}>
                  {artistName}
                  {featured.length > 0 ? ` feat. ${featured.join(", ")}` : ""}
                </div>
                <h1
                  className="text-4xl sm:text-6xl font-semibold leading-[0.96] tracking-[-0.025em] text-[#F5F2EB] break-words"
                  style={{ fontFamily: SERIF }}
                >
                  {releaseTitle}
                </h1>
              </div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-white/45 sm:text-right shrink-0" style={{ fontFamily: MONO }}>
                {tracks.length} {tracks.length === 1 ? "Track" : "Tracks"}
                <br />
                Issued {issueDate}
              </div>
            </div>
          </div>
        </ReleasePageShell>
      )}

      {/* PAGE 02 — FACT SHEET & STORY */}
      {showPage(2) && (
        <ReleasePageShell
          num="02"
          label="Fact Sheet & Story"
          releaseTitle={releaseTitle}
          artistName={artistName}
          theme="paper"
        >
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-black/15 space-y-1.5">
              <div className="text-[10px] uppercase tracking-[0.24em] font-semibold" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                Official Release Information
              </div>
              <h2 className="text-3xl sm:text-5xl font-semibold leading-none" style={{ fontFamily: SERIF }}>
                Fact Sheet &amp; Narrative
              </h2>
            </div>

            {/* Accession Fact Grid */}
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 pb-6 border-b border-black/15">
              {[
                { k: "Release Title", v: releaseTitle },
                { k: "Primary Artist", v: artistName },
                { k: "Format", v: releaseType },
                { k: "Release Date", v: releaseDate },
                { k: "Genre", v: genre || "—" },
                { k: "ISRC / Code", v: isrc || "Not assigned" },
                { k: "Track Count", v: String(tracks.length) },
                { k: "Status", v: status.replace(/_/g, " ") },
                { k: "Featured", v: featured.length > 0 ? featured.join(", ") : "Solo" },
              ].map((item) => (
                <div key={item.k} className="space-y-0.5">
                  <dt className="text-[9px] uppercase tracking-[0.2em] text-black/48" style={{ fontFamily: MONO }}>
                    {item.k}
                  </dt>
                  <dd className="text-xs sm:text-sm font-semibold text-[#0B0B0B] break-words capitalize">
                    {item.v}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Narrative */}
            <div className="space-y-3 flex-1">
              <h3 className="text-[10px] uppercase tracking-[0.22em] font-semibold" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                Editorial Pitch &amp; Release Story
              </h3>
              {narrative ? (
                <div className="text-xs sm:text-sm leading-[1.8] text-[#1C1917] whitespace-pre-line">
                  <span
                    className="float-left text-5xl leading-[0.82] pr-2 pt-1 font-semibold"
                    style={{ fontFamily: SERIF, color: SIGNAL_RED }}
                  >
                    {narrative.charAt(0)}
                  </span>
                  {narrative.slice(1)}
                </div>
              ) : (
                <div className="py-5 px-4 border border-dashed border-black/25 flex items-center justify-between gap-3">
                  <span className="text-xs text-black/60">No release narrative added yet.</span>
                  {onEditMissing && (
                    <button
                      type="button"
                      onClick={() => onEditMissing("Release narrative / editorial pitch")}
                      className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] font-semibold cursor-pointer"
                      style={{ color: SIGNAL_RED, fontFamily: MONO }}
                    >
                      <Edit3 className="w-3 h-3" /> Add Story
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </ReleasePageShell>
      )}

      {/* PAGE 03 — TRACKLIST, CREDITS & LINKS */}
      {showPage(3) && (
        <ReleasePageShell
          num="03"
          label="Tracks & Credits"
          releaseTitle={releaseTitle}
          artistName={artistName}
          theme="obsidian2"
        >
          <div className="flex-1 flex flex-col gap-6">
            <div className="pb-4 border-b border-white/15 space-y-1.5">
              <div className="text-[10px] uppercase tracking-[0.24em] font-semibold" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                Canonical Release Record
              </div>
              <h2 className="text-3xl sm:text-5xl font-semibold leading-none" style={{ fontFamily: SERIF }}>
                Tracklist, Credits &amp; Links
              </h2>
            </div>

            {/* Tracklist Table */}
            <div className="space-y-2">
              <h3 className="text-[9px] uppercase tracking-[0.22em] text-white/45" style={{ fontFamily: MONO }}>
                Tracklisting ({tracks.length})
              </h3>
              {tracks.length > 0 ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/20 text-[9px] uppercase tracking-[0.18em] text-white/45" style={{ fontFamily: MONO }}>
                      <th className="py-2 pr-3 w-10">#</th>
                      <th className="py-2 pr-3">Track Title</th>
                      <th className="py-2 pr-3 hidden sm:table-cell">ISRC</th>
                      <th className="py-2 text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {tracks.map((t, i) => (
                      <tr key={i}>
                        <td className="py-2.5 pr-3 tabular-nums text-white/45" style={{ fontFamily: MONO }}>
                          {String(t.trackNumber || i + 1).padStart(2, "0")}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#F5F2EB]">
                          {t.title}
                          {t.featuredArtists && t.featuredArtists.length > 0 && (
                            <span className="text-white/50 text-[11px]">
                              {" "}feat. {t.featuredArtists.join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 hidden sm:table-cell text-[11px] text-white/50 tabular-nums" style={{ fontFamily: MONO }}>
                          {t.isrc || "—"}
                        </td>
                        <td className="py-2.5 text-right text-[11px] text-white/60 tabular-nums" style={{ fontFamily: MONO }}>
                          {t.duration || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-xs text-white/50 py-3 border-b border-white/10">
                  No tracks recorded on this release yet.
                </p>
              )}
            </div>

            {/* Credits */}
            <div className="space-y-2">
              <h3 className="text-[9px] uppercase tracking-[0.22em] text-white/45" style={{ fontFamily: MONO }}>
                Production &amp; Songwriting Credits
              </h3>
              {credits.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                  {credits.map((c, i) => (
                    <div key={i} className="pb-2 border-b border-white/10 flex items-baseline justify-between gap-3">
                      <span className="text-xs font-semibold text-[#F5F2EB]">{c.name}</span>
                      <span className="text-[10px] uppercase tracking-[0.12em] text-white/50 text-right" style={{ fontFamily: MONO }}>
                        {c.role}
                      </span>
                    </div>
                  ))}
                </div>
              ) : values.teamCredits ? (
                <p className="text-xs text-white/75 whitespace-pre-line leading-relaxed">{values.teamCredits}</p>
              ) : (
                <p className="text-xs text-white/50">No verified contributor credits recorded yet.</p>
              )}
            </div>

            {/* DSP / Listening Links */}
            <div className="space-y-2 mt-auto pt-4 border-t border-white/15">
              <h3 className="text-[9px] uppercase tracking-[0.22em]" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                Official Listening &amp; Campaign Links
              </h3>
              {dspLinks.length > 0 ? (
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {dspLinks.map((lnk, i) => {
                    const href = safeHref(lnk.url);
                    if (!href) return null;
                    return (
                      <a
                        key={i}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5F2EB] hover:underline"
                      >
                        {lnk.label}
                        <ArrowUpRight className="w-3.5 h-3.5" style={{ color: SIGNAL_RED }} />
                      </a>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-white/50">
                  Add streaming or smart links to this release record to populate clickable press links.
                </p>
              )}
            </div>
          </div>
        </ReleasePageShell>
      )}

      {/* PAGE 04 — ABOUT THE ARTIST & PRESS DESK */}
      {showPage(4) && (
        <ReleasePageShell
          num="04"
          label="Artist & Press Desk"
          releaseTitle={releaseTitle}
          artistName={artistName}
          theme="paper"
        >
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="pb-4 border-b border-black/15 space-y-1.5">
                <div className="text-[10px] uppercase tracking-[0.24em] font-semibold" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                  About the Artist
                </div>
                <h2 className="text-3xl sm:text-5xl font-semibold leading-none" style={{ fontFamily: SERIF }}>
                  {artistName}
                </h2>
              </div>

              {shortBio ? (
                <p className="text-sm sm:text-base leading-[1.75] text-[#1C1917] whitespace-pre-line">
                  {shortBio}
                </p>
              ) : (
                <p className="text-xs text-black/55">
                  Complete your artist biography in Artist DNA to populate this closing page automatically.
                </p>
              )}
            </div>

            <div className="pt-6 border-t border-black/15 space-y-4">
              <div className="text-[10px] uppercase tracking-[0.24em] font-semibold" style={{ color: SIGNAL_RED, fontFamily: MONO }}>
                Press, Radio &amp; Booking Inquiries
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-[9px] uppercase tracking-[0.18em] text-black/48" style={{ fontFamily: MONO }}>Contact</div>
                  <div className="font-semibold text-[#0B0B0B] mt-0.5">{ctx.ownerName || artistName}</div>
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.18em] text-black/48" style={{ fontFamily: MONO }}>Email</div>
                  {emailVal ? (
                    <a href={`mailto:${emailVal}`} className="font-semibold text-[#0B0B0B] hover:underline mt-0.5 block break-all">
                      {emailVal}
                    </a>
                  ) : (
                    <div className="text-black/45 mt-0.5">Not set</div>
                  )}
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-[0.18em] text-black/48" style={{ fontFamily: MONO }}>Website / Phone</div>
                  <div className="font-semibold text-[#0B0B0B] mt-0.5 break-all">
                    {websiteHref ? (
                      <a href={websiteHref} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {ctx.website}
                      </a>
                    ) : (
                      phoneVal || "—"
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ReleasePageShell>
      )}
    </div>
  );
};
