// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SIGN_IN_PATH, SIGN_UP_PATH } from "../../components/public/links";
import { SSO_CALLBACK } from "../../components/sign-in/sso-paths";
import { drawsClerkChallenge } from "./clerk-ui";

describe("drawsClerkChallenge", () => {
  it("is the sign-up and the Google way back", () => {
    expect(drawsClerkChallenge(SIGN_UP_PATH)).toBe(true);
    expect(drawsClerkChallenge(`${SIGN_UP_PATH}/`)).toBe(true);
    expect(drawsClerkChallenge(SSO_CALLBACK)).toBe(true);
    expect(drawsClerkChallenge(`${SSO_CALLBACK}/`)).toBe(true);
  });

  it("is no other document", () => {
    for (const path of ["/", "/decks", "/collection", "/commanders", SIGN_IN_PATH, `${SIGN_IN_PATH}/tasks/setup-mfa`, "/join/abc", "/sign-upx", "/sso-callbackx", "/decks/sign-up"]) {
      expect(drawsClerkChallenge(path)).toBe(false);
    }
  });
});
