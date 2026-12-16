# KeedoHub — KH Distribution Readiness & Partner Architecture

> **Status:** Technical & Commercial Assessment Only (Pre-Partner / No Live Distribution Active)  
> **Scope:** Evaluation of legitimate white-label/API distribution infrastructure and integration mapping into KeedoHub's existing `Release → Create → Promote → Discover → Grow` Artist OS.  
> **Boundary Statement:** KeedoHub does **not** currently distribute music to DSPs, administer publishing/neighbouring rights, operate YouTube Content ID CMS, or collect/pay streaming royalties. Zero partner contracts, fees, or live delivery pipelines are active.

---

## 1. Industry Standards & Partner Landscape Assessment

Any future **KH Distribution** capability must rely on an accredited B2B aggregator/white-label infrastructure partner compliant with **DDEX** standards rather than unverified scraping or consumer account hacks:

- **DDEX ERN (Electronic Release Notification, ERN 3.8 / 4.x):** Canonical XML schema + SFTP/REST asset ingestion used to deliver audio, 3000x3000 artwork, contributor credits, ISRC/UPC identifiers, territory rights, pricing tiers, and takedown (`PurgeRelease` / end-date) notices to DSPs (Spotify, Apple Music, YouTube Music, Boomplay, Audiomack, Deezer, Tidal).
- **DDEX DSR / Flat-File Sales Reporting:** Monthly/quarterly DSP usage and revenue statements mapped back to ISRC, UPC, territory, and service tier for transparent royalty accounting.

### Evaluated White-Label / B2B Distribution Partners

| Partner | Access & Integration Model | Commercial Eligibility & Positioning | DSP & Territory Coverage | Delivery, Assets & Codes | Updates, Takedowns & Royalties | Pricing / Model Disclosure |
|---|---|---|---|---|---|---|
| **Revelator** | REST API + SDKs + white-label SaaS (`Revelator Pro` / Webhooks) | B2B labels, distributors & music platforms; KYB + strict anti-fraud / artificial-streaming screening required. Note: WMG-backed ownership should be weighed against platform independence goals. | 200+ DSPs & UGC platforms (Spotify, Apple Music, YouTube, TikTok, Meta, Boomplay/Africa partners) | DDEX ERN pipeline, WAV/FLAC + 3000x3000px sRGB JPG/PNG, ISRC/UPC generation or reuse, webhook delivery states | Metadata updates & takedown APIs; multi-currency DSR royalty engine, automated payee splits & payout workflows | Custom B2B SaaS + per-release/rev-share enterprise quotes |
| **SonoSuite** | Turnkey White-Label SaaS + REST API & DSP integration connectors | Designed specifically for independent distributors, labels & creator platforms launching an own-brand portal; KYB + catalog QC compliance | Global DSP network + direct/aggregator deals | Automated metadata/audio/cover QC, ISRC/UPC allocation, scheduled release & pre-order dates | Catalog update/takedown workflows, configurable DSP royalty accounting & end-user statement exports | Custom SaaS licensing + per-catalog/DSP fee structure |
| **LabelGrid** | Published REST API (*Engine*) + White-Label Portal (*Imprint*) | Transparent entry path for boutique labels & platforms scaling into API delivery; standard KYC/KYB verification | Major global DSPs & social monetization channels | DDEX ERN delivery, WAV/FLAC + 3000x3000 artwork validation, ISRC/UPC issuance, automated split sheets | API-driven takedowns/updates & royalty statement ingestion | Published tiers: Label SaaS ~$99–$499/yr; *Engine* API ~$1,668–$10,500+/yr; custom *Imprint* quotes |
| **FUGA** | Enterprise B2B API + DDEX Workbench (Downtown / UMG context) | High-volume distributors & major indie catalog operators; strict minimum catalog/revenue volume thresholds & enterprise KYB | Full global DSP + direct territorial deals | Full DDEX ERN/DSR pipeline, asset QC, multi-label hierarchy, custom delivery windows | Granular territory rights, conflict resolution, analytics & complex accounting | Enterprise contract & minimum annual commitment (non-self-serve) |
| **Vydia** | Audio/Video supply chain SaaS + Enterprise API (gamma.-owned) | Enterprise rights/video/audio distributors; selective B2B onboarding | Global DSPs + deep YouTube MCN/CMS & video channels | Audio, music video, artwork, ISRC/UPC & Content ID asset packaging (where authorized) | Integrated rights claims, video/audio takedowns & royalty ledgers | Custom enterprise rev-share / SaaS |
| **AudioSalad** | Catalog Management & DDEX Distribution Workbench + API | Labels & distributors wanting clean catalog warehouse separated from direct DSP agreements | Connects via client's own or partner DSP deals | Strong DDEX ERN catalog mastering, batch metadata editing, ISRC/UPC tracking | Clean catalog migration/portability & delivery logs | SaaS licensing based on catalog/delivery volume |

### Core Technical Requirements Common Across Accredited Partners
1. **Master Audio Spec:** Stereo **16-bit or 24-bit PCM `.wav` or `.flac`**, minimum **44.1 kHz** (48/96 kHz accepted), matching track ordering, exact fade-in/out timing, zero clipping/corruption.
2. **Cover Artwork Spec:** **Square 3000 × 3000 px** (minimum 1400–3000 px per DSP), **RGB/sRGB** JPG or PNG, crisp non-upscaled artwork, zero website URLs, pricing tags, "out now" badges, or misleading DSP logos.
3. **Identifiers:** **UPC/EAN** per release container + **ISRC** per track (partner-assigned or artist-supplied GS1/accredited registrant code), preserving existing ISRC/UPC during catalog migrations.
4. **KYB, Anti-Fraud & Artist Ownership:** Strict KYB on KeedoHub as platform operator, automated audio fingerprinting/DMCA screening prior to delivery, and contractual guarantee that **100% master ownership stays with the artist** with zero lock-in (artists keep ISRC/UPC codes and can port/takedown at any time).

---

## 2. KeedoHub Unified Integration Blueprint (Zero Duplicate Systems)

KH Distribution will attach directly onto existing KeedoHub Artist OS entities instead of creating a separate distribution app or duplicating `Release` records:

```
Existing KeedoHub Release (Single Source of Truth)
  │
  ├── Preflight Validation (Reuses existing fields in src/types.ts → Release)
  │     ├── Cover Art Gate: coverAssetId + coverMetadata (3000×3000 sRGB check)
  │     ├── Private Master Vault: masterAudioAssetId + tracks[] + masterAudioDetails (WAV/FLAC/Hz/Bit)
  │     ├── Identifiers & Credits: isrc, upc, artistName, featuredArtists, producer, songwriter, lyrics
  │     └── Collaborator Splits: splits.splitsList (100% masterPercentage & 100% publishingPercentage check)
  │
  ├── Future Partner Adapter Layer (server/distribution/ → B2B Aggregator Adapter)
  │     ├── Idempotent submission keyed by Release.id + Workspace.id
  │     ├── Signed asset handoff from KEEDOHUB_PRIVATE_AUDIO_DIR (never public URLs)
  │     ├── Verified Webhooks → update Delivery Status + populate Release.smartLinks & destinationMetadata
  │     └── RBAC Guard: requireWorkspaceAccess + requireWorkspaceIdentity("artist") + owner/admin role only
  │
  └── Connected Ecosystem Downstream Sync
        ├── ReleaseLaunchRoom.tsx → Preflight / Delivery Status / Live Store Links (Links tab)
        ├── Public Release Hub (/r/:slug) → Auto-receives verified Spotify, Apple Music, YouTube Music links
        ├── Content Engine (ContentItem) → Unlocks release-day/post-release campaign draft packs
        ├── Artist Growth Hub → Ties release milestones & fan conversion to rollout stage
        └── Notifications (db.emitOperationalNotification) → Alerts owner/team on QC hold, live DSP delivery, or takedown
```

### Non-Negotiable Architecture Rules
- **Single `Release` Record:** Extend `Release` with an optional nested `distribution` state block (status, partner ref, QC warnings, target territories, delivery timeline) rather than creating a second `distributed_releases` database or separate catalog.
- **No Fake Progress States:** Never auto-mark a release as `"Live"` without signed partner webhook confirmation; manual store-link entry remains 100% functional via `ReleaseDestinationsPanel`.
- **RBAC Isolation:** `viewer` / `collaborator` roles cannot submit releases for commercial distribution, edit payout splits, or trigger takedowns.

---

## 3. Rights, Splits & Earnings Boundary Matrix

KeedoHub strictly separates **creative metadata preparation** from **regulated legal & financial rights administration**:

| Domain | A. Natively Managed in KeedoHub Today | B. Future Partner / Aggregator API Scope | C. Requires External Legal / Financial Licensing |
|---|---|---|---|
| **Master Recording Ownership** | Stores `artistName`, `featuredArtists`, `CollaboratorSplit.masterPercentage` (100% sum UI/validation) & immutable upload `sha256` hashes | Records master rights-holder attribution inside DDEX ERN XML delivery metadata | Legal copyright registration, recording contracts, copyright dispute adjudication & court-enforceable chain-of-title |
| **Composition & Songwriting Credits** | Stores `songwriter`, `producer`, `lyrics.writers`, `CollaboratorSplit.publishingPercentage`, `ipiNumber` & `proAffiliation` (`BMI`, `ASCAP`, `PRS`, `SAMRO`, `MCSN`, `SOCAN`) | Passes contributor/writer metadata fields supported by DSP credit schemas | PRO/CMO work registration, mechanical licensing (The MLC / local societies) & publisher administration agreements |
| **Collaborator Split Sheets** | Interactive calculation, 100% validation & PDF/document generation via `DocumentsHub` (`CollaboratorSplit`) | Automated revenue split-pay routing where supported by chosen B2B distribution partner | Binding legal countersignature enforceability, KYC/AML identity verification & tax forms (W-8BEN / W-9 / TIN) |
| **Royalty Statements & Payouts** | Artist-entered budget & promo outcome notes only; **zero claims of royalty balances** | Monthly DSR ingestion & per-release/ISRC statement display sourced from licensed partner API | Regulated money-transmitter / escrow settlement, multi-currency FX payouts, withholding tax & fraud holdbacks |
| **Publishing & Neighbouring Rights** | Stores contributor `ipiNumber` and `proAffiliation` reference fields in `Release.splits` | Optional forwarding of ISRC/work metadata to affiliated publishing/neighbouring admins if contracted | Requires direct PRO membership, SoundExchange/PPL registration, or licensed publishing administrator contract |
| **YouTube Monetization & Content ID** | Official Google OAuth + **YouTube Data API v3** (`search`, channel verification, user playlists, paired `music.youtube.com` URLs) | Partner-managed YouTube Art Tracks & (when eligible) Partner Content ID audio fingerprinting delivery | Separate **YouTube Partner Program (YPP) / CMS** rights-holder contract; **YouTube Data API v3 has zero Content ID API** |
| **Sync Licensing** | Organizes Clean/Instrumental/TV-track versions in Private Vault + EPK press kits | Not covered by standard DSP distribution alone | Direct sync representation / licensing agreements (Master Use + Sync licenses) with music supervisors |

---

## 4. Recommended Pre-Build Sequencing (Before Writing Any Distribution Code)

1. **Legal & KYB Readiness:** Finalize KeedoHub distribution terms, artist-retains-100%-master addendum, DMCA/anti-fraud policy, and payout tax/KYC requirements (e.g., Stripe Connect / Paystack / partner payout rail compliance).
2. **Partner Sandbox Contracting:** Execute an evaluation sandbox with one primary white-label API partner (e.g., **LabelGrid Engine** for fast REST onboarding or **Revelator/SonoSuite** for enterprise white-label scale) and confirm Boomplay/Audiomack regional coverage.
3. **Preflight Validator Implementation (Safe First Code Step):** Build a pure non-transmitting **Distribution Readiness Preflight Check** on `ReleaseLaunchRoom` that validates cover dimensions (`3000×3000`), audio lossless format (`WAV`/`FLAC`), ISRC/UPC formatting, track metadata, and balanced 100% `splits` before any API submission exists.
