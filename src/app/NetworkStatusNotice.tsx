import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export function NetworkStatusNotice() {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [showRestored, setShowRestored] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let restoredTimer: ReturnType<typeof setTimeout> | null = null;
    const handleOffline = () => {
      if (restoredTimer) clearTimeout(restoredTimer);
      setOnline(false);
      setShowRestored(false);
    };
    const handleOnline = () => {
      setOnline(true);
      setShowRestored(true);
      if (restoredTimer) clearTimeout(restoredTimer);
      restoredTimer = setTimeout(() => setShowRestored(false), 3500);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (restoredTimer) clearTimeout(restoredTimer);
    };
  }, []);

  if (online && !showRestored) return null;

  const retryActiveReads = async () => {
    if (!online || retrying) return;
    setRetrying(true);
    try {
      await queryClient.refetchQueries({ type: "active", stale: true }, { throwOnError: false });
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-3 top-3 z-[90] mx-auto flex max-w-lg items-center justify-between gap-3 rounded-xl border border-primary-border bg-white px-4 py-3 text-sm shadow-lg">
      <span className="font-medium text-fg">
        {online ? "Connection restored. You can retry active content." : "You’re offline. Some content may be unavailable."}
      </span>
      <button type="button" className="shrink-0 font-bold text-primary underline-offset-2 hover:underline disabled:opacity-50" onClick={() => void retryActiveReads()} disabled={!online || retrying}>
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
