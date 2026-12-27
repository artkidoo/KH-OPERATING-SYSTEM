import test from "node:test";
import assert from "node:assert";
import {
  resolveArtworkDirections,
  compileIllustratedArtworkSpec,
} from "../server/ai/illustratedArtworkEngine.ts";

test("Narrative Hip-Hop Comic Art direction is integrated and resolved correctly", () => {
  const directions = resolveArtworkDirections();
  const comicDirection = directions.find((d) => d.id === "narrative-hip-hop-comic");

  assert.ok(comicDirection, "Narrative Hip-Hop Comic Art direction must exist in resolved directions");
  assert.strictEqual(comicDirection.name, "Narrative Hip-Hop Comic Art");
  assert.strictEqual(comicDirection.familyLabel, "Comic Storytelling");
  assert.strictEqual(comicDirection.sortOrder, 1);
  assert.ok(comicDirection.visualLanguage.includes("Street Chronicles"), "Must reference Street Chronicles sub-direction");
  assert.ok(comicDirection.visualLanguage.includes("Studio Stories"), "Must reference Studio Stories sub-direction");
  assert.ok(comicDirection.visualLanguage.includes("Cinematic Comic"), "Must reference Cinematic Comic sub-direction");
  assert.ok(comicDirection.visualLanguage.includes("Character Universe"), "Must reference Character Universe sub-direction");
  assert.ok(comicDirection.visualLanguage.includes("Illustrated Afrofuturism"), "Must reference Illustrated Afrofuturism sub-direction");
});

test("Existing illustration directions are fully preserved", () => {
  const directions = resolveArtworkDirections();
  const expectedIds = [
    "narrative-hip-hop-comic",
    "surreal-comic-universe",
    "illustrated-rap-character",
    "graphic-novel-cinematic",
    "psychedelic-fantasy",
    "neo-graffiti-illustration",
    "cartoon-pop-surrealism",
    "dark-illustrated-mythology",
    "experimental-afrofuturist",
    "hand-inked-underground",
    "dreamlike-illustrated-worlds",
  ];

  for (const id of expectedIds) {
    const found = directions.find((d) => d.id === id);
    assert.ok(found, `Direction ${id} must be present in resolved catalog`);
    assert.strictEqual(found.enabled, true, `Direction ${id} must be enabled`);
  }
});

test("compileIllustratedArtworkSpec builds professional comic prompt spec with artist DNA and release story", () => {
  const directions = resolveArtworkDirections();
  const comicDirection = directions.find((d) => d.id === "narrative-hip-hop-comic")!;

  const spec = compileIllustratedArtworkSpec({
    direction: comicDirection,
    artistContext: {
      artistName: "ZARA NOVA",
      genre: "Hip-Hop // Alternative Rap",
      visualMood: "Moody nocturnal street storytelling with electric neon edge",
      preferredImagery: "Retro boomboxes, neon rain reflections, cinematic character portraits",
      thingsToAvoid: ["blurry face", "stock microphone"],
    },
    releaseContext: {
      releaseTitle: "MIDNIGHT FREQUENCIES",
      releaseType: "Album",
      songStory: "A late-night journey through east London streets, neon signs, and underground studio sessions.",
    },
    brief: {
      projectTitle: "MIDNIGHT FREQUENCIES",
      artistName: "ZARA NOVA",
      genre: "Hip-Hop",
      mood: "Cinematic and soulful",
      concept: "Street Chronicles variation depicting the artist outside an iconic London recording studio under neon rain.",
      characterSubject: "Charismatic artist protagonist with confident facial expression and detailed streetwear",
      environmentMood: "Detailed rainy urban night environment with glowing shop signs",
      aspectRatio: "1:1",
      reserveTypographyZone: true,
      typographyPosition: "bottom",
    },
  });

  assert.ok(spec, "Compilation spec must be generated");
  assert.strictEqual(spec.direction.id, "narrative-hip-hop-comic");
  assert.ok(spec.artistContextSummary.includes("ZARA NOVA"), "Must summarize artist context");
  assert.ok(spec.releaseContextSummary.includes("MIDNIGHT FREQUENCIES"), "Must summarize release context");
  assert.ok(spec.styleSummary.includes("Narrative Hip-Hop Comic Art"), "Must include style summary");
  assert.ok(spec.negativeConstraints.includes("PURE VISUAL ILLUSTRATED ARTWORK ONLY"), "Must enforce negative constraints");
  assert.ok(spec.negativeConstraints.includes("blurry face"), "Must incorporate artist avoidance list");
});

test("Four hand-drawn comic and line-art concepts are integrated inside the Artwork Brain catalog", () => {
  const directions = resolveArtworkDirections();
  const handDrawnIds = [
    "hand-inked-comic-style",
    "underground-hip-hop-art",
    "indie-graphic-novel-line-art",
    "editorial-panorama-line-art",
  ];

  for (const id of handDrawnIds) {
    const dir = directions.find((d) => d.id === id);
    assert.ok(dir, `Hand-drawn direction ${id} must exist in CANONICAL_ARTWORK_DIRECTIONS`);
    assert.strictEqual(dir.enabled, true, `${id} must be enabled`);
    assert.strictEqual(dir.tierAccess, "free", `${id} must be accessible to all artists`);

    const spec = compileIllustratedArtworkSpec({
      direction: dir,
      artistContext: {
        artistName: "ZIKO",
        genre: "Hip-Hop",
        thingsToAvoid: [],
      },
      brief: {
        projectTitle: "INKED STREETS",
        artistName: "ZIKO",
        genre: "Hip-Hop",
        mood: "Raw hand-drawn energy",
      },
    });
    assert.ok(
      spec.providerPrompt.includes("AUTHENTIC HAND-DRAWN INK CRAFT"),
      `${id} prompt compilation must enforce authentic hand-drawn ink craft`
    );
  }
});

