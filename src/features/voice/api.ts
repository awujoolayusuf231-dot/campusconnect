import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { listMyCommunities } from "@/features/community/api";

export interface VoiceRoom {
  id: string;
  host_id: string;
  community_id: string | null;
  title: string;
  description: string;
  category: string;
  room_type: "personal" | "community" | "group";
  visibility: "public" | "followers" | "community" | "invite_only";
  status: "scheduled" | "live" | "ended" | "cancelled";
  mic_mode: "open" | "host_controlled";
  scheduled_at: string;
  live_started_at: string | null;
  ended_at?: string | null;
  created_at: string;
}

export interface VoicePresence {
  room_id: string;
  title: string;
  host_display_name: string | null;
  host_avatar_path: string | null;
  participant_count: number | null;
  can_join: boolean;
}

export function formatVoiceDuration(startedAt: string | null, endedAt: string | null, now = Date.now()): string {
  if (!startedAt) return "00:00:00";
  const start = Date.parse(startedAt);
  const end = endedAt ? Date.parse(endedAt) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "00:00:00";
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, "0")).join(":");
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export async function listVoiceRooms(page = 0): Promise<VoiceRoom[]> {
  const { data, error } = await supabase.from("voice_rooms").select("*").in("status", ["live", "scheduled"])
    .order("status", { ascending: true }).order("scheduled_at", { ascending: true })
    .range(page * 20, page * 20 + 19);
  if (error) throw error;
  return (data ?? []) as VoiceRoom[];
}

export async function listActiveVoicePresence(): Promise<VoicePresence[]> {
  const { data, error } = await supabase.rpc("voice_active_presence");
  if (error) throw error;
  return (data ?? []) as VoicePresence[];
}

export const createVoiceRoom = (input: {
  title: string; description: string; category: string; roomType: string;
  visibility: string; communityId: string | null; projectId: string | null; scheduledAt: string;
}) => rpc<string>("create_voice_room", {
  p_title: input.title, p_description: input.description, p_category: input.category,
  p_room_type: input.roomType, p_visibility: input.visibility, p_community_id: input.communityId,
  p_project_id: input.projectId, p_scheduled_at: input.scheduledAt,
});

export const joinVoiceRoom = (roomId: string) => rpc<string>("voice_join_room", { p_room: roomId });
export const requestToSpeak = (roomId: string) => rpc<void>("voice_request_to_speak", { p_room: roomId });
export const resolveRaisedHand = (roomId: string, userId: string, approve: boolean) =>
  rpc<void>("voice_resolve_hand", { p_room: roomId, p_user: userId, p_approve: approve });
export const setVoiceMicMode = (roomId: string, mode: "open" | "host_controlled") =>
  rpc<void>("voice_set_mic_mode", { p_room: roomId, p_mode: mode });
export async function syncVoiceRoomPermissions(roomId: string) {
  const { error } = await supabase.functions.invoke("livekit-room-control", { body: { room_id: roomId } });
  if (!error) return;
  if (error.name === "FunctionsFetchError") {
    console.error("LiveKit room-control Edge Function could not be reached.", error.message);
    throw new Error(
      "Could not reach the livekit-room-control Edge Function. Confirm it is deployed to this Supabase project with the current CORS and gateway JWT settings.",
    );
  }
  throw error;
}
export const setVoiceMemberRole = (roomId: string, userId: string, role: string) =>
  rpc<void>("voice_set_member_role", { p_room: roomId, p_user: userId, p_role: role });
export const endVoiceRoom = (roomId: string) => rpc<void>("voice_end_room", { p_room: roomId });
export const leaveVoiceRoom = (roomId: string) => rpc<void>("voice_leave_room", { p_room: roomId });
export const respondToVoiceInvitation = (invitationId: string, accept: boolean) =>
  rpc<void>("respond_voice_invitation", { p_invitation: invitationId, p_accept: accept });

export async function listMyVoiceCommunities(userId: string) {
  return listMyCommunities(userId);
}

export async function listMyVoiceProjects(userId: string) {
  const { data: memberships, error: memberError } = await supabase.from("project_members").select("project_id").eq("user_id", userId);
  if (memberError) throw memberError;
  const ids = [...new Set((memberships ?? []).map((membership) => membership.project_id))];
  if (!ids.length) return [];
  const { data, error } = await supabase.from("projects").select("id,title").in("id", ids);
  if (error) throw error;
  return data ?? [];
}

async function getVoiceTokenErrorDetails(error: unknown): Promise<{ response: Response; code?: string } | null> {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) return null;
  const response = error.context;
  let code: string | undefined;
  try {
    const body: unknown = JSON.parse(await response.clone().text());
    if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
      code = body.error;
    }
  } catch (parseError) {
    if (!(parseError instanceof SyntaxError)) throw parseError;
  }
  return { response, code };
}

function invokeVoiceToken(roomId: string, canPublish: boolean, accessToken: string) {
  return supabase.functions.invoke("livekit-token", {
    body: { room_id: roomId, can_publish: canPublish },
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function getVoiceToken(roomId: string, canPublish: boolean) {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    console.error("Could not read the current session before requesting a LiveKit token.", sessionError.message);
    throw new Error("Could not read your sign-in session. Please sign in again before joining this Voice Space.");
  }
  if (!sessionData.session) throw new Error("Please sign in again before joining this Voice Space.");

  let result = await invokeVoiceToken(roomId, canPublish, sessionData.session.access_token);
  let details = await getVoiceTokenErrorDetails(result.error);
  if (details?.response.status === 401 || details?.code === "unauthorized") {
    const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError || !refreshedData.session) {
      console.error("Could not refresh the session for a LiveKit token request.", refreshError?.message ?? "No session returned.");
      throw new Error("Your sign-in session expired and could not be refreshed. Sign out and sign back in, then try again.");
    }
    result = await invokeVoiceToken(roomId, canPublish, refreshedData.session.access_token);
    details = await getVoiceTokenErrorDetails(result.error);
  }

  const { data, error } = result;
  if (error instanceof FunctionsFetchError) {
    console.error("LiveKit token Edge Function could not be reached.", error.message);
    throw new Error("Could not reach the livekit-token Edge Function. Confirm it is deployed to this Supabase project and check the network connection.");
  }
  if (error instanceof FunctionsHttpError) {
    if (details) {
      const { response, code } = details;
      console.error("LiveKit token Edge Function returned an error.", { status: response.status, code });
      if (response.status === 401 && !code) {
        throw new Error("The Supabase Edge Function gateway rejected the refreshed session. Verify this function is deployed to the same Supabase project as the app and check its JWT settings.");
      }
      switch (code) {
        case "livekit_not_configured":
          throw new Error("LiveKit is not configured for this Supabase project. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET, then deploy livekit-token.");
        case "voice_database_not_ready":
          throw new Error("Voice Spaces token authorization is missing from this database. Apply migrations 20261115000033 and 20261115000035.");
        case "room_not_live":
          throw new Error("Only the host can start a scheduled Voice Space. Check that you are signed in as its host.");
        case "join_room_before_token":
          throw new Error("Voice Space membership could not be established. Apply migrations 20261115000033 and 20261115000035.");
        case "speaker_permission_required":
          throw new Error("Speaker permission was not granted. Confirm migration 20261115000035 is applied, then retry.");
        case "room_access_denied":
          throw new Error("Supabase denied access to this Voice Space. Confirm the room is joinable and your account is allowed to join.");
        case "unauthorized":
          throw new Error("Supabase rejected your refreshed session for the LiveKit token function. Sign in again; if it persists, verify the function's Supabase project URL and anon key match this app.");
        case "token_creation_failed":
          throw new Error("LiveKit could not create a token. Verify LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET belong to the same LiveKit project.");
        default:
          throw new Error(`livekit-token returned HTTP ${response.status}${code ? ` (${code})` : ""}. Check Supabase Edge Function logs.`);
      }
    }
    throw new Error("livekit-token returned an error without a readable response. Check Supabase Edge Function logs.");
  }
  if (error) throw error;
  const tokenResponse = data as { url: string; token: string };
  if (!tokenResponse.url || !tokenResponse.token) throw new Error("LiveKit did not return a room token.");
  return tokenResponse;
}

export async function uploadVoiceCover(userId: string, file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG, or WebP image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Cover images must be 5 MB or smaller.");
  const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await supabase.storage.from("collaboration-assets").upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  return path;
}

export async function sendVoiceMessage(roomId: string, body: string) {
  const { error } = await supabase.from("voice_room_messages").insert({ room_id: roomId, body });
  if (error) throw error;
}
