import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { INTEGRATION_CATEGORIES, INTEGRATION_PROVIDERS } from "../src/integrations/providerRegistry";

describe("Connected Music provider registry", () => {
  it("contains strictly the 3 canonical music platforms (spotify, apple_music, youtube_music) with zero non-music clutter", () => {
    assert.equal(INTEGRATION_PROVIDERS.length, 3);
    assert.deepEqual(
      INTEGRATION_PROVIDERS.map((p) => p.id),
      ["spotify", "apple_music", "youtube_music"]
    );
    assert.equal(INTEGRATION_CATEGORIES.length, 1);
    assert.equal(INTEGRATION_CATEGORIES[0].id, "music_dsp");
  });

  it("exposes explicit OAuth/MusicKit scopes and honest platform limitations for every music platform", () => {
    for (const provider of INTEGRATION_PROVIDERS) {
      assert.equal(provider.category, "music_dsp");
      assert.ok(provider.availableScopes.length >= 2, `${provider.id} must declare explicit scopes`);
      assert.ok(provider.limitationsSummary && provider.limitationsSummary.length > 0, `${provider.id} must declare limitations`);
      assert.ok(provider.capabilitiesSummary && provider.capabilitiesSummary.length > 0, `${provider.id} must declare capabilities`);
    }

    const yt = INTEGRATION_PROVIDERS.find((p) => p.id === "youtube_music");
    assert.ok(yt?.limitationsSummary?.some((l) => /YouTube Data API v3/i.test(l)));

    const sp = INTEGRATION_PROVIDERS.find((p) => p.id === "spotify");
    assert.ok(sp?.limitationsSummary?.some((l) => /Spotify for Artists/i.test(l)));
  });
});
