import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE19_COLLECTIONS, PHASE19_TEMPLATES } from '../server/domain/brandCreativeSupply';
import { getBrandCreativeCatalogMetadata, isCreativeCollectionAvailable } from '../server/domain/brandCreativeCatalog';

describe('Retired customer creative catalog', () => {
  it('does not expose retired collections, templates, or provider metadata', () => {
    const metadata = getBrandCreativeCatalogMetadata();
    assert.equal(metadata.total, 0);
    assert.equal(PHASE19_COLLECTIONS.length, 0);
    assert.equal(PHASE19_TEMPLATES.length, 0);
  });

  it('keeps any remaining legacy collection unavailable', () => {
    assert.equal(isCreativeCollectionAvailable({ status: 'published' }), false);
  });
});
