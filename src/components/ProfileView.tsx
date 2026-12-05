import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { WorkspaceNotificationPreferences } from "../types";
import { Bell, User } from "lucide-react";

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
];

export function ProfileView() {
  const { user, activeWorkspace } = useAuth();
  const [prefs, setPrefs] = useState<WorkspaceNotificationPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeWorkspace?.id) return;
    api.notifications
      .getPreferences(activeWorkspace.id)
      .then((res) => setPrefs(res.preferences))
      .catch(() => setPrefs(null));
  }, [activeWorkspace?.id]);

  const updatePref = async (patch: Partial<WorkspaceNotificationPreferences>) => {
    if (!activeWorkspace?.id) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.notifications.updatePreferences(activeWorkspace.id, patch);
      setPrefs(res.preferences);
      setStatusMsg("Saved notification preferences.");
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workspace-page max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center">
          <User className="w-5 h-5 text-[var(--bento-text)]" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[var(--bento-text)]">Profile</h1>
          <p className="text-xs text-[var(--bento-muted)]">Your creative headquarters identity &amp; preferences.</p>
        </div>
      </div>

      <div className="bento-card p-5 space-y-2">
        <p className="text-sm text-[var(--bento-text)] font-bold">{user?.fullName || "Member"}</p>
        <p className="text-xs text-[var(--bento-muted)]">{user?.email}</p>
        <p className="text-xs text-[var(--bento-subtle)]">
          Workspace: {activeWorkspace?.name} ({activeWorkspace?.identityType})
        </p>
      </div>

      {activeWorkspace?.id && (
        <div className="bento-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--accent-pill-text)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--bento-text)]">Notification Preferences</h2>
              <p className="text-xs text-[var(--bento-muted)]">Choose which operational studio alerts are emitted for this workspace.</p>
            </div>
          </div>

          {prefs ? (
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
