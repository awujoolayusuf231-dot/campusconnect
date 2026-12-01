import { Suspense } from "react";
import { fireEvent, render, screen, act } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NavigationProgressProvider, RouteLoaded, RouteLoadingFallback } from "./NavigationProgress";

const neverResolves = new Promise<void>(() => undefined);
function SlowPage(): never {
  throw neverResolves;
}

function NavigationRoutes() {
  return (
    <>
      <Link to="/slow">Open slow page</Link>
      <Routes>
        <Route path="/" element={<p>Home content</p>} />
        <Route path="/slow" element={<SlowPage />} />
      </Routes>
    </>
  );
}

describe("navigation loading feedback", () => {
  afterEach(() => vi.useRealTimers());

  it("shows a delayed progress bar while a destination is suspended", async () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <NavigationProgressProvider>
          <Suspense fallback={<RouteLoadingFallback label="Loading destination" variant="feed" />}>
            <RouteLoaded><NavigationRoutes /></RouteLoaded>
          </Suspense>
        </NavigationProgressProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("link", { name: "Open slow page" }));
    expect(screen.getByText("Loading destination")).toBeInTheDocument();

    await act(async () => vi.advanceTimersByTime(100));
    expect(screen.getByRole("status", { name: "Loading page" })).toBeInTheDocument();
  });
});
