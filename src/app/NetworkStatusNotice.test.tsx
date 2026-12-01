import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NetworkStatusNotice } from "./NetworkStatusNotice";

describe("NetworkStatusNotice", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("announces offline state and retries stale active reads after reconnection", async () => {
    const client = new QueryClient();
    const refetch = vi.spyOn(client, "refetchQueries").mockResolvedValue();
    render(<QueryClientProvider client={client}><NetworkStatusNotice /></QueryClientProvider>);

    fireEvent(window, new Event("offline"));
    expect(screen.getByRole("status")).toHaveTextContent("You’re offline");
    expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();

    fireEvent(window, new Event("online"));
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);

    await waitFor(() => expect(refetch).toHaveBeenCalledWith(
      { type: "active", stale: true },
      { throwOnError: false },
    ));
    client.clear();
  });
});
