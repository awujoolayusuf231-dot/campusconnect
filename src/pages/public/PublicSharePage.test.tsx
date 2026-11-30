import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/lib/publicSettings", () => ({ usePublicSettings: () => ({ data: null }) }));

import { PublicSharePage } from "./PublicSharePage";

function renderPage(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/share/:kind/:identifier" element={<PublicSharePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PublicSharePage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders a published quiz preview without answer-key fields", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        kind: "quiz",
        title: "Biology revision",
        subtitle: "BIO101",
        description: "A published quiz",
        details: ["1 questions"],
        items: [{ prompt: "What is a cell?", options: ["Basic unit of life"] }],
        answer_text: "Not exposed",
      },
      error: null,
    });

    renderPage("/share/quiz/123e4567-e89b-12d3-a456-426614174000");

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalled());
    expect(await screen.findByRole("heading", { name: "Biology revision" })).toBeVisible();
    expect(await screen.findByRole("heading", { name: "Quiz questions" })).toBeVisible();
    expect(screen.getByText(/What is a cell\?/)).toBeVisible();
    expect(screen.queryByText("Not exposed")).not.toBeInTheDocument();
    expect(mocks.rpc).toHaveBeenCalledWith("get_public_share_preview", {
      p_type: "quiz",
      p_identifier: "123e4567-e89b-12d3-a456-426614174000",
    });
  });

  it("shows a clear unavailable state for private or unpublished content", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    renderPage("/share/profile/private-user");

    expect(await screen.findByText("This content is not available.")).toBeVisible();
  });
});
