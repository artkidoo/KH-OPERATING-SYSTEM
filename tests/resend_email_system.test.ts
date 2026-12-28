import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "keedohub-resend-test-"));
const tempDbPath = path.join(tempDir, "test_resend_db.json");
const tempAudioDir = path.join(tempDir, "private_audio");
fs.mkdirSync(tempAudioDir, { recursive: true });

process.env.NODE_ENV = "test";
process.env.DB_ENGINE = "json";
delete process.env.DATABASE_URL;
process.env.KEEDOHUB_JSON_DB_PATH = tempDbPath;
process.env.KEEDOHUB_PRIVATE_AUDIO_DIR = tempAudioDir;

const { JsonStore, setActiveStore, resetActiveStore } = await import("../server/db/persistence");
const { db } = await import("../server/db");
const {
  emailDeliveryService,
  isValidEmailAddress,
  parseSenderAddress,
  resolveCanonicalAppBaseUrl,
  buildAppEmailUrl,
} = await import("../server/notifications/emailDeliveryService");
const {
  escapeHtml,
  sanitizeSubjectLine,
  sanitizeEmailUrl,
  buildVerificationEmail,
  buildPasswordResetEmail,
  buildInvitationEmail,
  buildBillingEmail,
  buildTransactionalEmail,
} = await import("../server/notifications/emailTemplates");
const { notificationService } = await import("../server/notifications/notificationService");
const { createApiApp } = await import("../server/app");

const TRACKED_ENV_KEYS = [
  "NODE_ENV",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "EMAIL_DELIVERY_MODE",
  "EMAIL_TEST_MODE",
  "EMAIL_TEST_RECIPIENT",
  "APP_BASE_URL",
  "APP_URL",
  "EMAIL_FETCH_TIMEOUT_MS",
] as const;

function snapshotEnv() {
  const snap: Record<string, string | undefined> = {};
  for (const k of TRACKED_ENV_KEYS) snap[k] = process.env[k];
  return snap;
}

function restoreEnv(snap: Record<string, string | undefined>) {
  for (const k of TRACKED_ENV_KEYS) {
    if (snap[k] === undefined) delete process.env[k];
    else process.env[k] = snap[k];
  }
}

function withEnv(overrides: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const snap = snapshotEnv();
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const maybePromise = fn();
  if (maybePromise && typeof (maybePromise as Promise<void>).then === "function") {
    return (maybePromise as Promise<void>).finally(() => restoreEnv(snap));
  }
  restoreEnv(snap);
  return undefined;
}

test.before(() => {
  setActiveStore(new JsonStore(tempDbPath));
  db.reloadFromActiveStore();
});

test.after(async () => {
  await notificationService.stopOutboxWorker();
  emailDeliveryService.setTestMock(null);
  await db.shutdown().catch(() => undefined);
  resetActiveStore();
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    /* ignore cleanup failure */
  }
});

test("Resend Email System — Sender parsing, URL resolution & config guards", async (t) => {
  await t.test("validates email addresses and sender formats strictly", () => {
    assert.equal(isValidEmailAddress("artist@keedohub.com.ng"), true);
    assert.equal(isValidEmailAddress("bad-email"), false);
    assert.equal(isValidEmailAddress("a@b.c\r\nBcc:evil@x.com"), false);

    const bare = parseSenderAddress("onboarding@resend.dev");
    assert.equal(bare.valid, true);
    assert.equal(bare.isOnboardingResend, true);
    assert.equal(bare.email, "onboarding@resend.dev");

    const display = parseSenderAddress("KeedoHub <onboarding@resend.dev>");
    assert.equal(display.valid, true);
    assert.equal(display.isOnboardingResend, true);
    assert.equal(display.formatted, "KeedoHub <onboarding@resend.dev>");

    const custom = parseSenderAddress("KeedoHub <no-reply@keedohub.com.ng>");
    assert.equal(custom.valid, true);
    assert.equal(custom.isOnboardingResend, false);

    const injected = parseSenderAddress("KeedoHub <a@b.com>\r\nX-Inject: yes");
    assert.equal(injected.valid, false);

    const malformed = parseSenderAddress("not-an-email");
    assert.equal(malformed.valid, false);
  });

  await t.test("resolves canonical APP_BASE_URL and enforces HTTPS in production", () => {
    const prodOk = resolveCanonicalAppBaseUrl({
      NODE_ENV: "production",
      APP_BASE_URL: "https://kh-operating-system.vercel.app/",
      APP_URL: "https://other-preview.vercel.app",
    });
    assert.equal(prodOk.valid, true);
    assert.equal(prodOk.url, "https://kh-operating-system.vercel.app");
    assert.equal(prodOk.source, "APP_BASE_URL");

    const prodHttp = resolveCanonicalAppBaseUrl({
      NODE_ENV: "production",
      APP_BASE_URL: "http://kh-operating-system.vercel.app",
    });
    assert.equal(prodHttp.valid, false);

    const prodUnset = resolveCanonicalAppBaseUrl({ NODE_ENV: "production" });
    assert.equal(prodUnset.valid, false);
    assert.equal(prodUnset.url, "");

    const link = buildAppEmailUrl("/?verifyEmail=tok_abc", {
      NODE_ENV: "production",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    });
    assert.equal(link, "https://kh-operating-system.vercel.app/?verifyEmail=tok_abc");

    const blockedLink = buildAppEmailUrl("/?verifyEmail=tok_abc", { NODE_ENV: "production" });
    assert.equal(blockedLink, null);
  });

  await t.test("blocks missing RESEND_API_KEY, invalid EMAIL_FROM, and unsafe onboarding@resend.dev", () => {
    const noKey = emailDeliveryService.getConfig({
      NODE_ENV: "production",
      EMAIL_FROM: "KeedoHub <no-reply@keedohub.com.ng>",
    });
    assert.equal(noKey.mode, "disabled");
    assert.equal(noKey.activeProvider, "none");

    const badFrom = emailDeliveryService.getConfig({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test_123",
      EMAIL_FROM: "bad-sender",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    });
    assert.equal(badFrom.mode, "misconfigured");
    assert.ok(badFrom.issues.some((i) => i.includes("EMAIL_FROM is invalid")));

    const onboardingUnsafe = emailDeliveryService.getConfig({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test_123",
      EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    });
    assert.equal(onboardingUnsafe.mode, "misconfigured");
    assert.equal(onboardingUnsafe.isOnboardingSender, true);
    assert.ok(onboardingUnsafe.issues.some((i) => i.includes("EMAIL_TEST_MODE=true")));
    assert.ok(onboardingUnsafe.issues.some((i) => i.includes("EMAIL_TEST_RECIPIENT")));

    const onboardingNoRecipient = emailDeliveryService.getConfig({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test_123",
      EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
      EMAIL_TEST_MODE: "true",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    });
    assert.equal(onboardingNoRecipient.mode, "misconfigured");

    const onboardingSafe = emailDeliveryService.getConfig({
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test_123",
      EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
      EMAIL_TEST_MODE: "true",
      EMAIL_TEST_RECIPIENT: "owner@resend-account.test",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    });
    assert.equal(onboardingSafe.mode, "test_mode");
    assert.equal(onboardingSafe.isTestMode, true);
    assert.equal(onboardingSafe.issues.length, 0);
    assert.ok(onboardingSafe.warnings.length >= 1);

    const liveEnv = {
      NODE_ENV: "production",
      RESEND_API_KEY: "re_live_123",
      EMAIL_FROM: "KeedoHub <no-reply@keedohub.com.ng>",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    };
    const liveCustom = emailDeliveryService.getConfig(liveEnv);
    assert.equal(liveCustom.mode, "live");
    assert.equal(liveCustom.isTestMode, false);
    assert.equal(liveCustom.issues.length, 0);
    assert.equal(emailDeliveryService.getReadiness(liveEnv).productionUnrestricted, true);
  });
});

test("Resend Email System — Official SDK dispatch via mocked fetch", async (t) => {
  const originalFetch = globalThis.fetch;

  t.afterEach(() => {
    globalThis.fetch = originalFetch;
    emailDeliveryService.setTestMock(null);
  });

  await t.test("redirects onboarding@resend.dev to EMAIL_TEST_RECIPIENT with banner and returns test_sent", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const h = new Headers(init?.headers);
      h.forEach((v, k) => {
        capturedHeaders[k.toLowerCase()] = v;
      });
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ id: "re_msg_test_mode_001" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    await withEnv(
      {
        NODE_ENV: "production",
        EMAIL_DELIVERY_MODE: "live",
        RESEND_API_KEY: "re_mock_secret_key",
        EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
        EMAIL_TEST_MODE: "true",
        EMAIL_TEST_RECIPIENT: "qa-inbox@example.com",
        APP_BASE_URL: "https://kh-operating-system.vercel.app",
      },
      async () => {
        const res = await emailDeliveryService.sendEmail({
          to: "artist.recipient@example.com",
          subject: "Verify your KeedoHub email address",
          text: "Please verify your account.",
          idempotencyKey: "idem_test_mode_001",
        });

        assert.equal(res.success, true);
        assert.equal(res.provider, "resend");
        assert.equal(res.status, "test_sent");
        assert.equal(res.isTestMode, true);
        assert.equal(res.messageId, "re_msg_test_mode_001");
        assert.equal(res.originalRecipient, "artist.recipient@example.com");
        assert.equal(res.deliveredTo, "qa-inbox@example.com");

        assert.ok(capturedUrl.includes("api.resend.com/emails"));
        assert.equal(capturedHeaders["authorization"], "Bearer re_mock_secret_key");
        assert.equal(capturedHeaders["idempotency-key"], "idem_test_mode_001");
        assert.deepEqual(capturedBody.to, ["qa-inbox@example.com"]);
        assert.equal(capturedBody.from, "KeedoHub <onboarding@resend.dev>");
        assert.ok(capturedBody.subject.startsWith("[TEST MODE → ar***@example.com]"));
        assert.ok(capturedBody.html.includes("Test Mode Redirect"));
        assert.ok(capturedBody.html.includes("artist.recipient@example.com"));
        assert.ok(capturedBody.text.includes("Intended recipient: artist.recipient@example.com"));
      }
    );
  });

  await t.test("refuses dispatch when onboarding@resend.dev lacks EMAIL_TEST_MODE", async () => {
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response(JSON.stringify({ id: "should_not_send" }), { status: 200 });
    }) as typeof fetch;

    await withEnv(
      {
        NODE_ENV: "production",
        EMAIL_DELIVERY_MODE: "live",
        RESEND_API_KEY: "re_mock_secret_key",
        EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
        EMAIL_TEST_MODE: undefined,
        EMAIL_TEST_RECIPIENT: undefined,
        APP_BASE_URL: "https://kh-operating-system.vercel.app",
      },
      async () => {
        const res = await emailDeliveryService.sendEmail({
          to: "artist@example.com",
          subject: "Hello",
          text: "World",
        });
        assert.equal(res.success, false);
        assert.equal(res.status, "failed");
        assert.equal(res.isRetryable, false);
        assert.equal(fetchCalled, false);
      }
    );
  });

  await t.test("classifies Resend 429 as retryable and 403/422 as non-retryable, and rejects missing message ID", async () => {
    await withEnv(
      {
        NODE_ENV: "production",
        EMAIL_DELIVERY_MODE: "live",
        RESEND_API_KEY: "re_mock_live_key",
        EMAIL_FROM: "KeedoHub <no-reply@keedohub.com.ng>",
        EMAIL_TEST_MODE: "false",
        APP_BASE_URL: "https://kh-operating-system.vercel.app",
      },
      async () => {
        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ name: "rate_limit_exceeded", message: "Too many requests", statusCode: 429 }), {
            status: 429,
            headers: { "content-type": "application/json" },
          })) as typeof fetch;
        const r429 = await emailDeliveryService.sendEmail({
          to: "artist@example.com",
          subject: "Rate limit test",
          text: "Body",
        });
        assert.equal(r429.success, false);
        assert.equal(r429.isRetryable, true);
        assert.equal(r429.statusCode, 429);

        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ name: "validation_error", message: "Domain not verified", statusCode: 403 }), {
            status: 403,
            headers: { "content-type": "application/json" },
          })) as typeof fetch;
        const r403 = await emailDeliveryService.sendEmail({
          to: "artist@example.com",
          subject: "Domain test",
          text: "Body",
        });
        assert.equal(r403.success, false);
        assert.equal(r403.isRetryable, false);
        assert.equal(r403.statusCode, 403);

        globalThis.fetch = (async () =>
          new Response(JSON.stringify({}), {
            status: 200,
            headers: { "content-type": "application/json" },
          })) as typeof fetch;
        const rMissingId = await emailDeliveryService.sendEmail({
          to: "artist@example.com",
          subject: "Missing ID",
          text: "Body",
        });
        assert.equal(rMissingId.success, false);
        assert.equal(rMissingId.isRetryable, false);
      }
    );
  });
});

test("Resend Email System — Templates & Security sanitization", () => {
  assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(sanitizeSubjectLine("Hello\r\nBcc: evil@attacker.com"), "Hello Bcc: evil@attacker.com");
  assert.equal(sanitizeEmailUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeEmailUrl("data:text/html,<script>1</script>"), null);
  assert.equal(
    sanitizeEmailUrl("https://kh-operating-system.vercel.app/workspace"),
    "https://kh-operating-system.vercel.app/workspace"
  );

  const verif = buildVerificationEmail({
    recipientName: `<img src=x onerror=alert(1)>`,
    verifyUrl: "https://kh-operating-system.vercel.app/?verifyEmail=tok_123",
  });
  assert.ok(!verif.html.includes("<img src=x"));
  assert.ok(verif.html.includes("&lt;img src=x"));
  assert.ok(verif.html.includes("https://kh-operating-system.vercel.app/?verifyEmail=tok_123"));
  assert.ok(verif.text.includes("https://kh-operating-system.vercel.app/?verifyEmail=tok_123"));

  const reset = buildPasswordResetEmail({
    recipientName: "Alex",
    resetUrl: "https://kh-operating-system.vercel.app/?resetPassword=rst_456",
  });
  assert.ok(reset.html.includes("Reset Password"));
  assert.ok(reset.text.includes("rst_456"));

  const invite = buildInvitationEmail({
    recipientName: "Sam",
    inviterName: "Ada",
    workspaceName: `Ada's <b>Studio</b>`,
    role: "editor",
    actionUrl: "https://kh-operating-system.vercel.app/login",
  });
  assert.ok(!invite.html.includes("<b>Studio</b>"));
  assert.ok(invite.html.includes("&lt;b&gt;Studio&lt;/b&gt;"));

  const billing = buildBillingEmail({
    title: "Release Campaign Activated",
    message: "Your EP release campaign is now unlocked.",
    planLabel: "EP Release Activation",
    amountLabel: "NGN 150,000",
    reference: "kh_rel_ref_001",
    isTestTransaction: true,
    actionUrl: "https://kh-operating-system.vercel.app/creative-department",
  });
  assert.ok(billing.subject.startsWith("[Test Payment]"));
  assert.ok(billing.html.includes("Paystack Test Mode"));
  assert.ok(billing.html.includes("kh_rel_ref_001"));

  const unsafeCta = buildTransactionalEmail({
    title: "Safe CTA",
    message: "Body",
    actionUrl: "javascript:alert(1)",
  });
  assert.ok(!unsafeCta.html.includes("javascript:"));
});

test("Resend Email System — Workflows, token redaction, idempotency & health", async () => {
  const sentPayloads: any[] = [];
  emailDeliveryService.setTestMock(async (payload) => {
    sentPayloads.push(payload);
    return {
      success: true,
      provider: "resend",
      status: "test_sent",
      isTestMode: true,
      originalRecipient: payload.to,
      deliveredTo: "qa@example.com",
      messageId: `re_mock_${sentPayloads.length}`,
    };
  });

  await withEnv(
    {
      NODE_ENV: "production",
      EMAIL_DELIVERY_MODE: "live",
      RESEND_API_KEY: "re_mock_key",
      EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
      EMAIL_TEST_MODE: "true",
      EMAIL_TEST_RECIPIENT: "qa@example.com",
      APP_BASE_URL: "https://kh-operating-system.vercel.app",
    },
    async () => {
      const artist = db.createUser("verify_flow@example.com", "Password123!", "Verify Artist");
      const ws = db.createWorkspace(artist.id, "Verify Artist WS", "artist");
      const rawVerifToken = "verif_secret_raw_token_999";
      const rawResetToken = "reset_secret_raw_token_888";

      const vRes = await notificationService.sendVerificationEmail({
        userId: artist.id,
        workspaceId: ws.id,
        recipientEmail: artist.email,
        recipientName: artist.fullName,
        rawToken: rawVerifToken,
        tokenRecordId: "tokrec_1",
      });
      assert.equal(vRes.status, "test_sent");
      assert.ok(sentPayloads.at(-1).html.includes(`verifyEmail=${rawVerifToken}`));

      const adminNoWs = db.createUser("staff_nows@example.com", "StaffPassword1234!", "Staff NoWS");
      const rRes = await notificationService.sendPasswordResetEmail({
        userId: adminNoWs.id,
        recipientEmail: adminNoWs.email,
        recipientName: adminNoWs.fullName,
        rawToken: rawResetToken,
        tokenRecordId: "rstrec_1",
      });
      assert.equal(rRes.status, "test_sent");
      assert.ok(sentPayloads.at(-1).html.includes(`resetPassword=${rawResetToken}`));

      const allOutbox = db.getAllNotificationOutboxRecords();
      const serializedOutbox = JSON.stringify(allOutbox);
      assert.equal(serializedOutbox.includes(rawVerifToken), false);
      assert.equal(serializedOutbox.includes(rawResetToken), false);

      const secRecord = allOutbox.find((o) => o.eventType === "security.password_reset");
      assert.ok(secRecord);
      assert.equal(secRecord.maxAttempts, 1);
      assert.equal(secRecord.status, "test_sent");
      assert.equal(secRecord.deliveredTo, "qa@example.com");

      const inv1 = await notificationService.sendWorkspaceInvitationEmail({
        workspaceId: ws.id,
        workspaceName: ws.name,
        recipientEmail: "collab@example.com",
        recipientName: "Collab",
        inviterName: artist.fullName,
        role: "editor",
        memberId: "mem_idem_001",
      });
      const countBeforeDup = sentPayloads.length;
      const inv2 = await notificationService.sendWorkspaceInvitationEmail({
        workspaceId: ws.id,
        workspaceName: ws.name,
        recipientEmail: "collab@example.com",
        recipientName: "Collab",
        inviterName: artist.fullName,
        role: "editor",
        memberId: "mem_idem_001",
      });
      assert.equal(inv1.id, inv2.id);
      assert.equal(sentPayloads.length, countBeforeDup, "Duplicate idempotencyKey must not re-send");

      const billingEmit = await notificationService.emit({
        workspaceId: ws.id,
        eventType: "billing.release_activation_confirmed",
        title: "Release Campaign Activated",
        message: "Single release campaign activated via Paystack.",
        category: "billing",
        userId: artist.id,
        idempotencyKey: "billing:rel_act_test_1",
        channels: ["in_app", "email"],
        metadata: {
          planLabel: "Single Release Activation",
          amountLabel: "NGN 50,000",
          reference: "kh_rel_test_01",
          isTestTransaction: true,
        },
      });
      assert.equal(billingEmit.emitted, true);
      assert.equal(billingEmit.outboxRecords?.[0]?.status, "test_sent");
      assert.ok(sentPayloads.at(-1).html.includes("kh_rel_test_01"));

      const fanOutbox = await notificationService.queueAndDispatchEmail({
        workspaceId: ws.id,
        recipientEmail: "fan@example.com",
        eventType: "FAN_RELEASE_ALERT",
        title: "New Single Out Now",
        message: "Listen now!\n\nUnsubscribe token: unsub_tok_777",
        idempotencyKey: "fan_alert_unsub_test_1",
        metadata: {
          unsubscribeToken: "unsub_tok_777",
          releaseUrl: "https://kh-operating-system.vercel.app/release/test-single",
        },
      });
      assert.equal(fanOutbox.status, "test_sent");
      assert.ok(sentPayloads.at(-1).html.includes("/api/public/fans/unsubscribe/unsub_tok_777"));

      const health = notificationService.getAdminHealth();
      assert.equal(health.activeProvider, "resend");
      assert.equal(health.mode, "test_mode");
      assert.equal(health.isTestMode, true);
      assert.ok(health.stats.testSent >= 5);
    }
  );
  emailDeliveryService.setTestMock(null);
});

test("Resend Email System — HTTP Auth & Admin diagnostic routes", async () => {
  const sent: any[] = [];
  emailDeliveryService.setTestMock(async (payload) => {
    sent.push(payload);
    return {
      success: true,
      provider: "resend",
      status: "test_sent",
      isTestMode: true,
      originalRecipient: payload.to,
      deliveredTo: "qa@example.com",
      messageId: `http_msg_${sent.length}`,
    };
  });

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await withEnv(
      {
        NODE_ENV: "test",
        EMAIL_DELIVERY_MODE: "live",
        RESEND_API_KEY: "re_mock_http_key",
        EMAIL_FROM: "KeedoHub <onboarding@resend.dev>",
        EMAIL_TEST_MODE: "true",
        EMAIL_TEST_RECIPIENT: "qa@example.com",
        APP_BASE_URL: "https://kh-operating-system.vercel.app",
      },
      async () => {
        const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: "http_artist@example.com",
            password: "Password123!",
            fullName: "HTTP Artist",
            identityType: "artist",
          }),
        });
        assert.equal(signupRes.status, 201);
        const signupData: any = await signupRes.json();
        assert.equal(signupData.verificationEmailStatus, "test_sent");
        assert.equal(signupData.verificationEmailDelivered, false);
        assert.equal(signupData.verificationEmailTestMode, true);
        assert.ok(sent.some((m) => m.subject.includes("Verify your KeedoHub email")));

        const artistToken = signupData.token;

        const countAfterSignup = sent.length;
        const resendRes = await fetch(`${baseUrl}/api/auth/verification/request`, {
          method: "POST",
          headers: { Authorization: `Bearer ${artistToken}` },
        });
        assert.equal(resendRes.status, 201);
        const resendData: any = await resendRes.json();
        assert.equal(resendData.emailDeliveryStatus, "test_sent");
        assert.equal(sent.length, countAfterSignup + 1);

        const resetRes = await fetch(`${baseUrl}/api/auth/password-reset/request`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "http_artist@example.com" }),
        });
        assert.equal(resetRes.status, 200);
        assert.ok(sent.some((m) => m.subject.includes("Reset your KeedoHub password")));

        const forbiddenRes = await fetch(`${baseUrl}/api/admin/notifications/test`, {
          method: "POST",
          headers: { Authorization: `Bearer ${artistToken}`, "content-type": "application/json" },
          body: JSON.stringify({ to: "qa@example.com" }),
        });
        assert.equal(forbiddenRes.status, 403);

        const ownerUser = db.createUser("owner_diag@example.com", "OwnerPassword1234!", "Owner Admin");
        const storedOwner = db.getUserById(ownerUser.id)!;
        storedOwner.systemRole = "super_admin";
        storedOwner.status = "active";
        storedOwner.emailVerified = true;
        const ownerSession = db.createSession(ownerUser.id);
        const adminTestRes = await fetch(`${baseUrl}/api/admin/notifications/test`, {
          method: "POST",
          headers: { Authorization: `Bearer ${ownerSession.token}`, "content-type": "application/json" },
          body: JSON.stringify({ to: "qa@example.com" }),
        });
        assert.equal(adminTestRes.status, 200);
        const adminTestData: any = await adminTestRes.json();
        assert.equal(adminTestData.success, true);
        assert.equal(adminTestData.result?.status, "test_sent");
        assert.ok(adminTestData.result?.messageId);

        const readyRes = await fetch(`${baseUrl}/api/ready`);
        const readyText = await readyRes.text();
        assert.equal(readyText.includes("re_mock_http_key"), false);
        const readyJson: any = JSON.parse(readyText);
        assert.equal(readyJson.checks?.emailDelivery?.mode, "test_mode");
        assert.equal(readyJson.checks?.emailDelivery?.isTestMode, true);
        assert.equal(readyJson.checks?.emailDelivery?.fromAddressConfigured, true);
        assert.equal(readyJson.checks?.emailDelivery?.appBaseUrlConfigured, true);
      }
    );
  } finally {
    emailDeliveryService.setTestMock(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
