import { useQuery } from "@tanstack/react-query";
import { BookOpen, BriefcaseBusiness, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { LoadingState } from "@/app/LoadingState";
import { PublicLayout } from "./PublicLayout";
import { PublicShareButton, publicSharePath } from "./PublicShareButton";
import { PublicSharePage } from "./PublicSharePage";
import { getPublicShareDirectory, type PublicShareKind } from "./publicShare";

type DirectoryKind = Exclude<PublicShareKind, "profile">;
const directoryGridClass = (count: number) => count < 2
  ? "grid grid-cols-1 gap-4"
  : count === 2
    ? "grid grid-cols-1 gap-4 md:grid-cols-2"
    : "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";

const pageCopy: Record<DirectoryKind, { title: string; description: string; icon: typeof BookOpen }> = {
  opportunity: { title: "Opportunities", description: "Browse public, admin-reviewed scholarships, internships, SIWES, and career opportunities.", icon: BriefcaseBusiness },
  "study-note": { title: "Study Notes", description: "Explore approved course notes by institution, department, and course code.", icon: BookOpen },
  quiz: { title: "Practice Quizzes", description: "Preview published quizzes and sample questions before signing in to practice.", icon: BookOpen },
  competition: { title: "Campus Competitions", description: "Discover approved campus and inter-university challenges with public aggregate leaderboards.", icon: Trophy },
};

function PublicResourceDirectoryPage({ kind }: { kind: DirectoryKind }) {
  const query = useQuery({
    queryKey: ["public-share-directory", kind],
    queryFn: () => getPublicShareDirectory(kind),
    retry: 1,
  });
  const copy = pageCopy[kind];
  const Icon = copy.icon;

  return (
    <PublicLayout wide>
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl border border-primary-border bg-gradient-to-br from-primary-soft via-white to-primary-soft p-4 sm:p-5">
          <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.15em] text-primary"><Icon size={16} aria-hidden="true" /> Public preview</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-fg">{copy.title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{copy.description}</p>
        </header>
        {query.isLoading && <LoadingState label={`Loading public ${copy.title.toLowerCase()}`} variant="panel" />}
        {query.isError && <p role="alert" className="err">Public previews could not be loaded. Please try again later.</p>}
        {!query.isLoading && !query.isError && !query.data?.length && <p className="rounded-2xl border border-dashed border-primary-border bg-white px-5 py-10 text-center text-sm text-muted">Nothing is available here yet. Check back soon.</p>}
        {!!query.data?.length && <ul className={directoryGridClass(query.data.length)}>
          {query.data.map(({ identifier, preview }) => (
            <li key={identifier} className="interactive-surface flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-primary">{preview.subtitle ?? copy.title}</span>
                {kind === "opportunity" && <span className="rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">Admin Verified</span>}
              </div>
              <div className="min-w-0">
                <h2 className="break-words text-lg font-extrabold text-fg"><Link className="hover:text-primary hover:underline" to={publicSharePath(kind, identifier)}>{preview.title}</Link></h2>
                {preview.description && <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-muted">{preview.description}</p>}
              </div>
              {!!preview.details.length && <ul className="flex flex-wrap gap-1.5">{preview.details.map((detail) => <li key={detail} className="rounded-lg bg-bg px-2.5 py-1.5 text-xs text-muted">{detail}</li>)}</ul>}
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <Link to={publicSharePath(kind, identifier)} className="btn-primary min-h-9 rounded-xl px-3 text-xs">Read preview</Link>
                <PublicShareButton kind={kind} identifier={identifier} label="Share" />
              </div>
            </li>
          ))}
        </ul>}
      </div>
    </PublicLayout>
  );
}

export function PublicOpportunitiesPage() {
  return <PublicResourceDirectoryPage kind="opportunity" />;
}

export function PublicNotesPage() {
  return <PublicResourceDirectoryPage kind="study-note" />;
}

export function PublicQuizzesPage() {
  return <PublicResourceDirectoryPage kind="quiz" />;
}

export function PublicCompetitionsPage() {
  return <PublicResourceDirectoryPage kind="competition" />;
}

export function PublicOpportunityPreviewPage() {
  return <PublicPreview kind="opportunity" />;
}

export function PublicNotePreviewPage() {
  return <PublicPreview kind="study-note" />;
}

export function PublicQuizPreviewPage() {
  return <PublicPreview kind="quiz" />;
}

export function PublicCompetitionPreviewPage() {
  return <PublicPreview kind="competition" />;
}

function PublicPreview({ kind }: { kind: DirectoryKind }) {
  return <PublicPreviewPage kind={kind} />;
}

function PublicPreviewPage({ kind }: { kind: DirectoryKind }) {
  return <PublicSharePage kindOverride={kind} />;
}
