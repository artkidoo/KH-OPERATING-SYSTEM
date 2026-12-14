import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useMembership } from "../hooks/useMembership";
import { api } from "../services/api";
import { WorkspaceNotificationPreferences } from "../types";
import { Bell, CheckCircle2, Crown, MailCheck, MailX, Save, ShieldAlert, SlidersHorizontal, User } from "lucide-react";

const PREF_ITEMS: Array<{
  key: keyof WorkspaceNotificationPreferences;
  label: string;
  desc: string;
}> = [
  { key: "clarificationAlerts", label: "Brief clarifications", desc: "When Studio requests extra details or references." },
  { key: "reviewReadyAlerts", label: "Client review alerts", desc: "When deliverable proofs are ready for sign-off." },
  { key: "revisionAlerts", label: "Revision updates", desc: "When revisions move through studio production." },
  { key: "deliveryAlerts", label: "Final deliverables", desc: "When final assets are delivered into your Library." },
  { key: "blockedAlerts", label: "On-hold alerts", desc: "When a production job is paused or blocked." },
  { key: "lifecycleUpdates", label: "Workspace & lifecycle signals", desc: "Stage updates, studio notes, and Radar reminders." },
  { key: "weeklyDigestOptIn", label: "Weekly creative briefings", desc: "Curated workspace progress summaries and lifecycle digests." },
  { key: "resourceDropAlerts", label: "KH Culture drop alerts", desc: "Notifications when relevant editorial drops or creative kits launch." },
];

export function ProfileView({
  onNavigateSection,
}: {
  onNavigateSection?: (section: string) => void;
}) {
  const { user, activeWorkspace, refreshUserData } = useAuth();
  const { plan, tier } = useMembership();

  const [fullName, setFullName] = useState(user?.fullName || "");
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);

  const [verifTokenInput, setVerifTokenInput] = useState("");
  const [verifPreview, setVerifPreview] = useState<string | null>(null);
  const [verifBusy, setVerifBusy] = useState(false);
  const [verifMsg, setVerifMsg] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<WorkspaceNotificationPreferences | null>(null);
  const [emailReadiness, setEmailReadiness] = useState<{ status: string; activeProvider: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.fullName || "");
  }, [user?.fullName]);

  useEffect(() => {
    if (!activeWorkspace?.id) return;
    const controller = new AbortController();
    api.notifications
      .getPreferences(activeWorkspace.id, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setPrefs(res.preferences);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPrefs(null);
      });
    api.lifecycle
      .getSummary(activeWorkspace.id)
      .then((res) => {
        if (!controller.signal.aborted) setEmailReadiness(res.emailReadiness);
      })
      .catch(() => {
        if (!controller.signal.aborted) setEmailReadiness(null);
      });
    return () => {
      controller.abort();
    };
  }, [activeWorkspace?.id]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSavingAccount(true);
    setAccountMsg(null);
    try {
      await api.auth.updateProfile({ fullName: fullName.trim() });
      await refreshUserData();
      setAccountMsg("Account profile updated.");
    } catch (err: any) {
      setAccountMsg(err?.message || "Failed to update account profile.");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleRequestVerification = async () => {
    setVerifBusy(true);
    setVerifMsg(null);
    try {
      const res = await api.auth.requestVerification();
      setVerifMsg(res.message);
      if (res.verificationTokenPreview) {
        setVerifPreview(res.verificationTokenPreview);
        setVerifTokenInput(res.verificationTokenPreview);
      }
      if (res.alreadyVerified) {
        await refreshUserData();
      }
    } catch (err: any) {
      setVerifMsg(err?.message || "Failed to issue verification token.");
    } finally {
      setVerifBusy(false);
    }
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifTokenInput.trim()) return;
    setVerifBusy(true);
    setVerifMsg(null);
    try {
      const res = await api.auth.confirmVerification(verifTokenInput.trim());
      setVerifMsg(res.message);
      setVerifPreview(null);
      setVerifTokenInput("");
      await refreshUserData();
    } catch (err: any) {
      setVerifMsg(err?.message || "Verification failed.");
    } finally {
      setVerifBusy(false);
    }
  };

  const updatePref = async (patch: Partial<WorkspaceNotificationPreferences>) => {
    if (!activeWorkspace?.id) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.notifications.updatePreferences(activeWorkspace.id, patch);
      setPrefs(res.preferences);
      setStatusMsg("Saved notification & retention preferences.");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnsubscribeAll = async () => {
    if (!activeWorkspace?.id) return;
    setUnsubscribing(true);
    setStatusMsg(null);
    try {
      const res = await api.lifecycle.unsubscribeNotifications(activeWorkspace.id);
      setPrefs(res.preferences);
      setStatusMsg("Unsubscribed from all email briefings and lifecycle digests.");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to unsubscribe from briefings.");
    } finally {
      setUnsubscribing(false);
    }
  };

  return (
    <div className="workspace-page max-w-5xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center">
          <User className="w-5 h-5 text-[var(--bento-text)]" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[var(--bento-text)]">Account &amp; Workspace Preferences</h2>
          <p className="text-xs text-[var(--bento-muted)]">
            Manage account verification, membership status, and studio alert settings.
          </p>
        </div>
      </div>

      {/* Account & Email Verification */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form onSubmit={handleSaveAccount} className="bento-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--bento-text)]">Account Identity</h3>
            <span className="text-[11px] font-semibold text-[var(--bento-muted)] capitalize">
              {activeWorkspace?.identityType || "artist"} workspace
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)] focus:outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">Account Email</label>
            <p className="text-xs font-medium text-[var(--bento-text)]">{user?.email}</p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {accountMsg ? <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">{accountMsg}</p> : <span />}
            <button
              type="submit"
              disabled={savingAccount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-theme-accent text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingAccount ? "Saving..." : "Save Name"}</span>
            </button>
          </div>
        </form>

        <div className="bento-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {user?.emailVerified ? (
                <MailCheck className="w-4 h-4 text-emerald-500" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-500" />
              )}
              <h3 className="text-sm font-bold text-[var(--bento-text)]">Email Verification</h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                user?.emailVerified
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
              }`}
            >
              {user?.emailVerified ? "Verified" : "Pending Verification"}
            </span>
          </div>

          {user?.emailVerified ? (
            <div className="space-y-2 text-xs text-[var(--bento-muted)]">
              <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Your email ownership is verified for billing &amp; studio alerts.</span>
              </p>
              {user.emailVerifiedAt && (
                <p className="text-[11px]">Verified on {user.emailVerifiedAt.slice(0, 10)}</p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[var(--bento-muted)]">
                Verify your account email to secure receipts, billing notifications, and ownership recovery.
              </p>
              <button
                type="button"
                onClick={handleRequestVerification}
                disabled={verifBusy}
                className="px-3.5 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-bg)] text-xs font-bold text-[var(--bento-text)] cursor-pointer disabled:opacity-50"
              >
                {verifBusy ? "Issuing..." : "Request Verification Token"}
              </button>

              {verifPreview && (
                <p className="text-[11px] font-mono bg-[var(--bento-elevated)] border border-[var(--bento-border)] rounded-lg px-2.5 py-1.5 text-[var(--bento-text)]">
                  Dev token: {verifPreview}
                </p>
              )}

              <form onSubmit={handleConfirmVerification} className="flex gap-2">
                <input
                  type="text"
                  value={verifTokenInput}
                  onChange={(e) => setVerifTokenInput(e.target.value)}
                  placeholder="Paste verification token..."
                  className="flex-1 rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-1.5 text-xs text-[var(--bento-text)] font-mono"
                />
                <button
                  type="submit"
                  disabled={verifBusy || !verifTokenInput.trim()}
                  className="px-3 py-1.5 rounded-xl bg-theme-accent text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Verify
                </button>
              </form>
            </div>
          )}

          {verifMsg && <p className="text-[11px] text-[var(--accent-pill-text)] font-medium">{verifMsg}</p>}
        </div>
      </div>

      {/* Membership Snapshot */}
      <div className="bento-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
            <Crown className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <p className="text-xs font-bold text-[var(--bento-text)]">
              Current Plan: {plan.replace("_", " ").toUpperCase()}
            </p>
            <p className="text-[11px] text-[var(--bento-muted)]">
              {tier === "pro"
                ? "Pro infrastructure, 50 GB vault, and 5 studio revision rounds active."
                : "Starter infrastructure active. Upgrade anytime for Pro capacity."}
            </p>
          </div>
        </div>
        {onNavigateSection && (
          <button
            type="button"
            onClick={() => onNavigateSection("membership")}
            className="px-4 py-2 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] hover:bg-[var(--bento-bg)] text-xs font-bold text-[var(--bento-text)] cursor-pointer"
          >
            Manage Membership &amp; Billing
          </button>
        )}
      </div>

      {/* Notification & Retention Preferences */}
      {activeWorkspace?.id && (
        <div className="bento-card p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--accent-pill-text)]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--bento-text)]">Notification &amp; Retention Preferences</h3>
                <p className="text-xs text-[var(--bento-muted)]">
                  Control studio alerts, creative briefing cadence, quiet hours, and email opt-outs for this workspace.
                </p>
              </div>
            </div>

            {emailReadiness && (
              <span
                className={`px-2.5 py-1 rounded-md border text-[10px] font-mono uppercase tracking-wider ${
                  emailReadiness.status === "ready"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-[var(--bento-elevated)] text-[var(--bento-muted)] border-[var(--bento-border)]"
                }`}
              >
                {emailReadiness.status === "ready"
                  ? `Email Gateway: ${emailReadiness.activeProvider}`
                  : "Email Gateway: Unconfigured (In-App Only)"}
              </span>
            )}
          </div>

          {prefs ? (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {PREF_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] p-3 cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-[var(--bento-text)]">{item.label}</p>
                      <p className="text-[11px] text-[var(--bento-muted)] mt-0.5">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[item.key])}
                      disabled={saving}
                      onChange={(e) => updatePref({ [item.key]: e.target.checked })}
                      className="mt-0.5 h-4 w-4 accent-[var(--accent-color)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              {/* Retention Cadence, Cap & Quiet Mode */}
              <div className="rounded-2xl border border-[var(--bento-border)] bg-[var(--bento-elevated)] p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--bento-muted)]" />
                  <h4 className="text-xs font-bold text-[var(--bento-text)] uppercase tracking-wider">
                    Briefing Cadence &amp; Frequency Cap
                  </h4>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">
                      Digest Frequency
                    </label>
                    <select
                      value={prefs.digestFrequency || "weekly"}
                      disabled={saving}
                      onChange={(e) =>
                        updatePref({
                          digestFrequency: e.target.value as "weekly" | "biweekly" | "off",
                          weeklyDigestOptIn: e.target.value !== "off",
                        })
                      }
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    >
                      <option value="weekly">Weekly briefing</option>
                      <option value="biweekly">Bi-weekly briefing</option>
                      <option value="off">Paused / Off</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--bento-muted)] mb-1">
                      Max Lifecycle Emails / Week
                    </label>
                    <select
                      value={String(prefs.maxWeeklyLifecycleEmails ?? 2)}
                      disabled={saving}
                      onChange={(e) =>
                        updatePref({ maxWeeklyLifecycleEmails: Number(e.target.value) })
                      }
                      className="w-full rounded-xl bg-[var(--bento-input)] border border-[var(--bento-border)] px-3 py-2 text-xs text-[var(--bento-text)]"
                    >
                      <option value="0">0 (Disabled)</option>
                      <option value="1">1 email / week</option>
                      <option value="2">2 emails / week (Default)</option>
                      <option value="4">4 emails / week</option>
                    </select>
                  </div>

                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] px-3 py-2 cursor-pointer">
                    <div>
                      <p className="text-xs font-bold text-[var(--bento-text)]">Quiet Mode</p>
                      <p className="text-[10px] text-[var(--bento-muted)]">Suppresses automated nudges</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs.quietMode)}
                      disabled={saving}
                      onChange={(e) => updatePref({ quietMode: e.target.checked })}
                      className="h-4 w-4 accent-[var(--accent-color)] cursor-pointer"
                    />
                  </label>
                </div>

                {emailReadiness && emailReadiness.status !== "ready" && (
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    Outbound email delivery is currently unconfigured on this server (RESEND_API_KEY / SENDGRID_API_KEY not set). Critical studio updates still appear in-app.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--bento-border)]">
                  <p className="text-[11px] text-[var(--bento-muted)]">
                    {prefs.unsubscribedAt
                      ? `Unsubscribed from email briefings on ${prefs.unsubscribedAt.slice(0, 10)}.`
                      : "You can unsubscribe from all lifecycle briefings in one click."}
                  </p>
                  <button
                    type="button"
                    onClick={handleUnsubscribeAll}
                    disabled={unsubscribing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--bento-border)] bg-[var(--bento-bg)] hover:border-red-500/40 hover:text-red-500 text-xs font-semibold text-[var(--bento-text)] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <MailX className="w-3.5 h-3.5" />
                    <span>{unsubscribing ? "Updating..." : "Unsubscribe from all briefings"}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--bento-muted)]">Loading workspace notification settings...</p>
          )}

          {statusMsg && <p className="text-xs text-[var(--accent-pill-text)] font-medium">{statusMsg}</p>}
        </div>
      )}
    </div>
  );
}

export default ProfileView;
