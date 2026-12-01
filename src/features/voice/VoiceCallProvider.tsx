import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import type { Room } from "livekit-client";
import { ChevronDown, Grip, Mic, MicOff, PhoneOff, Radio } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getVoiceToken, joinVoiceRoom, leaveVoiceRoom } from "./api";

interface VoiceCallContextValue {
  roomId: string | null;
  roomTitle: string;
  connected: boolean;
  connecting: boolean;
  reconnecting: boolean;
  canPublish: boolean;
  isMuted: boolean;
  error: string;
  endedRoomId: string | null;
  endedNotice: string;
  setError: (message: string) => void;
  dismissEndedNotice: () => void;
  connect: (roomId: string, title: string, micMode: string, role: string) => Promise<void>;
  leave: () => Promise<void>;
  setMicrophoneEnabled: (enabled: boolean) => Promise<void>;
  toggleMicrophone: () => Promise<void>;
}

const VoiceCallContext = createContext<VoiceCallContextValue | null>(null);
const DOCK_POSITION_KEY = "campusconnect-active-voice-control-position";

type DockPosition = { left: number; top: number };
type DockDrag = { pointerId: number; x: number; y: number; left: number; top: number };

function initialDockPosition(): DockPosition {
  if (typeof window === "undefined") return { left: 16, top: 100 };
  try {
    const stored = localStorage.getItem(DOCK_POSITION_KEY);
    if (stored) {
      const position: unknown = JSON.parse(stored);
      if (typeof position === "object" && position !== null && "left" in position && "top" in position
        && typeof position.left === "number" && typeof position.top === "number") {
        return { left: position.left, top: position.top };
      }
    }
  } catch (caught) {
    console.warn("Could not restore the active Voice Space control position.", caught);
  }
  return {
    left: Math.max(8, window.innerWidth - 72),
    top: Math.max(8, window.innerHeight - (window.innerWidth < 1024 ? 152 : 80)),
  };
}

export function VoiceCallProvider({ children }: { children: ReactNode }) {
  const roomRef = useRef<Room | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const connectingRoomIdRef = useRef<string | null>(null);
  const remoteAudioRef = useRef(new Set<HTMLMediaElement>());
  const playbackPausedRef = useRef(false);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomTitle, setRoomTitle] = useState("");
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [canPublish, setCanPublish] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [error, setError] = useState("");
  const [endedRoomId, setEndedRoomId] = useState<string | null>(null);
  const [endedNotice, setEndedNotice] = useState("");

  const clearRemoteAudio = useCallback(() => {
    for (const element of remoteAudioRef.current) element.remove();
    remoteAudioRef.current.clear();
  }, []);

  const setRemotePlaybackPaused = useCallback((paused: boolean) => {
    playbackPausedRef.current = paused;
    for (const element of remoteAudioRef.current) {
      if (paused) {
        element.pause();
      } else {
        void element.play().catch(() => setError("Audio is connected. Tap the page if your browser blocks playback."));
      }
    }
    if ("mediaSession" in navigator) {
      navigator.mediaSession.playbackState = paused ? "paused" : "playing";
    }
  }, []);

  const leave = useCallback(async () => {
    const activeId = activeRoomIdRef.current;
    const activeRoom = roomRef.current;
    roomRef.current = null;
    activeRoomIdRef.current = null;
    setRoomId(null);
    setRoomTitle("");
    setConnected(false);
    setReconnecting(false);
    setCanPublish(false);
    setIsMuted(true);
    playbackPausedRef.current = false;
    clearRemoteAudio();
    if (activeRoom) await activeRoom.disconnect();
    if (activeId) {
      try {
        await leaveVoiceRoom(activeId);
      } catch (caught) {
        console.error("Voice audio disconnected, but participant state could not be updated.", caught);
        setError("Audio disconnected, but your Voice Space membership could not be updated. Refresh and try again.");
      }
    }
  }, [clearRemoteAudio]);

  const setMicrophoneEnabled = useCallback(async (enabled: boolean) => {
    const activeRoom = roomRef.current;
    if (!activeRoom) return;
    if (enabled && !activeRoom.localParticipant.permissions?.canPublish) {
      setCanPublish(false);
      setIsMuted(true);
      setError("The host has not enabled your microphone. Raise your hand to request permission.");
      return;
    }
    try {
      await activeRoom.localParticipant.setMicrophoneEnabled(enabled);
      setCanPublish(Boolean(activeRoom.localParticipant.permissions?.canPublish));
      setIsMuted(!enabled);
      setError("");
    } catch (caught) {
      setIsMuted(true);
      setError(caught instanceof Error ? caught.message : "Microphone permission failed.");
    }
  }, []);

  const toggleMicrophone = useCallback(async () => {
    await setMicrophoneEnabled(isMuted);
  }, [isMuted, setMicrophoneEnabled]);
  const dismissEndedNotice = useCallback(() => {
    setEndedNotice("");
    setEndedRoomId(null);
  }, []);

  const connect = useCallback(async (nextRoomId: string, title: string, micMode: string, currentRole: string) => {
    if (roomRef.current && activeRoomIdRef.current === nextRoomId) return;
    if (connectingRoomIdRef.current) {
      if (connectingRoomIdRef.current === nextRoomId) return;
      throw new Error("Another Voice Space connection is already in progress. Try again shortly.");
    }
    connectingRoomIdRef.current = nextRoomId;
    setConnecting(true);
    setReconnecting(false);
    setError("");
    setEndedNotice("");
    setEndedRoomId(null);
    playbackPausedRef.current = false;
    try {
      if (roomRef.current || activeRoomIdRef.current) await leave();

      const joinedRole = await joinVoiceRoom(nextRoomId);
      const publishAllowed = micMode === "open" || ["host", "speaker"].includes(joinedRole || currentRole);
      const { url, token } = await getVoiceToken(nextRoomId, publishAllowed);
      const { Room, RoomEvent } = await import("livekit-client");
      const liveRoom = new Room({ adaptiveStream: true, dynacast: true });
      let connectionEstablished = false;

      liveRoom.on(RoomEvent.ConnectionStateChanged, (state) => {
        if (roomRef.current !== liveRoom) return;
        if (state === "connected") {
          setConnected(true);
          setReconnecting(false);
        } else if (state === "reconnecting") {
          setConnected(false);
          setReconnecting(true);
        }
      });
      liveRoom.on(RoomEvent.Reconnecting, () => {
        if (roomRef.current !== liveRoom) return;
        setConnected(false);
        setReconnecting(true);
      });
      liveRoom.on(RoomEvent.Reconnected, () => {
        if (roomRef.current !== liveRoom) return;
        setConnected(true);
        setReconnecting(false);
        setCanPublish(Boolean(liveRoom.localParticipant.permissions?.canPublish));
        setIsMuted(!liveRoom.localParticipant.isMicrophoneEnabled);
        setError("");
      });
      liveRoom.on(RoomEvent.Disconnected, () => {
        if (roomRef.current === liveRoom) {
          roomRef.current = null;
          activeRoomIdRef.current = null;
          setRoomId(null);
          setRoomTitle("");
          setConnected(false);
          setCanPublish(false);
          setIsMuted(true);
          setReconnecting(false);
          setError("The connection to this Voice Space was lost. Rejoin to reconnect.");
          clearRemoteAudio();
          if (connectionEstablished) {
            void leaveVoiceRoom(nextRoomId).catch((caught: unknown) => {
              console.error("Could not update Voice Space membership after the audio connection closed.", caught);
              setError("Audio disconnected, but your Voice Space membership could not be updated.");
            });
          }
        }
      });
      liveRoom.on(RoomEvent.ParticipantPermissionsChanged, () => {
        const allowed = Boolean(liveRoom.localParticipant.permissions?.canPublish);
        setCanPublish(allowed);
        if (!allowed) {
          setIsMuted(true);
          void liveRoom.localParticipant.setMicrophoneEnabled(false);
        }
      });
      liveRoom.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== "audio") return;
        const element = track.attach();
        element.autoplay = true;
        element.setAttribute("playsinline", "");
        document.body.appendChild(element);
        remoteAudioRef.current.add(element);
        if (!playbackPausedRef.current) {
          void element.play().catch(() => setError("Audio is connected. Tap the page if your browser blocks playback."));
        }
      });
      liveRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
        for (const element of track.detach()) {
          element.remove();
          remoteAudioRef.current.delete(element);
        }
      });

      roomRef.current = liveRoom;
      activeRoomIdRef.current = nextRoomId;
      setRoomId(nextRoomId);
      setRoomTitle(title);
      await liveRoom.connect(url, token);
      if (roomRef.current !== liveRoom) {
        throw new Error("The Voice Space connection closed before it was established. Please try again.");
      }
      connectionEstablished = true;
      if (publishAllowed) {
        try {
          await liveRoom.localParticipant.setMicrophoneEnabled(true);
        } catch (caught) {
          setError(caught instanceof Error
            ? `You joined as a listener because microphone access failed: ${caught.message}`
            : "You joined as a listener because microphone access failed.");
        }
      }
      setCanPublish(Boolean(liveRoom.localParticipant.permissions?.canPublish));
      setIsMuted(!publishAllowed || !liveRoom.localParticipant.isMicrophoneEnabled);
      setReconnecting(false);
      setConnected(true);
    } catch (caught) {
      const activeRoom = roomRef.current;
      roomRef.current = null;
      activeRoomIdRef.current = null;
      if (activeRoom) await activeRoom.disconnect();
      clearRemoteAudio();
      setRoomId(null);
      setRoomTitle("");
      setConnected(false);
      setReconnecting(false);
      setCanPublish(false);
      setIsMuted(true);
      try {
        await leaveVoiceRoom(nextRoomId);
      } catch (leaveError) {
        console.error("Could not clear the failed Voice Space membership.", leaveError);
      }
      const message = caught instanceof Error ? caught.message : "Could not connect to live audio.";
      setError(message);
      throw caught;
    } finally {
      connectingRoomIdRef.current = null;
      setConnecting(false);
    }
  }, [clearRemoteAudio, leave]);

  useEffect(() => {
    if (!roomId) return;
    const channel = supabase.channel(`voice-active-call-${roomId}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "voice_rooms",
        filter: `id=eq.${roomId}`,
      }, (payload) => {
        if ((payload.new as { status?: string }).status === "ended") {
          setEndedRoomId(roomId);
          setEndedNotice("This Voice Space has ended.");
          void leave();
        }
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [roomId, roomTitle, leave]);

  useEffect(() => () => {
    const activeId = activeRoomIdRef.current;
    const activeRoom = roomRef.current;
    roomRef.current = null;
    activeRoomIdRef.current = null;
    if (activeRoom) void activeRoom.disconnect();
    clearRemoteAudio();
    if (activeId) void leaveVoiceRoom(activeId).catch((caught: unknown) => {
      console.error("Could not clear Voice Space membership during cleanup.", caught);
    });
  }, [clearRemoteAudio]);

  useEffect(() => {
    if (!roomId || !connected || !("mediaSession" in navigator)) return;
    const mediaSession = navigator.mediaSession;
    if (typeof MediaMetadata !== "undefined") {
      mediaSession.metadata = new MediaMetadata({
        title: roomTitle,
        artist: "CampusConnect Voice Space",
      });
    }
    mediaSession.playbackState = playbackPausedRef.current ? "paused" : "playing";
    try {
      mediaSession.setActionHandler("pause", () => setRemotePlaybackPaused(true));
      mediaSession.setActionHandler("play", () => setRemotePlaybackPaused(false));
    } catch {
      setError("System audio controls are not available in this browser.");
    }
    return () => {
      mediaSession.metadata = null;
      mediaSession.playbackState = "none";
      try {
        mediaSession.setActionHandler("pause", null);
        mediaSession.setActionHandler("play", null);
      } catch {
        // Some browsers expose Media Session without supporting every action.
      }
    };
  }, [connected, roomId, roomTitle, setRemotePlaybackPaused]);

  const value = useMemo(() => ({
    roomId, roomTitle, connected, connecting, reconnecting, canPublish, isMuted, error,
    endedRoomId, endedNotice, setError, dismissEndedNotice,
    connect, leave, setMicrophoneEnabled, toggleMicrophone,
  }), [roomId, roomTitle, connected, connecting, reconnecting, canPublish, isMuted, error, endedRoomId, endedNotice,
    dismissEndedNotice, connect, leave, setMicrophoneEnabled, toggleMicrophone]);

  return <VoiceCallContext.Provider value={value}>{children}</VoiceCallContext.Provider>;
}

export function useVoiceCall() {
  const context = useContext(VoiceCallContext);
  if (!context) throw new Error("useVoiceCall must be used within VoiceCallProvider.");
  return context;
}

export function VoiceCallDock() {
  const call = useVoiceCall();
  const { pathname } = useLocation();
  const showEndedNotice = !!call.endedNotice && pathname !== `/app/voice-spaces/${call.endedRoomId}`;
  const dockRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DockDrag | null>(null);
  const movedRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [position, setPosition] = useState<DockPosition>(initialDockPosition);
  const positionRef = useRef(position);

  const updatePosition = useCallback((next: DockPosition) => {
    const bounds = dockRef.current?.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - (bounds?.width ?? 56) - 8);
    const maxTop = Math.max(8, window.innerHeight - (bounds?.height ?? 56) - 8);
    const bounded = {
      left: Math.max(8, Math.min(next.left, maxLeft)),
      top: Math.max(8, Math.min(next.top, maxTop)),
    };
    positionRef.current = bounded;
    setPosition(bounded);
  }, []);

  useEffect(() => {
    const resize = () => updatePosition(positionRef.current);
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [updatePosition]);

  useEffect(() => {
    if (!expanded) return;
    const frame = window.requestAnimationFrame(() => updatePosition(positionRef.current));
    return () => window.cancelAnimationFrame(frame);
  }, [expanded, updatePosition]);

  useEffect(() => {
    if (expanded) {
      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        setExpanded(false);
        triggerRef.current?.focus();
      };
      document.addEventListener("keydown", closeOnEscape);
      return () => document.removeEventListener("keydown", closeOnEscape);
    }
  }, [expanded]);

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType !== "touch") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: positionRef.current.left,
      top: positionRef.current.top,
    };
    movedRef.current = false;
  };
  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const activeDrag = dragRef.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId) return;
    const dx = event.clientX - activeDrag.x;
    const dy = event.clientY - activeDrag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) movedRef.current = true;
    if (movedRef.current) updatePosition({ left: activeDrag.left + dx, top: activeDrag.top + dy });
  };
  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
    if (movedRef.current) {
      try {
        localStorage.setItem(DOCK_POSITION_KEY, JSON.stringify(positionRef.current));
      } catch (caught) {
        console.warn("Could not save the active Voice Space control position.", caught);
      }
      event.preventDefault();
      window.setTimeout(() => { movedRef.current = false; }, 0);
    }
  };
  const toggleExpanded = () => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    setExpanded((current) => !current);
  };

  if ((!call.roomId || (!call.connected && !call.reconnecting)) && !showEndedNotice) return null;

  return (
    <>
    {showEndedNotice && !call.roomId && <aside role="status" className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-primary-border bg-white p-3 text-fg shadow-xl lg:inset-x-auto lg:bottom-4 lg:right-4">
        <Radio size={17} className="shrink-0 text-danger" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-sm font-semibold">{call.endedNotice}</span>
        <button type="button" className="text-xs font-bold text-muted underline" onClick={call.dismissEndedNotice}>Dismiss</button>
    </aside>}
    {call.roomId && (call.connected || call.reconnecting) && <aside
      ref={dockRef}
      className={`fixed z-40 text-fg ${expanded ? "w-[min(17rem,calc(100vw-1rem))]" : "w-14"}`}
      style={{
        left: position.left,
        top: position.top,
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          triggerRef.current?.focus();
        }
      }}
    >
      {expanded ? <div className="cc-dialog-enter overflow-hidden rounded-2xl border border-primary-border bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <button type="button" aria-label="Move active Voice Space control" className="flex min-w-0 touch-none cursor-grab items-center gap-2 rounded-lg text-left active:cursor-grabbing" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
            <Grip size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <span className="truncate text-[10px] font-extrabold uppercase tracking-wide text-primary">Active Voice Space</span>
          </button>
          <button type="button" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-bg" aria-label="Collapse Voice Space controls" onClick={() => setExpanded(false)}><ChevronDown size={18} aria-hidden="true" /></button>
        </header>
        <div className="px-3 py-2">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${call.connected ? "bg-green-500" : "animate-pulse bg-amber-400"}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{call.roomTitle || "Voice Space"}</span>
          </div>
          <p role="status" className="mt-1 truncate text-[11px] text-muted">{call.error || (call.reconnecting ? "Connection interrupted. Reconnecting…" : "Connected")}</p>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line p-2">
          <button type="button" className="btn min-h-9 flex-1 gap-1.5 px-2 text-xs" aria-label={call.isMuted ? "Unmute microphone" : "Mute microphone"} disabled={!call.canPublish || !call.connected} title={call.canPublish ? undefined : "Microphone is unavailable in this room"} onClick={() => void call.toggleMicrophone()}>
            {call.isMuted ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}{call.isMuted ? "Unmute" : "Mute"}
          </button>
          <Link to={`/app/voice-spaces/${call.roomId}`} className="btn min-h-9 flex-1 px-2 text-xs">Return to Voice Space</Link>
          <button type="button" className="btn-danger min-h-9 w-full gap-1.5 px-2 text-xs" onClick={() => void call.leave()}><PhoneOff size={14} aria-hidden="true" />Leave Voice Space</button>
        </div>
      </div> : <button
        ref={triggerRef}
        type="button"
        className="relative flex h-14 w-14 touch-none items-center justify-center rounded-full border border-primary-border bg-white text-primary shadow-xl hover:bg-primary-soft"
        aria-label={`Open active Voice Space controls: ${call.roomTitle || "Voice Space"}`}
        aria-expanded={false}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={toggleExpanded}
      >
        <Radio size={22} aria-hidden="true" />
        <span className={`absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-white ${call.connected ? "bg-green-500" : "animate-pulse bg-amber-400"}`} aria-hidden="true" />
      </button>}
    </aside>}
    </>
  );
}
