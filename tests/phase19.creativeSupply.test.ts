import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE19_COLLECTIONS, PHASE19_TEMPLATES } from '../server/domain/brandCreativeSupply';
import { getBrandCreativeCatalogMetadata, isCreativeCollectionAvailable, normalizeBrandCreativeCollectionInput } from '../server/domain/brandCreativeCatalog';

describe('Phase 19 creative supply', () => {
  it('provides unique, connected industry directions with valid formats and complementary packs', () => {
    const metadata = getBrandCreativeCatalogMetadata();
    const industries = new Set(metadata.industries.map((item) => item.id));
    const formats = new Set(metadata.formats.map((item) => item.id));
    const collections = new Map(PHASE19_COLLECTIONS.map((item) => [item.id, item]));
    assert.equal(collections.size, PHASE19_COLLECTIONS.length);
    assert.equal(new Set(PHASE19_TEMPLATES.map((item) => item.id)).size, PHASE19_TEMPLATES.length);
    assert.ok(PHASE19_COLLECTIONS.length >= 7);
    assert.ok(PHASE19_TEMPLATES.length >= 20);
    for (const template of PHASE19_TEMPLATES) {
      assert.ok(collections.has(template.collectionId));
      assert.ok(template.recommendedIndustries.length > 0);
      assert.ok(template.recommendedIndustries.every((industry) => industries.has(industry)));
      assert.ok(template.supportedFormats.includes(template.defaultFormatId));
      assert.ok(template.supportedFormats.every((format) => formats.has(format)));
      assert.ok(template.defaultCopy.headlineTemplate.trim());
      assert.ok(template.defaultIllustrationId);
    }
    const packs = PHASE19_COLLECTIONS.filter((collection) => collection.isPack);
    assert.ok(packs.length >= 3);
    for (const pack of packs) {
      const directions = PHASE19_TEMPLATES.filter((template) => template.collectionId === pack.id);
      assert.ok(directions.length >= 3);
      assert.ok(new Set(directions.map((template) => template.contentType)).size >= 2);
    }
    assert.ok(new Set(PHASE19_TEMPLATES.map((template) => template.layoutId)).size >= 5);
  });

  it('enforces publication windows and rejects invalid schedules', () => {
    const collection = normalizeBrandCreativeCollectionInput({ name: 'Scheduled pack', status: 'published', isPack: true, releaseAt: '2099-01-01T00:00:00Z', retireAt: '2100-01-01T00:00:00Z' }, 'admin@example.test');
    assert.equal(isCreativeCollectionAvailable(collection), false);
    assert.equal(isCreativeCollectionAvailable({ ...collection, releaseAt: '2000-01-01T00:00:00Z', retireAt: '2001-01-01T00:00:00Z' }), false);
    assert.equal(isCreativeCollectionAvailable({ ...collection, releaseAt: '2000-01-01T00:00:00Z', retireAt: '2100-01-01T00:00:00Z' }), true);
    assert.equal(isCreativeCollectionAvailable({ ...collection, status: 'draft', releaseAt: undefined }), false);
    assert.throws(() => normalizeBrandCreativeCollectionInput({ name: 'Bad schedule', releaseAt: 'invalid' }, 'admin@example.test'));
    assert.throws(() => normalizeBrandCreativeCollectionInput({ name: 'Bad schedule', releaseAt: '2100-01-01', retireAt: '2099-01-01' }, 'admin@example.test'));
  });
});
