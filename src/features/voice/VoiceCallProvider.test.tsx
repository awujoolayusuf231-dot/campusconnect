import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NativePointerEvent = window.PointerEvent;

const mocks = vi.hoisted(() => ({
  rooms: [] as unknown[],
  joinVoiceRoom: vi.fn(),
  getVoiceToken: vi.fn(),
  leaveVoiceRoom: vi.fn(),
  voiceRoomUpdate: null as null | ((payload: { new: { status?: string } }) => void),
  channel: {
    on: vi.fn(),
    subscribe: vi.fn(),
  },
  removeChannel: vi.fn(),
}));

mocks.channel.on.mockReturnThis();
mocks.channel.subscribe.mockReturnThis();

vi.mock("@/lib/supabase", () => ({
  supabase: {
    channel: vi.fn(() => mocks.channel),
    removeChannel: mocks.removeChannel,
  },
}));
vi.mock("./api", () => ({
  getVoiceToken: mocks.getVoiceToken,
  joinVoiceRoom: mocks.joinVoiceRoom,
  leaveVoiceRoom: mocks.leaveVoiceRoom,
}));
vi.mock("livekit-client", () => {
  class MockRoom {
    listeners = new Map<string, Array<(...args: unknown[]) => void>>();
    localParticipant = {
      permissions: { canPublish: true },
      isMicrophoneEnabled: false,
      setMicrophoneEnabled: vi.fn(async (enabled: boolean) => {
        this.localParticipant.isMicrophoneEnabled = enabled;
      }),
    };
    connect = vi.fn(async () => {});
    disconnect = vi.fn(async () => { this.emit("disconnected"); });

    constructor() {
      mocks.rooms.push(this);
    }

    on(event: string, handler: (...args: unknown[]) => void) {
      const handlers = this.listeners.get(event) ?? [];
      handlers.push(handler);
      this.listeners.set(event, handlers);
      return this;
    }

    emit(event: string, ...args: unknown[]) {
      this.listeners.get(event)?.forEach((handler) => handler(...args));
    }
  }

  return {
    Room: MockRoom,
    RoomEvent: {
      ConnectionStateChanged: "connectionStateChanged",
      Reconnecting: "reconnecting",
      Reconnected: "reconnected",
      Disconnected: "disconnected",
      ParticipantPermissionsChanged: "participantPermissionsChanged",
      TrackSubscribed: "trackSubscribed",
      TrackUnsubscribed: "trackUnsubscribed",
    },
  };
});

import { VoiceCallDock, VoiceCallProvider, useVoiceCall } from "./VoiceCallProvider";

interface FakeRoom {
  emit: (event: string, ...args: unknown[]) => void;
  disconnect: ReturnType<typeof vi.fn>;
  localParticipant: {
    isMicrophoneEnabled: boolean;
    setMicrophoneEnabled: (enabled: boolean) => Promise<void>;
  };
}

function CallHarness() {
  const call = useVoiceCall();
  const { pathname } = useLocation();
  return (
    <>
      <button type="button" onClick={() => void call.connect("room-1", "Study room", "open", "host")}>Connect</button>
      <output data-testid="call-status">
        {call.roomId ?? "none"}:{call.connecting ? "connecting" : call.reconnecting ? "reconnecting" : call.connected ? "connected" : "idle"}
      </output>
      <output data-testid="current-path">{pathname}</output>
      <VoiceCallDock />
    </>
  );
}

function renderCall() {
  return render(
    <MemoryRouter initialEntries={["/app"]}>
      <VoiceCallProvider><CallHarness /></VoiceCallProvider>
    </MemoryRouter>,
  );
}

describe("VoiceCallProvider reconnection lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rooms.length = 0;
    mocks.voiceRoomUpdate = null;
    mocks.channel.on.mockReturnThis();
    mocks.channel.subscribe.mockReturnThis();
    mocks.joinVoiceRoom.mockResolvedValue("host");
    mocks.getVoiceToken.mockResolvedValue({ url: "wss://livekit.example", token: "token" });
    mocks.leaveVoiceRoom.mockResolvedValue(undefined);
    class TestPointerEvent extends MouseEvent {
      pointerId: number;
      pointerType: string;

      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? "";
      }
    }
    Object.defineProperty(window, "PointerEvent", { configurable: true, value: TestPointerEvent });
  });

  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).setPointerCapture;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).hasPointerCapture;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).releasePointerCapture;
    delete (document as unknown as Record<string, unknown>).visibilityState;
    Object.defineProperty(window, "PointerEvent", { configurable: true, value: NativePointerEvent });
  });

  it("keeps the existing room through a temporary interruption and reconnects without a duplicate join", async () => {
    renderCall();
    expect(screen.queryByRole("button", { name: /Open active Voice Space controls/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("room-1:connected"));
    const room = mocks.rooms[0] as FakeRoom;

    Object.defineProperties(HTMLElement.prototype, {
      setPointerCapture: { configurable: true, value: vi.fn() },
      hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
      releasePointerCapture: { configurable: true, value: vi.fn() },
    });
    const collapsed = screen.getByRole("button", { name: /Open active Voice Space controls/ });
    fireEvent.pointerDown(collapsed, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 120, clientY: 120 });
    fireEvent.pointerMove(collapsed, { pointerId: 1, pointerType: "mouse", buttons: 1, clientX: -1200, clientY: -1200 });
    fireEvent.pointerUp(collapsed, { pointerId: 1, pointerType: "mouse", button: 0, clientX: -1200, clientY: -1200 });
    expect(collapsed.parentElement).toHaveStyle({ left: "8px", top: "8px" });
    fireEvent.pointerDown(collapsed, { pointerId: 2, pointerType: "touch", button: 0, clientX: 8, clientY: 8 });
    fireEvent.pointerMove(collapsed, { pointerId: 2, pointerType: "touch", buttons: 1, clientX: 98, clientY: 108 });
    fireEvent.pointerUp(collapsed, { pointerId: 2, pointerType: "touch", button: 0, clientX: 98, clientY: 108 });
    fireEvent.click(collapsed);
    expect(collapsed.parentElement).toHaveStyle({ left: "98px", top: "108px" });
    expect(screen.getByRole("button", { name: /Open active Voice Space controls/ })).toBeVisible();

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("blur"));
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(mocks.leaveVoiceRoom).not.toHaveBeenCalled();
    expect(room.disconnect).not.toHaveBeenCalled();

    act(() => room.emit("reconnecting"));
    expect(screen.getByTestId("call-status")).toHaveTextContent("room-1:reconnecting");
    expect(mocks.leaveVoiceRoom).not.toHaveBeenCalled();
    expect(room.disconnect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(mocks.joinVoiceRoom).toHaveBeenCalledTimes(1);
    expect(mocks.rooms).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /Open active Voice Space controls/ }));
    expect(await screen.findByText("Connection interrupted. Reconnecting…")).toBeVisible();
    act(() => room.emit("reconnected"));
    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("room-1:connected"));
    expect(screen.getByText("Connected")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unmute microphone" })).toBeVisible());
    expect(room.localParticipant.isMicrophoneEnabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Unmute microphone" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Mute microphone" })).toBeVisible());
    expect(room.localParticipant.isMicrophoneEnabled).toBe(true);

    fireEvent.click(screen.getByRole("link", { name: "Return to Voice Space" }));
    expect(screen.getByTestId("current-path")).toHaveTextContent("/app/voice-spaces/room-1");
    expect(mocks.rooms).toHaveLength(1);
    expect(mocks.joinVoiceRoom).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Leave Voice Space" }));
    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("none:idle"));
    expect(mocks.leaveVoiceRoom).toHaveBeenCalledWith("room-1");
    expect(screen.queryByRole("button", { name: /Open active Voice Space controls/ })).not.toBeInTheDocument();
  });

  it("clears room membership when LiveKit reports a terminal disconnect", async () => {
    renderCall();
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("room-1:connected"));

    const room = mocks.rooms[0] as FakeRoom;
    act(() => room.emit("disconnected"));

    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("none:idle"));
    expect(mocks.leaveVoiceRoom).toHaveBeenCalledWith("room-1");
    expect(screen.queryByRole("button", { name: /Open active Voice Space controls/ })).not.toBeInTheDocument();
  });

  it("disconnects the local participant when the host ends the room", async () => {
    mocks.channel.on.mockImplementation((event, filter, callback) => {
      if (event === "postgres_changes" && filter?.table === "voice_rooms" && typeof callback === "function") {
        mocks.voiceRoomUpdate = callback as (payload: { new: { status?: string } }) => void;
      }
      return mocks.channel;
    });
    renderCall();
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("room-1:connected"));
    expect(mocks.voiceRoomUpdate).toBeTypeOf("function");

    act(() => mocks.voiceRoomUpdate?.({ new: { status: "ended" } }));

    await waitFor(() => expect(screen.getByTestId("call-status")).toHaveTextContent("none:idle"));
    expect(mocks.leaveVoiceRoom).toHaveBeenCalledWith("room-1");
    expect(screen.queryByRole("button", { name: /Open active Voice Space controls/ })).not.toBeInTheDocument();
  });
});
