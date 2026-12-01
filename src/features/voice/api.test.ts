import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), getSession: vi.fn(), refreshSession: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession: mocks.getSession, refreshSession: mocks.refreshSession },
    functions: { invoke: mocks.invoke },
  },
}));
vi.mock("@/features/community/api", () => ({
  listMyCommunities: vi.fn(),
}));

import { formatVoiceDuration, getVoiceToken, syncVoiceRoomPermissions } from "./api";

describe("formatVoiceDuration", () => {
  it("uses the persisted start and end timestamps rather than a local join counter", () => {
    expect(formatVoiceDuration("2026-11-27T09:00:00.000Z", null, Date.parse("2026-11-27T10:24:36.000Z")))
      .toBe("01:24:36");
    expect(formatVoiceDuration("2026-11-27T09:00:00.000Z", "2026-11-27T09:04:05.000Z", Date.now()))
      .toBe("00:04:05");
  });

  it("clamps malformed or pre-start durations to a safe zero value", () => {
    expect(formatVoiceDuration(null, null)).toBe("00:00:00");
    expect(formatVoiceDuration("invalid", null)).toBe("00:00:00");
    expect(formatVoiceDuration("2026-11-27T10:00:00.000Z", null, Date.parse("2026-11-27T09:59:59.000Z")))
      .toBe("00:00:00");
  });
});

describe("syncVoiceRoomPermissions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("explains how to resolve an unreachable room-control function", async () => {
    const fetchError = Object.assign(new Error("Failed to send a request to the Edge Function"), {
      name: "FunctionsFetchError",
    });
    mocks.invoke.mockResolvedValue({ error: fetchError });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(syncVoiceRoomPermissions("room-1")).rejects.toThrow(
      "Confirm it is deployed to this Supabase project with the current CORS and gateway JWT settings.",
    );
    expect(mocks.invoke).toHaveBeenCalledWith("livekit-room-control", { body: { room_id: "room-1" } });
  });

  it("preserves errors returned by the room-control function", async () => {
    const functionError = new Error("room_manager_required");
    mocks.invoke.mockResolvedValue({ error: functionError });

    await expect(syncVoiceRoomPermissions("room-1")).rejects.toBe(functionError);
  });
});

describe("getVoiceToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: "current-access-token" } },
      error: null,
    });
    mocks.refreshSession.mockResolvedValue({
      data: { session: { access_token: "refreshed-access-token" } },
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the server-minted token without accepting a client-selected identity", async () => {
    const token = { url: "wss://livekit.example", token: "server-minted-token" };
    mocks.invoke.mockResolvedValue({ data: token, error: null });

    await expect(getVoiceToken("room-1", true)).resolves.toEqual(token);
    expect(mocks.invoke).toHaveBeenCalledWith("livekit-token", {
      body: { room_id: "room-1", can_publish: true },
      headers: { Authorization: "Bearer current-access-token" },
    });
  });

  it("does not call the token function when there is no signed-in session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(getVoiceToken("room-1", true)).rejects.toThrow("Please sign in again");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("refreshes and retries once when the token function rejects the current access token", async () => {
    const token = { url: "wss://livekit.example", token: "server-minted-token" };
    mocks.invoke
      .mockResolvedValueOnce({
        data: null,
        error: new FunctionsHttpError(new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
      })
      .mockResolvedValueOnce({ data: token, error: null });

    await expect(getVoiceToken("room-1", true)).resolves.toEqual(token);

    expect(mocks.refreshSession).toHaveBeenCalledOnce();
    expect(mocks.invoke).toHaveBeenNthCalledWith(1, "livekit-token", {
      body: { room_id: "room-1", can_publish: true },
      headers: { Authorization: "Bearer current-access-token" },
    });
    expect(mocks.invoke).toHaveBeenNthCalledWith(2, "livekit-token", {
      body: { room_id: "room-1", can_publish: true },
      headers: { Authorization: "Bearer refreshed-access-token" },
    });
  });

  it("asks the user to sign in again when the expired session cannot be refreshed", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
    });
    mocks.refreshSession.mockResolvedValue({ data: { session: null }, error: new Error("refresh token expired") });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getVoiceToken("room-1", true)).rejects.toThrow("could not be refreshed");
    expect(mocks.invoke).toHaveBeenCalledOnce();
  });

  it("explains when LiveKit secrets are missing from the Edge Function", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify({ error: "livekit_not_configured" }), { status: 503 })),
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getVoiceToken("room-1", true)).rejects.toThrow(
      "Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET",
    );
    expect(mocks.invoke).toHaveBeenCalledWith("livekit-token", {
      body: { room_id: "room-1", can_publish: true },
      headers: { Authorization: "Bearer current-access-token" },
    });
  });

  it("points to the required host-controls migration when speaker authorization fails", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify({ error: "speaker_permission_required" }), { status: 403 })),
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getVoiceToken("room-1", true)).rejects.toThrow("Confirm migration 20261115000035 is applied");
  });

  it("explains when a refreshed access token is still rejected by the token function", async () => {
    const unauthorized = () => ({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
    });
    mocks.invoke.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(unauthorized());
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getVoiceToken("room-1", true)).rejects.toThrow("verify the function's Supabase project URL and anon key match this app");
    expect(mocks.refreshSession).toHaveBeenCalledOnce();
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });

  it("explains when the Supabase gateway rejects the refreshed token", async () => {
    const gatewayUnauthorized = () => ({
      data: null,
      error: new FunctionsHttpError(new Response("Invalid JWT", { status: 401 })),
    });
    mocks.invoke.mockResolvedValueOnce(gatewayUnauthorized()).mockResolvedValueOnce(gatewayUnauthorized());
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(getVoiceToken("room-1", true)).rejects.toThrow("check its JWT settings");
  });
});
