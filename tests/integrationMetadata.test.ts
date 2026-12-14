import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { INTEGRATION_PROVIDERS } from "../src/integrations/providerRegistry";

describe("metadata-only provider catalog", () => {
  it("does not advertise live connections, OAuth scopes, or automatic sync for any catalog entry", () => {
    assert.ok(INTEGRATION_PROVIDERS.length > 0);
    for (const provider of INTEGRATION_PROVIDERS) {
      assert.equal(provider.supportsAutoSync, false, `${provider.id} must not advertise live sync`);
      assert.deepEqual(provider.availableScopes, [], `${provider.id} must not request unsupported scopes`);
      assert.equal(provider.badge, "Metadata only");
      assert.match(provider.description, /does not authenticate/i);
    }
  });

  it("keeps public music references discoverable without implying private analytics access", () => {
    for (const providerId of ["spotify", "apple_music", "youtube", "youtube_music"] as const) {
      const provider = INTEGRATION_PROVIDERS.find((item) => item.id === providerId);
      assert.ok(provider, `${providerId} must remain discoverable as a metadata reference`);
      assert.equal(provider.supportsAutoSync, false);
      assert.deepEqual(provider.availableScopes, []);
      assert.equal(provider.badge, "Metadata only");
    }
  });
});
