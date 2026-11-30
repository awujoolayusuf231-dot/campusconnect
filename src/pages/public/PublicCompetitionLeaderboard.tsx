import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { LoadingState } from "@/app/LoadingState";
import { getPublicCompetitionLeaderboard } from "./publicShare";

export function PublicCompetitionLeaderboard({ identifier }: { identifier?: string }) {
  const query = useQuery({
    queryKey: ["public-competition-leaderboard", identifier ?? "all"],
    queryFn: () => getPublicCompetitionLeaderboard(identifier),
    retry: 1,
  });

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-extrabold text-fg">{identifier ? "Campus leaderboard" : "Live campus and departmental standings"}</h2>
      {query.isLoading && <LoadingState label="Loading campus standings" variant="panel" />}
      {query.isError && <p role="alert" className="text-sm text-danger">The leaderboard could not be loaded.</p>}
      {!query.isLoading && !query.isError && !query.data?.length && <p className="text-sm text-muted">Standings will appear after at least three entries in a campus or department group have been scored.</p>}
      {!!query.data?.length && <div className="overflow-x-auto"><table className="w-full min-w-[35rem] text-left text-sm">
        <thead><tr className="border-b border-line text-xs text-muted"><th className="py-2 pr-3">Rank</th><th className="py-2 pr-3">Competition</th><th className="py-2 pr-3">Campus / department</th><th className="py-2 pr-3">Entries</th><th className="py-2 pr-3">Best</th><th className="py-2">Average</th></tr></thead>
        <tbody>{query.data.map((row) => <tr key={`${row.competition_id}-${row.scope}-${row.institution_name}-${row.department ?? ""}`} className={`border-b border-line last:border-0 ${row.institution_name.toLowerCase().includes("miva open university") ? "bg-primary-soft" : ""}`}>
          <td className="py-2 pr-3 font-bold">{row.rank}</td>
          <td className="py-2 pr-3"><Link className="font-semibold text-primary hover:underline" to={`/competitions/${encodeURIComponent(row.competition_id)}`}>{row.competition_name}</Link></td>
          <td className="py-2 pr-3 font-semibold">{row.institution_name}{row.department ? ` · ${row.department}` : " · Campus"}</td>
          <td className="py-2 pr-3">{row.entry_count}</td><td className="py-2 pr-3">{row.best_score.toLocaleString()}</td><td className="py-2">{row.average_score.toLocaleString()}</td>
        </tr>)}</tbody>
      </table></div>}
      <p className="text-xs text-muted">Standings show aggregate scored results only; individual submissions and student details are private.</p>
    </section>
  );
}
