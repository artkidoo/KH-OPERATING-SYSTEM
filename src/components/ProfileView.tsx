import React from "react";
import { useAuth } from "../context/AuthContext";
import { User } from "lucide-react";
export function ProfileView() {
  const { user, activeWorkspace } = useAuth();
  return (
    <div className="workspace-page max-w-4xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--bento-elevated)] border border-[var(--bento-border)] flex items-center justify-center"><User className="w-5 h-5 text-[var(--bento-text)]" /></div>
        <div><h1 className="text-xl font-bold text-[var(--bento-text)]">Profile</h1><p className="text-xs text-[var(--bento-muted)]">Your creative headquarters identity.</p></div>
      </div>
      <div className="bento-card p-5 space-y-2">
        <p className="text-sm text-[var(--bento-text)] font-bold">{user?.fullName || "Member"}</p>
        <p className="text-xs text-[var(--bento-muted)]">{user?.email}</p>
        <p className="text-xs text-[var(--bento-subtle)]">Workspace: {activeWorkspace?.name} ({activeWorkspace?.identityType})</p>
      </div>
    </div>
  );
}
export default ProfileView;
