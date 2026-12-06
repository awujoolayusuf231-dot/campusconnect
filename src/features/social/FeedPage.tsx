import { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQueries } from "@tanstack/react-query";
import { FEED_PAGE, fetchMediaPaths, fetchPostPublicMetrics, type FeedScope, type PublicPostMetrics } from "./api";
import { fetchFeedTimeline, type FeedTimelineCursor } from "@/features/celebrations/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { Composer } from "./components/Composer";
import { OnboardingCard } from "@/features/onboarding/OnboardingCard";
import { PostCard } from "./components/PostCard";
import { LoadingState } from "@/app/LoadingState";
import { ArrowDown, Globe2, UsersRound, GraduationCap, Sparkles } from "lucide-react";
import { CelebrationSpotlight } from "./CelebrationSpotlight";

const TABS: [FeedScope, string, string][] = [
  ["for_you", "For you", "For you"],
  ["all", "Everyone", "Everyone"],
  ["following", "Following", "Following"],
  ["institution", "My institution", "Campus"],
];
const TAB_ICONS = { for_you: Sparkles, all: Globe2, following: UsersRound, institution: GraduationCap };
export function FeedPage() {
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const [scope, setScope] = useState<FeedScope>("for_you");
  const feed = useInfiniteQuery({
    queryKey: ["feed", scope],
    initialPageParam: null as FeedTimelineCursor | null,
    queryFn: ({ pageParam }) => fetchFeedTimeline(scope, pageParam),
    getNextPageParam: (last): FeedTimelineCursor | undefined => {
      const tail = last[last.length - 1];
      if (last.length !== FEED_PAGE || !tail) return undefined;
      if (scope === "for_you") {
        return tail.item_type === "post" && tail.rank_score !== undefined && tail.ranked_at
          ? {
            activity_at: tail.activity_at,
            item_type: "post",
            item_id: tail.item_id,
            rank_score: tail.rank_score,
            ranked_at: tail.ranked_at,
            feed_variant: tail.feed_variant,
          }
          : undefined;
      }
      return { activity_at: tail.activity_at, item_type: tail.item_type, item_id: tail.item_id };
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const items = feed.data?.pages.flat() ?? [];
  const posts = items.flatMap((item) => item.item_type === "post" ? [item.item] : []);
  // One media/metrics query per feed page, so loading page 2 does not refetch page 1.
  const pageIds = (feed.data?.pages ?? []).map((page) => page.flatMap((item) => item.item_type === "post" ? [item.item.id] : []));
  const mediaQueries = useQueries({
    queries: pageIds.map((ids) => ({
      queryKey: ["media", me, ids.join(",")],
      queryFn: ({ signal }) => fetchMediaPaths(ids, signal),
      enabled: ids.length > 0,
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const metricsQueries = useQueries({
    queries: pageIds.map((ids) => ({
      queryKey: ["post-public-metrics", me, ids.join(",")],
      queryFn: ({ signal }) => fetchPostPublicMetrics(ids, signal),
      enabled: ids.length > 0,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    })),
  });
  const media: Record<string, string[]> = Object.assign({}, ...mediaQueries.map((query) => query.data ?? {}));
  const metrics: Record<string, PublicPostMetrics> = Object.assign({}, ...metricsQueries.map((query) => query.data ?? {}));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section aria-label="Feed highlights and filters" className="sticky top-16 z-10 -mx-3 rounded-b-2xl border-x border-b border-line bg-white/95 px-3 pb-2 pt-2 shadow-[0_8px_24px_rgba(35,24,20,0.08)] backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:border sm:p-3">
        <CelebrationSpotlight />
        <div role="tablist" aria-label="Feed" className="flex w-full gap-0.5 border-t border-line px-0.5 sm:gap-1">
          {TABS.map(([v, l, shortLabel]) => {
            const Icon = TAB_ICONS[v];
            return (
              <button
                key={v}
                id={`feed-tab-${v}`}
                type="button"
                role="tab"
                aria-label={l}
                aria-selected={scope === v}
                aria-controls="feed-panel"
                className={`relative flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1 border-b-2 px-1 text-[10px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:min-h-11 sm:flex-none sm:gap-2 sm:px-3 sm:text-sm ${scope === v ? "border-primary font-bold text-primary" : "border-transparent font-semibold text-muted hover:bg-primary-soft hover:text-fg"}`}
                onClick={() => setScope(v)}
              >
                <Icon size={14} aria-hidden="true" />
                <span className="hidden whitespace-nowrap sm:inline">{l}</span>
                <span className="whitespace-nowrap sm:hidden">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </section>
      <OnboardingCard />
      <Composer showInlineTrigger={false} />
      <div id="feed-panel" role="tabpanel" aria-labelledby={`feed-tab-${scope}`} className="space-y-4" aria-label={`${TABS.find(([value]) => value === scope)?.[1] ?? "Campus"} posts`}>
      {feed.isLoading && <div role="status" className="space-y-3" aria-label="Loading feed">{[0, 1, 2].map((i) => <div key={i} className="card h-36 animate-pulse border-transparent bg-white shadow-[0_8px_24px_rgba(35,24,20,0.035)]" />)}</div>}
      {feed.isError && <p role="alert" className="card border-danger/20 bg-white text-sm text-danger">
        Could not load the feed.{scope === "for_you" && " Confirm that the reviewed ranked-feed SQL has been applied."}{" "}
        <button className="font-bold underline underline-offset-2" onClick={() => void feed.refetch()}>Retry</button>
      </p>}
      {!feed.isLoading && posts.length === 0 && !feed.isError && (
        <div className="rounded-2xl border border-dashed border-primary-border bg-white px-5 py-10 text-center shadow-[0_8px_24px_rgba(35,24,20,0.025)]">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary"><UsersRound size={22} aria-hidden="true" /></span>
          <h2 className="mt-4 font-extrabold text-fg">{scope === "for_you" ? "Your For you feed is warming up" : scope === "following" ? "Your circle is getting started" : scope === "institution" ? "Your campus feed is quiet" : "Your campus story starts here"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {scope === "for_you" ? "Follow students, explore trending topics, or share your first campus update." : scope === "following" ? "Follow students in Discover to see their posts here." : scope === "institution" ? "No posts from your institution yet. Set your institution in your profile." : "No posts yet. Be the first to share something with your community."}
          </p>
          {scope === "for_you" && <Link to="/app/discover" className="mt-3 inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-bold text-primary hover:bg-primary-soft">Explore students and topics</Link>}
        </div>)}
      {posts.map((post) => <PostCard key={`post-${post.id}`} post={post} images={media[post.id]} metrics={metrics[post.id]} me={me} trackImpression />)}
      {feed.hasNextPage && <button className="btn group min-h-11 w-full gap-2 bg-white font-semibold text-muted hover:border-primary/25 hover:text-primary" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? <LoadingState label="Finding more posts" /> : <>Load more posts <ArrowDown size={16} aria-hidden="true" className="transition-transform group-hover:translate-y-0.5" /></>}</button>}
      </div>
    </div>
  );
}
