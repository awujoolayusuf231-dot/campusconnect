import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userId: "student-1",
  activeRoomId: null as string | null,
  leave: vi.fn(),
  listActiveVoicePresence: vi.fn(),
  channel: {
    on: vi.fn(),
    subscribe: vi.fn(),
  },
  removeChannel: vi.fn(),
}));

mocks.channel.on.mockReturnThis();
mocks.channel.subscribe.mockReturnThis();

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ session: { user: { id: mocks.userId } } }),
}));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    channel: vi.fn(() => mocks.channel),
    removeChannel: mocks.removeChannel,
  },
}));
vi.mock("./api", () => ({ listActiveVoicePresence: mocks.listActiveVoicePresence }));
vi.mock("./VoiceCallProvider", () => ({
  useVoiceCall: () => ({ roomId: mocks.activeRoomId, leave: mocks.leave }),
}));
vi.mock("@/features/social/components/Avatar", () => ({
  Avatar: ({ name }: { name: string }) => <span>{name}</span>,
}));

import { VoiceActiveIndicator } from "./VoiceActiveIndicator";

const space = {
  room_id: "room-1",
  title: "Study session",
  host_display_name: "Campus host",
  host_avatar_path: null,
  participant_count: 3,
  can_join: true,
};

function CurrentPath() {
  const { pathname } = useLocation();
  return <output data-testid="current-path">{pathname}</output>;
}

function renderIndicator() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/app"]}>
        <CurrentPath />
        <VoiceActiveIndicator />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("VoiceActiveIndicator invitation dismissal", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    mocks.userId = "student-1";
    mocks.activeRoomId = null;
    mocks.channel.on.mockReturnThis();
    mocks.channel.subscribe.mockReturnThis();
    mocks.listActiveVoicePresence.mockResolvedValue([space]);
  });

  it("dismisses only the current user's invitation without joining or leaving a room", async () => {
    mocks.activeRoomId = "room-2";
    renderIndicator();

    const dismiss = await screen.findByRole("button", { name: "Dismiss Voice Space invitation: Study session" });
    fireEvent.click(dismiss);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Join live Voice Space: Study session" })).not.toBeInTheDocument());
    expect(sessionStorage.getItem("campusconnect-dismissed-voice-spaces:student-1")).toBe(JSON.stringify(["room-1"]));
    expect(mocks.leave).not.toHaveBeenCalled();
    expect(screen.getByTestId("current-path")).toHaveTextContent("/app");
  });

  it("restores dismissal for that user only during the current tab session", async () => {
    sessionStorage.setItem("campusconnect-dismissed-voice-spaces:student-1", JSON.stringify(["room-1"]));
    const first = renderIndicator();
    await waitFor(() => expect(screen.queryByRole("button", { name: /Voice Space invitation/ })).not.toBeInTheDocument());
    first.unmount();

    mocks.userId = "student-2";
    renderIndicator();
    expect(await screen.findByRole("button", { name: "Dismiss Voice Space invitation: Study session" })).toBeVisible();
  });
});
