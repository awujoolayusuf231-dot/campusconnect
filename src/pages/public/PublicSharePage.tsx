import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, BriefcaseBusiness, GraduationCap, Trophy, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { LoadingState } from "@/app/LoadingState";
import { PublicLayout } from "./PublicLayout";
import { PublicShareButton } from "./PublicShareButton";
import { getPublicSharePreview, isPublicShareKind, type PublicShareKind } from "./publicShare";
import { ProfileTrustBadges } from "@/features/profile/ProfileTrustBadges";
import { PublicCompetitionLeaderboard } from "./PublicCompetitionLeaderboard";

type PreviewKind = Exclude<PublicShareKind, "profile">;
const icons = {
  profile: UsersRound,
  opportunity: BriefcaseBusiness,
  "study-note": BookOpen,
  quiz: BookOpen,
  competition: Trophy,
} as const;

const labels = {
  profile: "Public profile",
  opportunity: "Student opportunity",
  "study-note": "Approved study note",
  quiz: "Published quiz",
  competition: "Verified competition",
} as const;

export function PublicSharePage({ kindOverride }: { kindOverride?: PreviewKind }) {
  const { kind: rawKind, identifier } = useParams();
  const kind = kindOverride ?? (isPublicShareKind(rawKind) ? rawKind : null);
  const valid = !!kind && !!identifier;
  const preview = useQuery({
    queryKey: ["public-share-preview", kind, identifier],
    enabled: valid,
    queryFn: () => getPublicSharePreview(kind!, identifier!),
    retry: 1,
  });
  const actionHref = kind === "opportunity" ? `/app/opportunities?opportunity=${encodeURIComponent(identifier ?? "")}`
    : kind === "study-note" ? `/app/study-notes/notes/${encodeURIComponent(identifier ?? "")}`
      : kind === "quiz" ? `/app/flashcards/quizzes/${encodeURIComponent(identifier ?? "")}`
        : kind === "competition" ? `/app/competitions/${encodeURIComponent(identifier ?? "")}`
          : "/register";
  const actionLabel = kind === "opportunity" ? "Sign in to apply"
    : kind === "study-note" ? "Sign in to access the full note"
      : kind === "quiz" ? "Sign in to take this quiz"
        : kind === "competition" ? "Sign in to join"
          : "Join CampusConnect";

  return (
    <PublicLayout wide>
      <div className="mx-auto max-w-6xl space-y-5">
        <Link to="/" className="inline-flex min-h-9 items-center gap-2 text-sm font-bold text-primary hover:underline">
          <ArrowLeft size={16} aria-hidden="true" /> CampusConnect home
        </Link>
        {!valid && (
          <section className="interactive-surface rounded-2xl border border-line bg-white p-4 sm:p-5">
            <h1 className="text-xl font-black text-fg">This share link is invalid.</h1>
            <p className="mt-2 text-sm text-muted">Check the link and try again.</p>
          </section>
        )}
        {valid && preview.isLoading && <LoadingState label="Loading shared content" variant="panel" />}
        {valid && preview.isError && <p role="alert" className="err">This shared page could not be loaded. Please try again later.</p>}
        {valid && !preview.isLoading && !preview.isError && !preview.data && (
          <section className="interactive-surface rounded-2xl border border-line bg-white p-4 sm:p-5">
            <h1 className="text-xl font-black text-fg">This content is not available.</h1>
            <p className="mt-2 text-sm leading-6 text-muted">It may have been removed, changed to private, or is no longer published.</p>
          </section>
        )}
        {preview.data && kind && (
          <article className="interactive-surface overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_36px_rgba(35,24,20,0.06)]">
            <header className="bg-gradient-to-br from-primary-soft via-white to-primary-soft p-4 sm:p-5">
              <p className="inline-flex items-center gap-2 rounded-full border border-primary-border bg-white px-3 py-1.5 text-xs font-bold text-primary">
                {(() => {
                  const Icon = icons[kind];
                  return <Icon size={15} aria-hidden="true" />;
                })()}
                {labels[kind]}
              </p>
              <h1 className="mt-4 break-words text-2xl font-black leading-tight tracking-tight text-fg sm:text-3xl">{preview.data.title}</h1>
              {preview.data.subtitle && <p className="mt-2 text-sm font-semibold text-primary">{preview.data.subtitle}</p>}
              {kind === "profile" && preview.data.subtitle?.startsWith("@") && <div className="mt-2"><ProfileTrustBadges username={preview.data.subtitle.slice(1)} /></div>}
              {kind === "opportunity" && <span className="mt-3 inline-flex rounded-full bg-success-soft px-3 py-1 text-xs font-bold text-success">Admin Verified</span>}
              {preview.data.description && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-muted">{preview.data.description}</p>}
            </header>
            {!!preview.data.details.length && (
              <ul className="grid gap-2 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
                {preview.data.details.map((detail) => <li key={detail} className="rounded-xl bg-bg px-3 py-2 text-sm text-fg">{detail}</li>)}
              </ul>
            )}
            {kind === "quiz" && !!preview.data.items.length && (
              <section className="space-y-4 p-4 sm:p-5">
                <h2 className="text-lg font-extrabold text-fg">Quiz questions</h2>
                <ol className="space-y-4">
                  {preview.data.items.map((item, index) => (
                    <li key={`${index}-${item.prompt}`} className="rounded-xl border border-line p-4">
                      <p className="font-bold text-fg">{index + 1}. {item.prompt}</p>
                      {!!item.options.length && <ul className="mt-2 grid gap-2 sm:grid-cols-2">{item.options.map((option) => <li key={option} className="rounded-lg bg-bg px-3 py-2 text-sm text-muted">{option}</li>)}</ul>}
                    </li>
                  ))}
                </ol>
                <p className="text-xs leading-5 text-muted">This is a read-only preview. Correct answers and grading are available only in the signed-in quiz experience.</p>
              </section>
            )}
            {kind === "competition" && (
              <section className="space-y-3 border-t border-line p-4 sm:p-5">
                <PublicCompetitionLeaderboard identifier={identifier} />
              </section>
            )}
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 sm:p-5">
              <p className="text-xs leading-5 text-muted">{kind === "quiz" ? "Preview questions are read-only; sign in to save a score." : kind === "study-note" ? "This public summary excludes the private download link." : "Shared from CampusConnect. Public details are read-only."}</p>
              <div className="flex items-center gap-2">
                <PublicShareButton kind={kind} identifier={identifier!} />
                <Link to={actionHref} className="btn-primary min-h-9 gap-1.5">{actionLabel} <GraduationCap size={15} aria-hidden="true" /></Link>
              </div>
            </footer>
          </article>
        )}
      </div>
    </PublicLayout>
  );
}
