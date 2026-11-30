import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type AppRole = "student" | "moderator" | "admin" | "owner";
interface AuthState { session: Session | null; role: AppRole; loading: boolean }

const AuthContext = createContext<AuthState>({ session: null, role: "student", loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole>("student");
  const [loading, setLoading] = useState(true);
  const sessionUserId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;
    const applySession = (next: Session | null) => {
      if (!active) return;
      const nextUserId = next?.user.id ?? null;
      const previousUserId = sessionUserId.current;
      if (previousUserId !== nextUserId) queryClient.clear();
      sessionUserId.current = nextUserId;
      setSession(next);
      if (!next) {
        setRole("student");
        setLoading(false);
      } else if (previousUserId !== nextUserId) {
        setRole("student");
        setLoading(true);
      }
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      receivedAuthEvent = true;
      applySession(next);
    });
    void Promise.resolve(supabase.auth.getSession()).then(({ data, error }) => {
      if (error) console.error("CampusConnect could not restore the saved session.", error.message);
      if (!receivedAuthEvent) applySession(data.session);
    }).catch((error: unknown) => {
      console.error("CampusConnect could not restore the saved session.", error);
      if (active && !receivedAuthEvent) {
        setSession(null);
        setRole("student");
        setLoading(false);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [queryClient]);

  // Role is read from the database (current_app_role RPC). UI use only: RLS/RPCs enforce the real rules.
  useEffect(() => {
    if (!session) {
      setRole("student");
      return;
    }
    let cancelled = false;
    void Promise.resolve(supabase.rpc("current_app_role")).then(({ data, error }) => {
      if (error) throw error;
      if (!cancelled) setRole((data as AppRole | null) ?? "student");
    }).catch((error: unknown) => {
      console.error("CampusConnect could not load the current account role.", error);
      if (!cancelled) setRole("student");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [session?.user.id]);

  const value = useMemo(() => ({ session, role, loading }), [session, role, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
