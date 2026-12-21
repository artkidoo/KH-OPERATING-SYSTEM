type Listener = () => void;

const workspaceListeners = new Map<string, Set<Listener>>();
const workspaceQueued = new Set<string>();

const adminListeners = new Set<Listener>();
let adminQueued = false;

function notifyListeners(listeners: Set<Listener> | undefined): void {
  if (!listeners || listeners.size === 0) return;
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // Never let one subscriber break notification fan-out.
    }
  }
}

export function subscribeWorkspaceNotifications(
  workspaceId: string,
  listener: Listener
): () => void {
  let set = workspaceListeners.get(workspaceId);
  if (!set) {
    set = new Set<Listener>();
    workspaceListeners.set(workspaceId, set);
  }
  set.add(listener);

  return () => {
    const current = workspaceListeners.get(workspaceId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      workspaceListeners.delete(workspaceId);
      workspaceQueued.delete(workspaceId);
    }
  };
}

export function emitWorkspaceNotificationChange(workspaceId: string): void {
  if (!workspaceId) return;
  const listeners = workspaceListeners.get(workspaceId);
  if (!listeners || listeners.size === 0) return;
  if (workspaceQueued.has(workspaceId)) return;

  workspaceQueued.add(workspaceId);
  queueMicrotask(() => {
    workspaceQueued.delete(workspaceId);
    notifyListeners(workspaceListeners.get(workspaceId));
  });
}

export function subscribeAdminNotifications(listener: Listener): () => void {
  adminListeners.add(listener);
  return () => {
    adminListeners.delete(listener);
    if (adminListeners.size === 0) {
      adminQueued = false;
    }
  };
}

export function emitAdminNotificationChange(): void {
  if (adminListeners.size === 0 || adminQueued) return;

  adminQueued = true;
  queueMicrotask(() => {
    adminQueued = false;
    notifyListeners(adminListeners);
  });
}

export function getActiveNotificationSubscriberCounts(): {
  workspaces: number;
  admin: number;
} {
  let workspaces = 0;
  for (const set of workspaceListeners.values()) {
    workspaces += set.size;
  }
  return { workspaces, admin: adminListeners.size };
}
