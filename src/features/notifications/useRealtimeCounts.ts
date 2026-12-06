import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/features/auth/AuthProvider";

type UnreadCounts = { notifications: number; messages: number };

// Unread badges. Realtime only nudges a refetch; authorization is enforced by RLS on every query.
export function useUnreadCounts(): UnreadCounts {
  const { session } = useAuth();
  const uid = session?.user.id;
  const qc = useQueryClient();
  // One query/timer for both badges: the two RPCs run in parallel and the
  // realtime subscription below refreshes them when something changes.
  const counts = useQuery({
    queryKey: ["unread", "counts", uid],
    enabled: !!uid,
    staleTime: 30_000,
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<UnreadCounts> => {
      const [notifications, messages] = await Promise.all([
        supabase.rpc("unread_notification_count"),
        supabase.rpc("unread_message_count"),
      ]);
      if (notifications.error) throw notifications.error;
      if (messages.error) throw messages.error;
      return {
        notifications: Number(notifications.data ?? 0),
        messages: Number(messages.data ?? 0),
      };
    },
  });

  useEffect(() => {
    if (!uid) return;
    const channel = supabase.channel(`counts-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, () => {
        void qc.invalidateQueries({ queryKey: ["unread"] }); void qc.invalidateQueries({ queryKey: ["notifications"] }); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => {
        void qc.invalidateQueries({ queryKey: ["unread"] }); void qc.invalidateQueries({ queryKey: ["conversations"] }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [uid, qc]);
  return counts.data ?? { notifications: 0, messages: 0 };
}
