import { getStoredToken } from "./api";

export interface NotificationStreamOptions {
  url: string;
  onUpdate: () => void;
  onStatusChange?: (connected: boolean) => void;
}

const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 5000;

/**
 * Subscribes to an authenticated Server-Sent Events (SSE) stream using fetch()
 * so the Bearer session token stays strictly in the Authorization header.
 */
export function subscribeToNotificationStream({
  url,
  onUpdate,
  onStatusChange,
}: NotificationStreamOptions): () => void {
  let disposed = false;
  let activeController: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelay = MIN_RETRY_MS;
  let hasConnectedOnce = false;
  let connected = false;

  const setConnected = (next: boolean) => {
    if (connected === next) return;
    connected = next;
    onStatusChange?.(next);
  };

  const clearRetry = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return;
    }
    clearRetry();
    const delay = retryDelay;
    retryDelay = Math.min(MAX_RETRY_MS, retryDelay * 2);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
  };

  const processEventBlock = (rawBlock: string) => {
    if (!rawBlock) return;
    let eventName = "message";
    let hasData = false;
    const lines = rawBlock.split(/\r?\n/);
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("retry:")) {
        const parsedRetry = Number(line.slice(6).trim());
        if (Number.isFinite(parsedRetry) && parsedRetry >= MIN_RETRY_MS) {
          retryDelay = Math.min(15000, Math.round(parsedRetry));
        }
      } else if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        hasData = true;
      }
    }
    if (eventName === "notifications" && hasData) {
      onUpdate();
    }
  };

  const connect = async () => {
    if (disposed) return;
    const token = getStoredToken();
    if (!token) {
      setConnected(false);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setConnected(false);
      return;
    }

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "text/event-stream",
          "Cache-Control": "no-cache",
        },
        signal: controller.signal,
      });

      if (disposed || controller.signal.aborted) return;

      if (response.status === 401 || response.status === 403) {
        setConnected(false);
        return;
      }

      if (!response.ok || !response.body) {
        setConnected(false);
        scheduleReconnect();
        return;
      }

      retryDelay = MIN_RETRY_MS;
      setConnected(true);
      if (hasConnectedOnce) {
        // Reconcile any events emitted while disconnected.
        onUpdate();
      }
      hasConnectedOnce = true;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!disposed && !controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.match(/\r?\n\r?\n/);
        while (boundary && boundary.index !== undefined) {
          const block = buffer.slice(0, boundary.index);
          buffer = buffer.slice(boundary.index + boundary[0].length);
          processEventBlock(block);
          boundary = buffer.match(/\r?\n\r?\n/);
        }
      }

      setConnected(false);
      if (!disposed && !controller.signal.aborted) {
        scheduleReconnect();
      }
    } catch (err) {
      setConnected(false);
      if (disposed || controller.signal.aborted) return;
      const isAbort =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      if (!isAbort) {
        scheduleReconnect();
      }
    }
  };

  const handleOnline = () => {
    retryDelay = MIN_RETRY_MS;
    if (!connected && !disposed) {
      clearRetry();
      void connect();
    }
  };

  const handleOffline = () => {
    clearRetry();
    activeController?.abort();
    setConnected(false);
  };

  if (typeof window !== "undefined") {
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
  }

  void connect();

  return () => {
    disposed = true;
    clearRetry();
    activeController?.abort();
    setConnected(false);
    if (typeof window !== "undefined") {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    }
  };
}
