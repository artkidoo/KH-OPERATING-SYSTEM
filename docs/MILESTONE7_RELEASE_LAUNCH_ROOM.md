# Milestone 7: Release Launch Room 2.0

> **Historical Milestone Snapshot:** Records deliverables shipped at Milestone 7. Subsequent waves/milestones (**ADR-021**) expanded this system with public fan capture & consent (`POST /api/public/artists/:slug/fans`), Release-to-Career-Goal attribution, and persisted Next Action lifecycle management (`docs/ARTIST_ONLY_RETIREMENT.md`, `docs/PHASE_STATUS.md`). Automated social publishing and external DSP OAuth sync remain unsupported.

## Implemented

- Added an internal Release Launch Room to the existing Release view.
- Reused the existing release record, release plan, growth plan, milestones, content items, assets, production jobs, smart links, and public release-page infrastructure.
- Added release-linked sections for Overview, Timeline, Creative, Content, Links, and Results.
- Added persisted release tasks using the existing milestone model.
- Added release-linked content planning using existing content items.
- Added an honest persisted preparation summary derived from release date, artwork, audio, public-page, and destination-link state.
- Added artist-entered result fields through the existing growth-plan endpoint.
- Added release ownership validation for milestone and growth-plan writes.

## Persistence

- Timeline tasks use `milestones.releaseId`.
- Content rollout items use `content_items.releaseId`.
- Growth-plan observations use `ReleaseRecord.growthPlan`.
- Smart links and public release pages continue to use existing release fields.
- No migration or schema-table change was required.

## Security

- Release milestones are workspace-scoped and an `releaseId` must refer to a release in the same workspace.
- Release growth-plan updates require Artist identity and workspace edit access.
- Content-item creation continues to validate release and asset references in the existing tenant-reference validator.
- Foreign workspace guesses remain blocked by workspace middleware and object validation.

## Integration truth

- Destination links are persisted references, not provider-authenticated catalog synchronization.
- Public release pages are implemented using existing release routing.
- No automatic social publishing is implemented.
- No fan capture or email campaign is implemented.
- No provider-verified performance metrics are invented.
