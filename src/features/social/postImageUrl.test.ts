import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchPostImageUrls: vi.fn() }));
vi.mock("./api", () => ({ fetchPostImageUrls: mocks.fetchPostImageUrls }));

import { cachedPostImageUrl, getPostImageUrl } from "./postImageUrl";

describe("post image URL batching", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("signs every path requested in the same tick with one Storage call", async () => {
    mocks.fetchPostImageUrls.mockResolvedValue({
      "owner/one.png": "https://storage.example/one.png",
      "owner/two.png": "https://storage.example/two.png",
    });

    const [one, two] = await Promise.all([
      getPostImageUrl("owner/one.png"),
      getPostImageUrl("owner/two.png"),
    ]);

    expect(mocks.fetchPostImageUrls).toHaveBeenCalledTimes(1);
    expect(mocks.fetchPostImageUrls).toHaveBeenCalledWith(["owner/one.png", "owner/two.png"]);
    expect(one).toBe("https://storage.example/one.png");
    expect(two).toBe("https://storage.example/two.png");
  });

  it("reuses the cached URL instead of signing the same path again", async () => {
    mocks.fetchPostImageUrls.mockResolvedValue({ "owner/cached.png": "https://storage.example/cached.png" });

    await getPostImageUrl("owner/cached.png");

    expect(cachedPostImageUrl("owner/cached.png")).toBe("https://storage.example/cached.png");
    await expect(getPostImageUrl("owner/cached.png")).resolves.toBe("https://storage.example/cached.png");
    expect(mocks.fetchPostImageUrls).toHaveBeenCalledTimes(1);
  });

  it("rejects every waiter when the Storage request fails", async () => {
    mocks.fetchPostImageUrls.mockRejectedValue(new Error("storage unavailable"));

    await expect(getPostImageUrl("owner/missing.png")).rejects.toThrow("storage unavailable");
  });
});
