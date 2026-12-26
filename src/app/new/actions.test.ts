import { beforeEach, describe, expect, it, vi } from "vitest";
import { livePosts } from "../../lib/news/posts";

const env = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const mark = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => env.value }));
vi.mock("../../lib/about/read", () => ({ markAboutVisited: mark }));

const { markPostSeen } = await import("./actions");
const post = livePosts({} as NodeJS.ProcessEnv)[0];

describe("markPostSeen", () => {
  beforeEach(() => {
    mark.mockClear();
    env.value = { FEATURE_POSTS_ENABLED: "true" };
  });

  it("writes the post's id and leaves the About floor where it is", async () => {
    await markPostSeen(post.slug);
    expect(mark).toHaveBeenCalledWith("user_1", 0, [`new:${post.id}`]);
  });

  it("writes nothing for an address the reader cannot open", async () => {
    await markPostSeen("nope");
    env.value = {};
    await markPostSeen(post.slug);
    expect(mark).not.toHaveBeenCalled();
  });
});
