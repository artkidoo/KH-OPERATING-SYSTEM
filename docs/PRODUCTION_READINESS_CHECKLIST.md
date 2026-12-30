# Production Readiness and Restore Checklist

This checklist is for an authorized operator. It is not evidence that a production database, backup, or restore exists.

## Status legend

- **Prepared:** The procedure exists in this checklist.
- **Inventory performed:** A production database operator has supplied verified inventory evidence.
- **Backup verified:** A backup manifest and checksum have been reviewed successfully.
- **Restore tested:** A restore has been completed in an isolated environment and application health was verified.

All statuses begin as Prepared until evidence is supplied.

## Database inventory

- [ ] Record database engine, major/minion version, region, storage location, and replication topology.
- [ ] Record current migration version and applied migration timestamps.
- [ ] Inventory workspace identity counts without exposing personal data.
- [ ] Inventory retained Brand/Business workspaces and dependent rows.
- [ ] Inventory `brand_dna`, `brand_cores`, `business_documents`, campaigns, creative projects, assets, subscriptions, audit logs, and user references.
- [ ] Record owners/operators and data-retention approval.
- [ ] Attach an export checksum and export timestamp to the review record.

## Backup and restore

- [ ] Confirm backup owner, frequency, retention, encryption, and off-site isolation.
- [ ] Verify a recent backup manifest and checksum.
- [ ] Restore to an isolated database, not a shared or production database.
- [ ] Run migrations on the isolated restored instance.
- [ ] Verify representative Artist login, Artist workspace access, historical-record preservation, and document generation.
- [ ] Record restore duration, data-loss window, operator, and validation evidence.
- [ ] Do not mark restore tested until application-level and migration checks pass.

## Migration review

- [ ] Require a reviewed reversible migration plan.
- [ ] Confirm no migration deletes, converts, or backfills historical Brand data.
- [ ] Confirm migrations `v23`–`v39` (`server/db/migrations.ts`) remain idempotent and non-destructive, preserving the `v23` Brand OS retirement marker and `v39` Email Studio foundation.
- [ ] Stage destructive cleanup separately after retention approval.
- [ ] Document rollback, stop conditions, and audit export behavior.
- [ ] Never run production cleanup in this repository task.

## Authentication and access

- [ ] Configure `SESSION_SECRET` and audio signing secrets with approved entropy.
- [ ] Verify `ALLOW_DEMO_MODE=false` (or unset) and `ALLOW_DEV_LOGIN=false` outside development.
- [ ] Verify admin bootstrap credentials and rotate default credentials.
- [ ] Confirm support/admin roles cannot access retired customer workspaces or catalog mutation endpoints.
- [ ] Review tenant isolation around uploads, generated documents, releases, and direct object IDs.
- [ ] Confirm webhook and provider secrets are outside source control.

## Environment and providers

- [ ] Set `DATABASE_URL`, `APP_BASE_URL`, TLS settings, and production persistence requirements.
- [ ] Configure Paystack credentials (`PAYSTACK_SECRET_KEY`) only after authorized flow validation. (Flutterwave is retired; historical records are preserved read-only.)
- [ ] Configure Gemini credentials only if AI features are expected.
- [ ] Configure R2/S3 credentials, private buckets, lifecycle policies, and signed URLs if implemented.
- [ ] Configure Resend credentials (`RESEND_API_KEY`), verified `EMAIL_FROM` sender domain/DNS records (SPF/DKIM/DMARC), optional `EMAIL_TEST_RECIPIENT` (required for Email Studio test-send), and delivery alerts for `server/notifications/emailDeliveryService.ts` before enabling live email delivery. (SendGrid is not implemented.)
- [ ] Register OAuth callback URLs and scopes only for providers with real supported flows.
- [ ] Record provider credential owners and rotation procedures.

## Webhooks and incident recovery

- [ ] Verify payment and email webhook signatures.
- [ ] Confirm replay/idempotency behavior.
- [ ] Configure webhook retry and dead-letter alerting.
- [ ] Configure Sentry or an equivalent provider with PII scrubbing.
- [ ] Review rate limits and abuse monitoring.
- [ ] Define incident contacts, rollback owners, log retention, and recovery steps.

## Privacy and retention

- [ ] Document fan/artist consent and opt-out behavior.
- [ ] Define retention periods for sessions, uploads, documents, audit logs, and deleted accounts.
- [ ] Verify data export and deletion procedures.
- [ ] Confirm secrets and sensitive fan fields are excluded from analytics and logs.
