import { supabase } from "@/lib/supabase";

export type PublicShareKind = "profile" | "opportunity" | "study-note" | "quiz" | "competition";

export interface PublicShareQuestion {
  prompt: string;
  options: string[];
}

export interface PublicSharePreview {
  kind: PublicShareKind;
  title: string;
  subtitle: string | null;
  description: string | null;
  details: string[];
  items: PublicShareQuestion[];
}

export interface PublicDirectoryItem {
  identifier: string;
  preview: PublicSharePreview;
}

export interface PublicCompetitionLeaderboardRow {
  competition_id: string;
  competition_name: string;
  scope: "institution" | "department";
  institution_name: string;
  department: string | null;
  entry_count: number;
  best_score: number;
  average_score: number;
  rank: number;
}

const kinds = new Set<PublicShareKind>(["profile", "opportunity", "study-note", "quiz", "competition"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePreview(value: unknown): PublicSharePreview | null {
  if (!isRecord(value) || typeof value.kind !== "string" || !kinds.has(value.kind as PublicShareKind) || typeof value.title !== "string") {
    return null;
  }
  const items = Array.isArray(value.items)
    ? value.items.flatMap((item) => {
      if (!isRecord(item) || typeof item.prompt !== "string" || !Array.isArray(item.options)) return [];
      return [{
        prompt: item.prompt,
        options: item.options.filter((option): option is string => typeof option === "string"),
      }];
    })
    : [];
  return {
    kind: value.kind as PublicShareKind,
    title: value.title,
    subtitle: typeof value.subtitle === "string" ? value.subtitle : null,
    description: typeof value.description === "string" ? value.description : null,
    details: Array.isArray(value.details) ? value.details.filter((detail): detail is string => typeof detail === "string") : [],
    items,
  };
}

export async function getPublicSharePreview(kind: PublicShareKind, identifier: string): Promise<PublicSharePreview | null> {
  const { data, error } = await supabase.rpc("get_public_share_preview", {
    p_type: kind,
    p_identifier: identifier,
  });
  if (error) throw error;
  return parsePreview(data);
}

export async function getPublicShareDirectory(kind: Exclude<PublicShareKind, "profile">): Promise<PublicDirectoryItem[]> {
  const { data, error } = await supabase.rpc("get_public_share_directory", {
    p_type: kind,
    p_limit: 30,
    p_offset: 0,
  });
  if (error) throw error;
  return ((data ?? []) as { identifier: string; preview: unknown }[]).flatMap((row) => {
    const preview = parsePreview(row.preview);
    return typeof row.identifier === "string" && preview ? [{ identifier: row.identifier, preview }] : [];
  });
}

export async function getPublicCompetitionLeaderboard(identifier?: string): Promise<PublicCompetitionLeaderboardRow[]> {
  const { data, error } = await supabase.rpc("get_public_competition_leaderboard", {
    p_competition_id: identifier ?? null,
  });
  if (error) throw error;
  return ((data ?? []) as (Omit<PublicCompetitionLeaderboardRow, "entry_count" | "best_score" | "average_score" | "rank"> & {
    entry_count: number | string;
    best_score: number | string;
    average_score: number | string;
    rank: number | string;
  })[]).map((row) => ({
    ...row,
    entry_count: Number(row.entry_count),
    best_score: Number(row.best_score),
    average_score: Number(row.average_score),
    rank: Number(row.rank),
  }));
}

export function isPublicShareKind(value: string | undefined): value is PublicShareKind {
  return !!value && kinds.has(value as PublicShareKind);
}
