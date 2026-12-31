# KeedoHub Automated Test Inventory

Authoritative inventory of all **110** automated test files in `tests/*.test.ts`.

Every test remains active inside `npm test` (`node --import tsx --test tests/*.test.ts`). Categorized `package.json` scripts allow targeted runs without excluding any suite.

> **Honest verification note:** Tests tagged with `ImageMagick` (`convert`), `ffmpeg`/`ffprobe`, `DATABASE_URL` (PostgreSQL), or headless browser tooling mock or gracefully skip external binaries/credentials when absent in offline sandboxes. Passing unit/mock tests are **not** evidence of live production verification.

## Category Summary

| Category | Script | Count | Notes |
|---|---|---:|---|
| 1. Current artist product | `npm run test:current` | 28 | Artist Home, DNA, Presence Studio, KH Marketing, Growth, Career Network, Releases, Entry & My Work |
| 2. Core regression & security | `npm run test:security` | 14 | Auth, RBAC, `support` isolation, tenant boundaries, cover protection, Admin HQ |
| 3. Billing & payment | `npm run test:billing` | 4 | Paystack-only checkout, membership billing, commercial readiness *(script also runs `unified_billing_and_email_studio.test.ts`)* |
| 4. Email & notification | `npm run test:email` | 4 | Resend email system, outbox worker, Email Studio templates/RBAC/preview/test-send |
| 5. Production & campaign lifecycle | `npm run test:lifecycle` | 33 | Cover-first gating, 30-day & 10-post suites, rendering, AI orchestration, docs, culture |
| 6. Integration contracts | `npm run test:integrations` | 3 | Spotify / Apple Music / YouTube Music contracts, registry metadata, R2 upload contract |
| 7. Infrastructure & persistence | `npm run test:infra` | 8 | Migrations, JsonStore/PostgresStore durability, timeouts, caching, production config |
| 8. Browser & staging acceptance | `npm run test:acceptance` | 9 | Staging readiness, launch gates, end-to-end acceptance (some mock browser/PG) |
| 9. Historical compatibility | `npm run test:legacy` | 7 | Retained Brand/Business `410` retirement boundaries & internal Brand Room CMS |
| **Total** | **`npm test`** | **110** | All files accounted for; zero tests excluded |

---

## 1. Current Artist Product (`test:current` — 28 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `admin_creative_production_and_dna.test.ts` | Admin creative production & simplified Artist DNA | PG mock / JsonStore |
| `artist_content_planner_phase2.test.ts` | Artist Content Studio 2.0 weekly planner | PG mock / JsonStore |
| `artist_content_studio_refactor.test.ts` | Artist Content Studio architectural refactor | PG mock / JsonStore |
| `artist_content_studio_v2_phase1.test.ts` | Artist Content Studio 2.0 Phase 1 foundation | PG mock / JsonStore |
| `artist_content_studio_v2_phase3.test.ts` | AI content producer & admin production queue | PG mock / JsonStore |
| `artist_content_studio_v2_phase4.test.ts` | My Content library & social publishing handoff | PG mock / JsonStore |
| `artist_dna_simplification.test.ts` | Single central Artist DNA profile & downstream reuse | PG mock / JsonStore |
| `artist_os_transformation.test.ts` | Release assets, Admin catalog sync & growth hub | PG mock / JsonStore |
| `artist_presence_studio.test.ts` | Artist Presence Studio workflows | PG mock / JsonStore |
| `entry_and_studio_brief_redesign.test.ts` | Entry (sign up / sign in) & studio brief redesign | PG mock / JsonStore |
| `kh_marketing_os_upgrade.test.ts` | KH Marketing OS 9-desk upgrade & rendering | Optional `ffmpeg` for MP4 check |
| `kh_marketing_phase1.test.ts` | KH Marketing Phase 1 acceptance | In-memory / JsonStore |
| `master_artist_restructure.test.ts` | Master Artist workspace restructure | PG mock / JsonStore |
| `milestone4_artistExperience.test.ts` | Career Journey & Personalized Feed | In-memory / JsonStore |
| `milestone7.releaseLaunchRoom.test.ts` | Release Launch Room workflows | PG mock / JsonStore |
| `milestone8_artistGrowthIntelligence.test.ts` | Artist Growth & Audience Intelligence | Optional ImageMagick `convert` |
| `milestone9_growthActionsAndAttribution.test.ts` | Growth actions & career goal attribution | PG mock / JsonStore |
| `my_work_redesign.test.ts` | My Work lifecycle helpers, navigation & isolation | PG mock / JsonStore |
| `open_release_navigation_recovery.test.ts` | Open Release navigation & campaign projection recovery | PG mock / JsonStore |
| `phase1_artist_home_workflow.test.ts` | Artist Home gating & next-action integrity | PG mock / JsonStore |
| `phase1_task2_unified_artist_identity.test.ts` | Unified Artist Profile & Creative Identity | In-memory / JsonStore |
| `phase26_1.artistOSReconstruction.test.ts` | Artist OS reconstruction suite | PG mock / JsonStore |
| `wave1_artistGrowthEngine.test.ts` | Artist Growth Engine & grounded intel | PG mock / JsonStore |
| `wave2_audienceDiscoveryNetwork.test.ts` | Audience Hub, Fan CRM & curator discovery | PG mock / JsonStore |
| `wave3_careerNetworkAndOps.test.ts` | Verified opportunities, UTM attribution & ops | PG mock / JsonStore |
| `workspace_cleanup_refinement.test.ts` | Artist OS workspace cleanup & refinement | PG mock / JsonStore |
| `workspace_simplification_distrokid.test.ts` | Workspace simplification & distributor partner notes | In-memory / JsonStore |
| `workspace_transformation_fix.test.ts` | Artist workspace transformation & product links | PG mock / JsonStore |

## 2. Core Regression & Security (`test:security` — 14 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `creative_identity_governance.test.ts` | Creative identity approval & governance guards | PG mock / JsonStore |
| `final_quality_gate.test.ts` | Final quality gate & regression verification | PG mock / JsonStore |
| `phase12.adminBrandRoomAuth.test.ts` | Admin HQ, internal Brand Room & auth isolation | PG mock / JsonStore |
| `phase13.redesignAuthBrandRoom.test.ts` | Admin HQ auth & dev demo sandbox boundaries | PG mock / JsonStore |
| `phase13_1.brandStudioNav.test.ts` | Brand Studio engine & RBAC navigation guards | PG mock / JsonStore |
| `phase13_2.acceptance.test.ts` | Owner acceptance, SVG safety, RBAC & security | PG mock / JsonStore |
| `phase3_admin_bootstrap_security.test.ts` | Secure admin bootstrap & acceptance | In-memory / JsonStore |
| `phase3_workspaceFinalization.test.ts` | Workspace finalization, docs, RBAC & culture sync | PG mock / JsonStore |
| `phase_admin_hq_transformation.test.ts` | Admin HQ transformation regression suite | PG mock / JsonStore |
| `private_release_cover_security.test.ts` | Private release cover & `/uploads/covers` guards | PG mock / browser fetch sim |
| `productionIntegrity.audit.test.ts` | Tenant isolation, `support` limits & security | PG mock / JsonStore |
| `publicNavigation.test.ts` | Public navigation & retired route guards | In-memory |
| `remediation_regressions.test.ts` | Entitlements & host validation regressions | PG mock / JsonStore |
| `security.phase1.test.ts` | Phase 1 security & production foundations | PG mock / JsonStore |

## 3. Billing & Payment (`test:billing` — 4 primary files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `paystack_test_mode_acceptance.test.ts` | Paystack test-mode checkout, verification & webhook security | Mocked Paystack HTTP; PG mock |
| `phase21.commercialReadiness.test.ts` | Commercial readiness & lifecycle integration | PG mock / JsonStore |
| `phase28.creativeSupplyMemberValue.test.ts` | Artist membership continuity & value rules | PG mock / JsonStore |
| `phase7.membershipBilling.test.ts` | Server-authoritative membership billing & quotas | PG mock / JsonStore |

*Note: `npm run test:billing` also executes `tests/unified_billing_and_email_studio.test.ts` for Paystack-only config and retired Flutterwave checks.*

## 4. Email & Notification (`test:email` — 4 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `notificationInvestigation.test.ts` | Notification fetching, caching & backlog integrity | PG mock / JsonStore |
| `phase8.notifications.test.ts` | Outbox delivery, preferences & admin health stats | PG mock / JsonStore |
| `resend_email_system.test.ts` | Resend sender parsing, URL resolution & config guards | Mocked Resend HTTP; PG mock |
| `unified_billing_and_email_studio.test.ts` | Email Studio catalog (6 categories), XSS/CRLF/token validation, RBAC, version rollback, locked test-send, `v39` migration, and Paystack-only billing config | Isolated temp JsonStore (no live email/charges) |

## 5. Production & Campaign Lifecycle (`test:lifecycle` — 33 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `campaign_template_suites.test.ts` | Editorial Launch + Streaming Velocity campaign suites | PG mock / JsonStore |
| `creative_brain_engine.test.ts` | Creative Brain template intelligence & AI studio | PG mock (deterministic fallback) |
| `creative_brain_phase2_template_system.test.ts` | Template-first design system | PG mock / JsonStore |
| `creative_rendering_and_sequential_unlocks.test.ts` | Serverless `sharp`/`resvg` rendering & sequential unlocks | Optional ImageMagick `convert` |
| `distributionReadinessInspector.test.ts` | Distribution readiness preflight inspector | PG mock / JsonStore |
| `motionAndStageDesign.test.ts` | Stage artboards, split-audio cuts & motion studio | Optional ImageMagick / `ffmpeg` |
| `phase15.documentGovernance.test.ts` | Document governance, art direction & approvals | PG mock / JsonStore |
| `phase2.consolidation.test.ts` | Domain & workflow consolidation | PG mock / JsonStore |
| `phase23.creativeProductionAndDocs.test.ts` | 6-state provenance & bespoke documents | PG mock / JsonStore |
| `phase24.cultureGrowthEngine.test.ts` | Culture, discovery & growth engine | Optional ImageMagick `convert` |
| `phase24_1.editorialPolish.test.ts` | KH Culture editorial experience & polish | PG mock / JsonStore |
| `phase25.lifecycleActivation.test.ts` | Member activation & lifecycle intelligence | PG mock / JsonStore |
| `phase28_2.artworkUnification.test.ts` | Admin-only Artwork Studio & canonical cover CTA | In-memory |
| `phase28_artworkEngine.test.ts` | Illustrated artwork engine & studio | Test 5 skipped when ImageMagick `convert` is absent |
| `phase2_artistOpsTransformation.test.ts` | Artist product & operations transformation | PG mock / JsonStore |
| `phase2_creativeDeptConsolidation.test.ts` | Creative Dept & canonical release consolidation | PG mock / JsonStore |
| `phase2_creative_production_intelligence.test.ts` | Creative production & template intelligence | In-memory |
| `phase2_culture_sessions.test.ts` | KH Culture & Artist Media (KH Sessions) | PG mock / JsonStore |
| `phase2_growth_workflow.test.ts` | Artist growth & workflow transformation | PG mock / JsonStore |
| `phase2_releaseOsSeoCulture.test.ts` | Expanded rollout packs, non-blocking unlock & SEO | PG mock / JsonStore |
| `phase3.artistReleaseOS.test.ts` | Cover-first gating & Artist Release OS | PG mock / JsonStore |
| `phase3_ai_intelligence_product_excellence.test.ts` | AI intelligence & product excellence | PG mock / JsonStore |
| `phase3_growth_career_ecosystem.test.ts` | Artist growth & career ecosystem | PG mock / JsonStore |
| `phase4_creative_intelligence.test.ts` | Creative intelligence & cover art brain | In-memory |
| `phase5.creativeIntelligence.test.ts` | Creative intelligence & art direction | PG mock / JsonStore |
| `phase6.studioProductionOps.test.ts` | Studio production operations lifecycle | PG mock / JsonStore |
| `phase_distribution_release_ops.test.ts` | Distribution & release operations acceptance | PG mock / JsonStore |
| `phase_narrative_comic_art.test.ts` | Narrative comic art direction integration | In-memory |
| `phase_production_intelligence_campaign.test.ts` | Production intelligence & 30-day campaign engine | Optional ImageMagick `convert` |
| `phase_promo_pack_upgrade.test.ts` | 10-post premium artist promo pack upgrade | `@resvg/resvg-js` + `sharp` (no ImageMagick required) |
| `phase_visual_identity_release_gate.test.ts` | Visual identity & mandatory release asset gate | PG mock / JsonStore |
| `release_cover_options.test.ts` | Request studio cover & dropped music cover art | PG mock / JsonStore |
| `strategic_and_character_intelligence.test.ts` | Product intelligence & character visual intel | PG mock / JsonStore |

## 6. Integration Contracts (`test:integrations` — 3 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `artist_direct_r2_upload_workflow.test.ts` | Direct-to-R2 release audio upload contract | Mocked S3/R2 signing |
| `connectedMusicEcosystem.test.ts` | Spotify, Apple Music & YouTube Music OAuth/MusicKit flows | Mocked provider responses; PG mock |
| `integrationMetadata.test.ts` | Connected Music provider registry metadata contract | In-memory |

## 7. Infrastructure & Persistence (`test:infra` — 8 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `clientApiCaching.test.ts` | Client API caching, 304 handling & coalescing | In-memory |
| `final_infra_remediation.test.ts` | Final infrastructure remediation regressions | PG mock / JsonStore |
| `phase10.launchReadiness.test.ts` | Production config & secret strength validation | PG mock / JsonStore |
| `phase7_5.foundation.test.ts` | Pre-Phase-8 persistence/refinement foundation | PG mock / JsonStore |
| `phase9.qualityScale.test.ts` | Persistence durability, migrations & session hygiene | PG mock / JsonStore |
| `postgres_init_timeout_remediation.test.ts` | PostgreSQL init & serverless timeout remediation | PG mock |
| `production_infra_vercel_neon_r2.test.ts` | Vercel, Neon PostgreSQL & Cloudflare R2 config | PG mock |
| `production_readiness_phase1_2.test.ts` | Production & infra readiness Phase 1 & 2 | PG mock / JsonStore |

## 8. Browser & Staging Acceptance (`test:acceptance` — 9 files)

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `final_staging_readiness.test.ts` | Final staging readiness acceptance suite | Optional `ffmpeg`; PG mock |
| `master_plan_completion.test.ts` | Historical master-plan completion assertions | In-memory |
| `phase11.stagingCutover.test.ts` | Staging cutover & infra contract verification | PG mock; browser check gated |
| `phase12_1.verification.test.ts` | Phase 12.1 verification suite | PG mock / JsonStore |
| `phase14.growthPortfolioSeo.test.ts` | Growth, SEO, portfolio CMS & Admin HQ inventory | PG mock / JsonStore |
| `phase14_1.remediation.test.ts` | Verified remediation & Phase 14.1 acceptance | PG mock / JsonStore |
| `phase3_launchReadiness.test.ts` | Experience, integration & launch readiness | PG mock / JsonStore |
| `phase3_production_readiness.test.ts` | Production readiness, security PoCs & E2E artist flow | PG mock / JsonStore |
| `phase_excellence_production_readiness.test.ts` | Production excellence & deployment readiness | Optional `ffmpeg`; PG mock |

## 9. Historical Compatibility (`test:legacy` — 7 files)

Retained strictly to verify **ADR-020** Artist-only retirement (`410`/`404`/`403`), non-destructive preservation of historical Brand/Business records, and internal platform-owned Brand Room/CMS surfaces. Not customer-facing Brand features.

| File | Purpose | External Prereqs / Mocks |
|---|---|---|
| `phase16.brandRoomStudio.test.ts` | Internal KeedoHub Brand Room Studio (platform-owned) | PG mock / JsonStore |
| `phase17.homepageSkeletons.test.ts` | Homepage Experience Manager & CMS preview variants | PG mock / JsonStore |
| `phase18.brandCreativeEcosystem.test.ts` | Retired Brand creative workspace boundary (`410`/`403`) | PG mock / JsonStore |
| `phase19.creativeSupply.test.ts` | Retired customer creative catalog boundary (`410`) | In-memory |
| `phase20.brandEcosystemFinalization.test.ts` | Artist catalog & retired customer product boundaries | PG mock / JsonStore |
| `phase27.brandOSReconstruction.test.ts` | Preserves historical Brand records without customer access | In-memory / JsonStore |
| `phase4.brandCreativeOS.test.ts` | Verifies retired Brand OS routes block workspace access | In-memory / JsonStore |
