import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-quality-upgrade-"));
const tempDbPath = path.join(tempDir, "test_quality_db.json");
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = path.join(tempDir, "private_audio");
process.env.KEEDOHUB_COVER_DIR = path.join(tempDir, "covers");
process.env.NODE_ENV = "test";
process.env.ALLOW_DEMO_MODE = "true";

describe("Campaign Kit Quality Upgrade — Typography, Surfaces, Copy & Regression Protection", () => {
  before(async () => {
    const dbMod = await import("../server/db");
    await dbMod.db.initialize();
  });

  after(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("mvgText and mvgTextMultiline preserve apostrophes, Latin accents, and intentional line breaks", async () => {
    const { mvgText, mvgTextMultiline } = await import("../server/domain/artworkPrimitives");

    const single = mvgText("Asaké & Rémi's \"Don't Wait\" — Björk");
    assert.ok(single.includes("Asaké"), "should preserve é accent");
    assert.ok(single.includes("Rémi\u2019s"), "should preserve Rémi and convert ASCII apostrophe to curly apostrophe");
    assert.ok(single.includes("Don\u2019t"), "should convert Don't apostrophe cleanly instead of stripping");
    assert.ok(single.includes("Björk"), "should preserve ö accent");
    assert.ok(!single.includes("'"), "must not leave raw ASCII single quote that breaks MVG token parsing");

    const multi = mvgTextMultiline("Don't leave your coat\nIt's a long walk to Rémi's gate");
    assert.deepEqual(multi.split("\n"), [
      "Don\u2019t leave your coat",
      "It\u2019s a long walk to Rémi\u2019s gate",
    ]);
  });

  it("fitTextBlockToBox and wrapWords wrap losslessly, hyphenate ultra-long words, preserve newlines, and report overflow honestly", async () => {
    const { fitTextBlockToBox, wrapWords } = await import("../server/domain/artworkPrimitives");

    // Intentional line breaks preserved
    const multiLines = wrapWords("First line stays intact\nSecond line stays intact", 28, 4, {
      preserveNewlines: true,
    });
    assert.equal(multiLines.length, 2);
    assert.equal(multiLines[0], "First line stays intact");
    assert.equal(multiLines[1], "Second line stays intact");

    // Ultra-long single word splits cleanly with hyphen
    const splitLong = wrapWords("SUPERCALIFRAGILISTICEXPIALIDOCIOUS", 12, 6, { preserveAll: true });
    assert.ok(splitLong.length >= 3, "should split ultra-long single word across multiple lines");
    assert.ok(splitLong[0].endsWith("-"), "should hyphenate split segments cleanly");

    // Serif box fitting accounts for wide glyph ratios + readability scaling without silent dropping
    const fitted = fitTextBlockToBox({
      text: "ASAKÉ & THE MIDNIGHT LAGOS BRASS ENSEMBLE",
      maxWidthPx: 460,
      maxHeightPx: 68,
      baseFontSize: 20,
      minFontSize: 12,
      lineHeightRatio: 1.12,
      maxLines: 2,
      fontHint: "classic_serif",
    });
    assert.equal(fitted.truncated, false, "should fit long artist name on 2 lines inside chip box");
    assert.ok(fitted.lines.join(" ").includes("ENSEMBLE"), "must preserve full artist name without dropping trailing words");

    // Genuine overflow sets truncated + structured overflowWarning
    const overflow = fitTextBlockToBox({
      text: "WORD ".repeat(80).trim(),
      maxWidthPx: 220,
      maxHeightPx: 44,
      baseFontSize: 20,
      minFontSize: 12,
      maxLines: 2,
      fontHint: "DejaVu Serif",
    });
    assert.equal(overflow.truncated, true);
    assert.ok(overflow.overflowWarning && overflow.overflowWarning.length > 0);
    assert.ok(overflow.lines[overflow.lines.length - 1].endsWith("\u2026"));
  });

  it("buildSpecimenChipMvg preserves long values without hard slice truncation", async () => {
    const { buildSpecimenChipMvg } = await import("../server/domain/artworkPrimitives");
    const mvg = buildSpecimenChipMvg(
      400,
      200,
      500,
      78,
      "ARTIST",
      "Asaké & The Midnight Lagos Brass Ensemble",
      "#E85D2A",
      "#FAF7F2",
      "#D6CFC2",
      "#6B655B",
      "#111318",
      "classic_serif",
      "DejaVu Sans Mono"
    );
    assert.ok(mvg.includes("Asaké"), "should preserve accented artist name");
    assert.ok(mvg.includes("Ensemble"), "should never slice off trailing word 'Ensemble'");
  });

  it("mvgLinesToSvgElements preserves stroked outlined text and does not distort glyphs horizontally", async () => {
    const { mvgLinesToSvgElements } = await import("../server/audio/serverlessImageRenderer");
    const els = mvgLinesToSvgElements(
      [
        "font Archivo-Black font-size 110 fill none stroke #F1F5F9 stroke-width 2.5 text 48,140 'PRE-SAVE'",
        "font DejaVu-Serif font-size 40 fill #111318 stroke none text 48,220 'DON\u2019T WAIT TILL MIDNIGHT\u2019S LAST FERRY CROSSES THE HARBOUR'",
      ],
      1080,
      1080
    );
    const joined = els.join("\n");
    assert.ok(joined.includes('fill="none"'), "outlined text must keep fill=none");
    assert.ok(joined.includes('stroke="#F1F5F9"'), "outlined text must keep stroke color");
    assert.ok(joined.includes('stroke-width="2.5"'), "outlined text must keep stroke width");
    assert.ok(!joined.includes("lengthAdjust=\"spacingAndGlyphs\""), "must never horizontally squash glyphs");
  });

  it("countdown_7day_story derives numeral dynamically, surfaces alternate, and non-date cards omit forced dates", async () => {
    const { buildCampaignPosterPlan } = await import("../server/domain/stageArtboardBuilders");

    const baseCtx = {
      w: 1080,
      h: 1080,
      stageLabel: "PRE-RELEASE",
      artistName: "Sade Ade",
      releaseTitle: "Harbour Lights",
      releaseType: "Single",
      genre: "Alt-Afro",
      releaseDate: "2027-08-15",
      versionNumber: 1,
      pal: {
        isLight: false,
        canvas: "#101218",
        surface: "#181A22",
        surfaceAlt: "#222530",
        hairline: "rgba(255,255,255,0.14)",
        inkPrimary: "#F4EFE6",
        inkSecondary: "#CBD5E1",
        inkMuted: "#9CA3AF",
        accent: "#E85D2A",
        accentInk: "#FFFFFF",
        vinylBg: "#111216",
        vinylRing: "#2D2F38",
        bar1: "#E85D2A",
        bar2: "#F4EFE6",
        bar3: "#64748B",
        coverBorder: "#F4EFE6",
        nodeIdle: "#334155",
      },
      themeMode: "dna" as const,
      displayFont: "classic_serif",
      monoFont: "DejaVu Sans Mono",
      bodyFont: "DejaVu Sans",
      lyrics: "Don't leave your coat on the stairwell\nIt's a long walk back to Rémi's gate",
      songStory: "Written after a late ferry crossing.",
      ctaText: "Save this release",
      subline: "Sade Ade · Single",
      headline: "Harbour Lights",
    };

    for (const [offset, expected] of [
      ["T-7", "07"],
      ["T-2", "02"],
      ["T-1", "01"],
      ["T-0", "00"],
    ] as const) {
      const plan = buildCampaignPosterPlan({
        ...baseCtx,
        deliverableKey: "countdown_7day_story",
        offsetLabel: offset,
      });
      const textDump = [...plan.prePlateMvg, ...plan.postPlateMvg].join("\n");
      assert.ok(textDump.includes(`'${expected}'`), `offset ${offset} should render numeral '${expected}'`);
    }

    // Surface alternation across consecutive default deliverables
    const seqKeys = [
      "cover_art_direction",
      "press_onesheet_bio",
      "presave_smartlink_hero",
      "sound_dna_story_carousel_slide_1",
      "release_date_announcement",
      "dsp_curator_pitch_pack",
      "countdown_7day_story",
      "pre_save_24h_reminder",
    ];
    const polarities = seqKeys.map((deliverableKey) =>
      buildCampaignPosterPlan({
        ...baseCtx,
        deliverableKey,
        offsetLabel: "T-7",
      }).isLight
    );
    const hasLight = polarities.some(Boolean);
    const hasDark = polarities.some((p) => !p);
    assert.ok(hasLight && hasDark, "Editorial Launch should mix both light archival and dark obsidian surfaces");

    // Date restraint: non-date cards omit release date while release_date_announcement keeps it prominent
    const coverPlan = buildCampaignPosterPlan({ ...baseCtx, deliverableKey: "cover_art_direction", offsetLabel: "T-14" });
    assert.ok(![...coverPlan.prePlateMvg, ...coverPlan.postPlateMvg].join("\n").includes("2027-08-15"));

    const pitchPlan = buildCampaignPosterPlan({ ...baseCtx, deliverableKey: "dsp_curator_pitch_pack", offsetLabel: "T-6" });
    assert.ok(![...pitchPlan.prePlateMvg, ...pitchPlan.postPlateMvg].join("\n").includes("2027-08-15"));

    const outNowPlan = buildCampaignPosterPlan({ ...baseCtx, deliverableKey: "out_now_hero_poster", offsetLabel: "T+0" });
    assert.ok(![...outNowPlan.prePlateMvg, ...outNowPlan.postPlateMvg].join("\n").includes("2027-08-15"));

    const announcePlan = buildCampaignPosterPlan({ ...baseCtx, deliverableKey: "release_date_announcement", offsetLabel: "T-7" });
    assert.ok([...announcePlan.prePlateMvg, ...announcePlan.postPlateMvg].join("\n").includes("2027-08-15"));

    // Lyric card preserves apostrophes, accents, and intentional line breaks
    const lyricPlan = buildCampaignPosterPlan({ ...baseCtx, deliverableKey: "lyric_spotlight_quote", offsetLabel: "T+5" });
    const lyricDump = [...lyricPlan.prePlateMvg, ...lyricPlan.postPlateMvg].join("\n");
    assert.ok(lyricDump.includes("Don\u2019t"), "lyric card should preserve apostrophe in Don’t");
    assert.ok(lyricDump.includes("Rémi\u2019s"), "lyric card should preserve Rémi’s accent and apostrophe");
  });

  it("preserves all 4 suites / 75 templates / exact versions, produces clean captions & distinct carousel slides, and keeps sequential unlocking intact", async () => {
    const { CAMPAIGN_TEMPLATE_SUITES, getCampaignTemplatesForSuite } = await import("../server/domain/campaignTemplates");
    const { assembleReleaseCampaignPackage, computeSequentialDeliverableProgression } = await import("../server/domain/releaseCampaignEngine");
    const { db } = await import("../server/db");

    const expectedCounts: Record<string, { count: number; version: string }> = {
      classic_rollout: { count: 21, version: "3.1.0" },
      streaming_velocity: { count: 18, version: "4.0.0" },
      underground_zine: { count: 14, version: "5.0.0" },
      vector_blueprint: { count: 22, version: "6.0.0" },
    };
    assert.equal(CAMPAIGN_TEMPLATE_SUITES.length, 4);
    let totalTemplates = 0;
    for (const suite of CAMPAIGN_TEMPLATE_SUITES) {
      const templates = getCampaignTemplatesForSuite(suite.id);
      assert.equal(templates.length, expectedCounts[suite.id].count, `suite ${suite.id} count mismatch`);
      assert.equal(suite.version, expectedCounts[suite.id].version, `suite ${suite.id} version mismatch`);
      totalTemplates += templates.length;
    }
    assert.equal(totalTemplates, 75);

    const ws = db.createWorkspace("u_qa_upgrade", "Asaké & The Midnight Lagos Brass Ensemble", "artist");
    const release = db.createRelease(ws.id, {
      title: "Don't Wait Till Midnight's Last Ferry Crosses the Harbour",
      artistName: "Asaké & The Midnight Lagos Brass Ensemble",
      releaseType: "Single",
      releaseDate: "2027-08-15",
      genre: "Alt-Afro Soul",
      producer: "Tunde Bakare & Chidi Okafor",
      songStory:
        "Written on the last ferry crossing back to Victoria Island after a thunderstorm knocked out the studio power. We kept the phone voice memo rainstorm under the opening Rhodes chords so the room still breathes.",
      lyrics: {
        fullText: "Don't leave your coat on the stairwell when it rains\nIt's a long walk back to Rémi's harbour gate",
      },
      preSaveLink: "https://presave.example.test/harbour-lights",
      streamingLink: "https://listen.example.test/harbour-lights",
    });

    const assembled = await assembleReleaseCampaignPackage({
      releaseId: release.id,
      actor: { id: "u_qa_upgrade", email: "qa@keedohub.test", fullName: "QA", systemRole: "admin" } as any,
      templateSuiteId: "classic_rollout",
      forceRegenerate: true,
    });
    const pkg = assembled.campaignPackage;

    assert.equal(pkg.deliverables.length, 23, "Editorial Launch must produce 23 deliverables");

    // Carousel slides 1, 2, 3 must each have distinct slide-specific captions
    const carousel = pkg.deliverables.filter((d) => d.key.startsWith("sound_dna_story_carousel"));
    assert.equal(carousel.length, 3);
    assert.ok(carousel[0].caption.includes("Where \""), "Slide 1 should use Slide 1 origin copy");
    assert.ok(carousel[1].caption.includes("Slide 2 goes inside"), "Slide 2 should use Slide 2 sonic texture copy");
    assert.ok(carousel[2].caption.includes("Final slide"), "Slide 3 should use Slide 3 pre-save copy");
    assert.equal(new Set(carousel.map((c) => c.caption)).size, 3, "All 3 carousel slide captions must be distinct");

    // Check every deliverable for copy hygiene, diacritic hashtag normalization, and non-truncated headlines
    for (const d of pkg.deliverables) {
      assert.ok(!d.caption.includes(".."), `double period found in ${d.key}: ${d.caption}`);
      assert.ok(!/motion sleeve activated/i.test(d.caption), `cliché found in ${d.key}`);
      if (d.stage === "release_day" || d.stage === "post_release") {
        assert.ok(!/^Set for \d{4}-\d{2}-\d{2}/i.test(d.caption), `pre-release date phrasing leaked into ${d.stage} (${d.key})`);
      }
      if (d.key === "streaming_canvas_banners") {
        assert.ok(d.headline.includes("Era Header"), `headline truncated: ${d.headline}`);
      }
      if (d.key === "youtube_visualizer_thumb") {
        assert.ok(d.headline.includes("(Official Audio)"), `headline truncated: ${d.headline}`);
      }
      if (d.key === "countdown_7day_story") {
        assert.ok(!/seven-day marker/i.test(d.caption), "countdown caption must not contradict T-2 dayOffset");
      }
      assert.ok(
        d.hashtags.some((h) => h.startsWith("#Asake")),
        `expected ASCII-normalized #Asake... hashtag, got: ${JSON.stringify(d.hashtags)}`
      );
      assert.ok(!/\bso the\./i.test(d.caption), `dangling sentence cut found in ${d.key}: ${d.caption}`);
    }

    // Sequential unlocking & daily cap preserved
    const progression = computeSequentialDeliverableProgression(pkg.deliverables, {
      nowIso: "2027-08-01T12:00:00Z",
    });
    assert.equal(progression.ordered.length, 23);
    assert.equal(progression.summary.unlockedCount, 1);
    assert.equal(progression.summary.lockedCount, 22);
    assert.equal(progression.summary.dailyLimit, 1);
    assert.ok(progression.summary.currentDeliverableKey, "should identify an active sequential deliverable");
    assert.equal(progression.byKey.get(progression.ordered[0].key)?.sequenceUnlocked, true);
    assert.equal(progression.byKey.get(progression.ordered[1].key)?.sequenceUnlocked, false);
  });
});
