import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BookOpen, GraduationCap, Home, MessageCircle, Settings, Sparkles, UserRound, Users, Menu, LogOut, Info, LifeBuoy, Compass, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useUnreadCounts } from "@/features/notifications/useRealtimeCounts";
import { Link } from "react-router-dom";
import { isBrowserPushConfigured } from "@/features/push/pushConfig";
import { VoiceCallDock, VoiceCallProvider } from "@/features/voice/VoiceCallProvider";
import { VoiceActiveIndicator } from "@/features/voice/VoiceActiveIndicator";
import { NotificationAlerts } from "@/features/notifications/NotificationAlerts";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { RouteLoaded, RouteLoadingFallback } from "@/app/NavigationProgress";

function routeLoading(pathname: string): { label: string; variant: "feed" | "profile" | "rows" | "grid" | "comments" | "panel" } {
  if (pathname === "/app" || pathname === "/app/saved-posts") return { label: "Loading posts", variant: "feed" };
  if (/^\/app\/u\//.test(pathname) || pathname === "/app/profile/edit") return { label: "Loading profile", variant: "profile" };
  if (/^\/app\/p\//.test(pathname)) return { label: "Loading post and comments", variant: "comments" };
  if (/^\/app\/(notifications|messages|communities)(\/|$)/.test(pathname)) return { label: "Loading conversations and updates", variant: "rows" };
  if (/^\/app\/(discover|competitions|opportunities|voice-spaces)(\/|$)/.test(pathname)) return { label: "Loading campus results", variant: "grid" };
  return { label: "Loading campus content", variant: "panel" };
}

export function StudentLayout() {
  const { session, role } = useAuth();
  const { pathname } = useLocation();
  const loading = routeLoading(pathname);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<"navigation" | "notifications" | null>(null);
  const moreOpen = openHeaderMenu === "navigation";
  const counts = useUnreadCounts();
  const me = useQuery({ queryKey: ["me-username", session?.user.id], enabled: !!session, queryFn: async () => {
    const { data } = await supabase.from("profiles").select("username").eq("id", session!.user.id).maybeSingle(); return (data as { username: string } | null)?.username ?? null; } });
  const items = [
    { to: "/app", label: "Home feed", icon: Home, end: true, badge: 0 },
    { to: "/app/discover", label: "Find students", icon: Compass, end: false, badge: 0 },
    { to: "/app/communities", label: "Communities", icon: Users, end: false, badge: 0 },
    { to: "/app/messages", label: "Messages", icon: MessageCircle, end: false, badge: counts.messages },
  ];
  const visibleItems = items;
  const mobileItems = visibleItems;
  const menuItems = [
    { to: "/app/learn", label: "Learn", icon: BookOpen, end: false, badge: 0 },
    { to: "/app/collaborate", label: "Collaborate", icon: Users, end: false, badge: 0 },
    { to: "/app/discover-hub", label: "Discover opportunities", icon: Compass, end: false, badge: 0 },
    { to: "/app/discover", label: "Find students", icon: Users, end: false, badge: 0 },
    { to: me.data ? `/app/u/${me.data}` : "/app/profile/edit", label: "Profile", icon: UserRound, end: false, badge: 0 },
    { to: "/app/settings", label: "Settings", icon: Settings, end: false, badge: 0 },
    { to: "/about", label: "About", icon: Info, end: false, badge: 0 },
    { to: "/features", label: "Features", icon: Sparkles, end: false, badge: 0 },
    { to: "/contact", label: "Contact", icon: LifeBuoy, end: false, badge: 0 },
  ];
  const inChat = /^\/app\/messages\/[^/]+/.test(pathname); // chat is a dedicated full screen on mobile
  const desktopLink = ({ isActive }: { isActive: boolean }) => `group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${isActive ? "bg-primary-tint font-bold text-primary shadow-sm" : "text-muted hover:bg-white hover:text-fg"}`;
  const mobileLink = ({ isActive }: { isActive: boolean }) => `relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-0.5 py-2 text-[9px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:text-xs ${isActive ? "font-bold text-primary" : "text-muted hover:bg-bg"}`;
  const badge = (n: number) => n > 0 ? <span className="ml-auto rounded-full bg-primary px-1.5 text-[10px] leading-4 text-white" aria-label={`${n} unread`}>{n > 99 ? "99+" : n}</span> : null;
  useEffect(() => setOpenHeaderMenu(null), [pathname]);
  useEffect(() => {
    if (!session?.user.id || !isBrowserPushConfigured()) return;
    let disposed = false;
    let syncing = false;
    const syncPushIfVisible = () => {
      if (disposed || syncing || document.visibilityState !== "visible"
        || typeof Notification === "undefined" || Notification.permission !== "granted") return;
      syncing = true;
      void import("@/features/push/pushNotifications").then(({ syncPushSubscription }) => {
        if (!disposed) return syncPushSubscription(session.user.id);
      }).catch((error: unknown) => console.error("CampusConnect push subscription could not be refreshed.", error))
        .finally(() => { syncing = false; });
    };
    syncPushIfVisible();
    document.addEventListener("visibilitychange", syncPushIfVisible);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", syncPushIfVisible);
    };
  }, [session?.user.id]);
  const signOut = async () => {
    try {
      const { unregisterPushNotificationsForSignOut } = await import("@/features/push/pushNotifications");
      await unregisterPushNotificationsForSignOut();
    } catch (error) {
      console.error("CampusConnect could not remove this device's push subscription before sign-out.", error);
    }
    const { error } = await supabase.auth.signOut();
    if (error) console.error("CampusConnect sign-out failed.", error);
  };
  return (
    <VoiceCallProvider>
    {session?.user.id && <NotificationAlerts userId={session.user.id} />}
    <div className="min-h-full bg-bg">
      <a href="#main" className="sr-only z-50 rounded bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:left-2 focus:top-2">Skip to main content</a>
      <header className="sticky top-0 z-20 border-b border-line/80 bg-white/95 shadow-[0_3px_16px_rgba(35,24,20,0.035)] backdrop-blur-xl">
        <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/app" className="inline-flex shrink-0 items-center gap-2.5" aria-label="CampusConnect home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-[0_5px_12px_rgba(197,43,58,0.2)]"><GraduationCap size={20} aria-hidden="true" /></span>
            <span className="text-base font-black tracking-tight text-fg sm:text-lg">Campus<span className="text-primary">Connect</span></span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-primary-soft px-3 py-1.5 text-xs font-semibold text-primary-deep sm:block">Your campus. Your community.</span>
            <NotificationBell
              unreadCount={counts.notifications}
              open={openHeaderMenu === "notifications"}
              onOpenChange={(open) => setOpenHeaderMenu(open ? "notifications" : null)}
            />
            {!inChat && <>
              {role !== "student" && <NavLink to="/admin" className="hidden text-sm font-semibold text-muted hover:text-primary lg:block">Admin</NavLink>}
              <button type="button" aria-label={moreOpen ? "Close navigation menu" : "Open navigation menu"} aria-controls="mobile-navigation-menu" aria-expanded={moreOpen} onClick={() => setOpenHeaderMenu((current) => current === "navigation" ? null : "navigation")} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-muted lg:hidden">
                {moreOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            </>}
          </div>
        </div>
      </header>
      {moreOpen && (
        <>
          <button type="button" aria-label="Dismiss navigation menu" onClick={() => setOpenHeaderMenu(null)} className="fixed inset-0 z-[19] cursor-default bg-transparent lg:hidden" />
          <nav id="mobile-navigation-menu" aria-label="Mobile menu" className="cc-popover-enter fixed right-3 top-20 z-30 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-white p-2 shadow-[0_12px_36px_rgba(35,24,20,0.18)] lg:hidden">
            {menuItems.map((item) => (
              <Link key={item.label} to={item.to} onClick={() => setOpenHeaderMenu(null)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-fg hover:bg-primary-soft hover:text-primary">
                <item.icon size={17} aria-hidden="true" />{item.label}
              </Link>
            ))}
            <button type="button" onClick={() => { setOpenHeaderMenu(null); void signOut(); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-danger-soft">
              <LogOut size={17} aria-hidden="true" />Log out
            </button>
          </nav>
        </>
      )}
      <div className="mx-auto flex w-full max-w-[1600px]">
        <aside className={inChat ? "hidden" : "fixed bottom-0 top-16 z-10 hidden w-[250px] flex-col border-r border-line/70 bg-bg px-4 py-6 lg:flex xl:w-[270px] xl:px-5"}>
          <nav aria-label="Main" className="space-y-1.5 overflow-y-auto">
            {visibleItems.map((i) => <NavLink key={i.label} to={i.to} end={i.end} className={desktopLink}><i.icon size={18} aria-hidden="true" /><span>{i.label}</span>{badge(i.badge)}</NavLink>)}
            <div className="my-3 border-t border-line/80" />
            <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Your campus</p>
            {menuItems.filter((item) => ["Learn", "Collaborate", "Discover opportunities"].includes(item.label)).map((item) => <NavLink key={item.label} to={item.to} end={item.end} className={desktopLink}><item.icon size={18} aria-hidden="true" /><span>{item.label}</span></NavLink>)}
          </nav>
          <div className="mt-auto space-y-1 border-t border-line/80 pt-4">
            {menuItems.filter((item) => ["Profile", "Settings"].includes(item.label)).map((item) => <NavLink key={item.label} to={item.to} end={item.end} className={desktopLink}><item.icon size={18} aria-hidden="true" /><span>{item.label}</span></NavLink>)}
            <button type="button" onClick={() => void signOut()} className="group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-muted transition hover:bg-white hover:text-danger">
              <LogOut size={18} aria-hidden="true" /><span>Log out</span>
            </button>
            <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pt-2 text-[11px] font-medium text-muted">
              {menuItems.filter((item) => ["About", "Features", "Contact"].includes(item.label)).map((item) => <Link key={item.label} to={item.to} className="hover:text-primary">{item.label}</Link>)}
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-primary-border bg-gradient-to-br from-[#faeeee] via-white to-white p-4 shadow-[0_8px_24px_rgba(80,30,30,0.04)]">
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white text-primary shadow-sm"><Sparkles size={17} aria-hidden="true" /></span>
            <h2 className="text-sm font-extrabold leading-5 text-fg">Good things grow together.</h2>
            <p className="mt-1.5 text-xs leading-5 text-muted">Find your people, share what you know, and make campus feel a little smaller.</p>
            <Link to="/app/communities" className="mt-3 inline-flex items-center text-xs font-bold text-primary hover:underline">Explore communities <span aria-hidden="true">→</span></Link>
          </div>
        </aside>
        <main id="main" tabIndex={-1} className={`${inChat ? "w-full px-4 pb-24 pt-5 sm:px-6 lg:px-6 lg:pb-8" : "w-full px-3 pb-24 pt-4 sm:px-6 sm:pt-6 lg:ml-[250px] lg:px-8 lg:pb-8 xl:ml-[270px]"} min-w-0 outline-none`}>
          <div className={`mx-auto w-full ${inChat ? "max-w-[1000px]" : "max-w-6xl"} space-y-4 sm:space-y-5${inChat ? "" : " motion-content"}`}>
            <Suspense fallback={<RouteLoadingFallback label={loading.label} variant={loading.variant} />}>
              <RouteLoaded><Outlet /></RouteLoaded>
            </Suspense>
          </div>
        </main>
      </div>
      {!inChat && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex gap-0.5 border-t border-line/80 bg-white/95 px-1 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] shadow-[0_-8px_26px_rgba(35,24,20,0.07)] backdrop-blur-xl lg:hidden">
          {mobileItems.map((i) => <NavLink key={i.label} to={i.to} end={i.end} aria-label={i.label} className={mobileLink}><i.icon size={19} strokeWidth={2} aria-hidden="true" /><span className="max-w-full truncate">{i.label === "Home feed" ? "Home" : i.label === "Find students" ? "People" : i.label === "Communities" ? "Groups" : "Messages"}</span>{i.badge > 0 && <span className="absolute right-1 top-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[9px] font-bold leading-4 text-white">{i.badge > 99 ? "99+" : i.badge}</span>}</NavLink>)}
        </nav>)}
    </div>
    <VoiceCallDock />
    <VoiceActiveIndicator />
    </VoiceCallProvider>
  );
}
