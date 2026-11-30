import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { followUser, listConnections, unfollowUser, type Connection } from "@/features/social/api";
import { Avatar } from "@/features/social/components/Avatar";
import { socialErrorMessage } from "@/lib/errors";
import { LoadingState } from "@/app/LoadingState";
import { VerifiedBadge } from "./VerifiedBadge";

const PAGE = 30;

export function ConnectionsDialog({ userId, initial, me, onClose }: { userId: string; initial: "followers" | "following"; me: string; onClose: () => void }) {
  const [kind, setKind] = useState<"followers" | "following">(initial);
  const [pendingFollowIds, setPendingFollowIds] = useState<Set<string>>(() => new Set());
  const [followingOverrides, setFollowingOverrides] = useState<Record<string, boolean>>({});
  const [followErrors, setFollowErrors] = useState<Record<string, string>>({});
  const [followToast, setFollowToast] = useState("");
  const nav = useNavigate(); const qc = useQueryClient();
  const list = useInfiniteQuery({ queryKey: ["connections", userId, kind], initialPageParam: 0,
    queryFn: ({ pageParam }) => listConnections(userId, kind, pageParam, PAGE),
    getNextPageParam: (last, all) => (last.length === PAGE ? all.length : undefined) });
  async function toggleFollow(connection: Connection) {
    const targetId = connection.user_id;
    if (pendingFollowIds.has(targetId)) return;
    const wasFollowing = followingOverrides[targetId] ?? connection.is_following;
    const willFollow = !wasFollowing;
    setPendingFollowIds((current) => new Set(current).add(targetId));
    setFollowingOverrides((current) => ({ ...current, [targetId]: willFollow }));
    setFollowErrors((current) => {
      const next = { ...current };
      delete next[targetId];
      return next;
    });
    setFollowToast("");
    try {
      if (willFollow) await followUser(targetId);
      else await unfollowUser(targetId);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["connections"] }),
        qc.invalidateQueries({ queryKey: ["profile-stats"] }),
        qc.invalidateQueries({ queryKey: ["feed"] }),
      ]);
      setFollowingOverrides((current) => {
        const next = { ...current };
        delete next[targetId];
        return next;
      });
    } catch (error) {
      const message = socialErrorMessage(error instanceof Error ? error.message : "Could not update this follow.");
      setFollowingOverrides((current) => ({ ...current, [targetId]: wasFollowing }));
      setFollowErrors((current) => ({ ...current, [targetId]: message }));
      setFollowToast(message);
    } finally {
      setPendingFollowIds((current) => {
        const next = new Set(current);
        next.delete(targetId);
        return next;
      });
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey); const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  const rows = list.data?.pages.flat() ?? [];
  return (
    createPortal(
    <div role="dialog" aria-modal="true" aria-label="Connections" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} className="fixed inset-0 z-[60] flex items-stretch justify-center bg-[#211719]/55 backdrop-blur-[3px] md:items-center md:p-6">
      <div className="flex h-full w-full flex-col bg-bg shadow-[0_24px_80px_rgba(20,10,10,0.28)] md:h-[75dvh] md:max-w-md md:overflow-hidden md:rounded-[24px] md:border md:border-line">
        <header className="relative z-10 flex items-center justify-between border-b border-line bg-white p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:pt-3">
          <div>
            <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-primary">Your campus circle</p>
            <div role="tablist" aria-label="Connections" className="mt-2 flex gap-1">
            {(["followers", "following"] as const).map((k) => <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`min-h-9 rounded-xl px-3 text-sm font-bold transition-colors ${kind === k ? "bg-primary-tint text-primary" : "text-muted hover:bg-bg"}`}>{k === "followers" ? "Followers" : "Following"}</button>)}
            </div>
          </div>
          <button aria-label="Close" autoFocus onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-primary-soft hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X size={20} /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {followToast && <div role="alert" className="mb-3 rounded-xl border border-danger/20 bg-white px-3 py-2 text-sm text-danger">{followToast} <button type="button" className="ml-2 font-bold underline" onClick={() => setFollowToast("")}>Dismiss</button></div>}
          {list.isLoading && <div className="space-y-3 py-2"><LoadingState label={`Finding ${kind}`} className="mb-4" />{[0, 1, 2].map((row) => <div key={row} aria-hidden="true" className="flex animate-pulse items-center gap-3"><span className="h-11 w-11 rounded-full bg-[#f2ebeb]" /><span className="flex-1 space-y-2"><span className="block h-3 w-2/5 rounded bg-[#f2ebeb]" /><span className="block h-2.5 w-1/4 rounded bg-[#f2ebeb]" /></span></div>)}</div>}
          {list.isError && <p role="alert" className="err">Could not load this list.</p>}
          {!list.isLoading && rows.length === 0 && <p className="py-8 text-center text-sm text-muted">{kind === "followers" ? "No followers to show yet." : "Not following anyone yet."}</p>}
          <ul className="space-y-2">{rows.map((c) => (
            <li key={c.user_id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_3px_12px_rgba(35,24,20,0.025)]">
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => { onClose(); nav(`/app/u/${c.username}`); }}>
                <Avatar name={c.display_name} path={c.avatar_path} size={44} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1">
                    <span className="block truncate text-sm font-extrabold text-fg">{c.display_name}</span>
                    <VerifiedBadge username={c.username} />
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">@{c.username}</span>
                </span></button>
              {c.user_id !== me && <div className="flex flex-col items-end gap-1">
                <button className={`${(followingOverrides[c.user_id] ?? c.is_following) ? "btn border-[#e5d7d4] bg-white" : "btn-primary"} min-h-9 rounded-xl px-3 text-xs font-bold`} disabled={pendingFollowIds.has(c.user_id)} onClick={() => void toggleFollow(c)}>{(followingOverrides[c.user_id] ?? c.is_following) ? "Following" : "Follow"}</button>
                {followErrors[c.user_id] && <span className="max-w-32 text-right text-[10px] text-danger">{followErrors[c.user_id]}</span>}
              </div>}
            </li>))}</ul>
          {list.hasNextPage && <button className="btn mt-3 w-full gap-2" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage && <LoadingState label="Finding more" />}{!list.isFetchingNextPage && "Load more"}</button>}
          <p className="mt-4 rounded-xl border border-primary-border bg-primary-soft p-3 text-xs leading-5 text-[#755a5c]">People with private profiles, and people you have blocked, are not shown.</p>
        </div>
      </div>
    </div>,
    document.body,
    )
  );
}
