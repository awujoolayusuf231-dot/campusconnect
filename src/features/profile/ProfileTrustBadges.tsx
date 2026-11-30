import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

const badgeLabels = {
  course_rep: "Verified Course Rep",
  contributor: "Verified Contributor",
} as const;

export function ProfileTrustBadges({ username }: { username: string }) {
  const query = useQuery({
    queryKey: ["profile-trust-badges", username],
    enabled: !!username,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_visible_profile_badges", { p_username: username });
      if (error) throw error;
      return ((data ?? []) as { badge_type: string }[])
        .flatMap(({ badge_type }) => badge_type in badgeLabels ? [badge_type as keyof typeof badgeLabels] : []);
    },
  });

  if (query.isError) return <span role="alert" className="text-xs text-danger">Verification badges could not be loaded.</span>;
  if (!query.data?.length) return null;

  return (
    <span className="inline-flex flex-wrap gap-1.5" aria-label="Profile trust badges">
      {query.data.map((badge) => (
        <span key={badge} className="inline-flex items-center gap-1 rounded-full border border-success/20 bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">
          <BadgeCheck size={13} aria-hidden="true" />{badgeLabels[badge]}
        </span>
      ))}
    </span>
  );
}
