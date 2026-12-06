import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPostImageUrl: vi.fn(), cachedPostImageUrl: vi.fn() }));
vi.mock("../postImageUrl", () => ({
  getPostImageUrl: mocks.getPostImageUrl,
  cachedPostImageUrl: mocks.cachedPostImageUrl,
}));

import { ProtectedPostImage } from "./ProtectedPostImage";

class TestIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin: string;
  readonly thresholds = [0];
  private readonly targets = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.rootMargin = options?.rootMargin ?? "0px";
  }

  observe(target: Element) { this.targets.add(target); }
  unobserve(target: Element) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); }
  takeRecords(): IntersectionObserverEntry[] { return []; }
  showAll() {
    this.callback(Array.from(this.targets, (target) => ({
      target,
      isIntersecting: true,
      intersectionRatio: 1,
    } as IntersectionObserverEntry)), this);
  }
}

const observers: TestIntersectionObserver[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  observers.length = 0;
  mocks.cachedPostImageUrl.mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProtectedPostImage", () => {
  it("waits until an image nears the viewport before resolving its signed URL", async () => {
    mocks.getPostImageUrl.mockResolvedValue("https://storage.example/photo.png");
    vi.stubGlobal("IntersectionObserver", class extends TestIntersectionObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super(callback, options);
        observers.push(this);
      }
    });

    const view = render(<ProtectedPostImage path="owner/photo.png" />);

    expect(mocks.getPostImageUrl).not.toHaveBeenCalled();
    expect(observers[0]?.rootMargin).toBe("300px 0px");
    observers[0]?.showAll();
    expect(await screen.findByRole("img", { name: "Attached to post" })).toHaveAttribute(
      "src",
      "https://storage.example/photo.png",
    );
    expect(mocks.getPostImageUrl).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it("renders a cached signed URL without requesting another signature", async () => {
    mocks.cachedPostImageUrl.mockReturnValue("https://storage.example/cached.png");

    render(<ProtectedPostImage path="owner/cached.png" />);

    expect(await screen.findByRole("img", { name: "Attached to post" })).toHaveAttribute(
      "src",
      "https://storage.example/cached.png",
    );
    expect(mocks.getPostImageUrl).not.toHaveBeenCalled();
  });

  it("does not render a URL when signing is denied", async () => {
    mocks.getPostImageUrl.mockRejectedValue(new Error("not available"));

    render(<ProtectedPostImage path="owner/photo.png" />);

    expect(await screen.findByText("Image unavailable")).toBeInTheDocument();
  });
});
