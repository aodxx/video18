import assert from "node:assert/strict";
import test from "node:test";
import { normalizeXUrl } from "./url-parser.js";

test("normalizes supported X and Twitter URLs", () => {
  assert.deepEqual(normalizeXUrl("https://x.com/user/status/12345?s=20"), {
    platform: "x", username: "user", postId: "12345", normalizedUrl: "https://x.com/i/status/12345",
  });
  assert.equal(normalizeXUrl("https://mobile.twitter.com/a/status/99").postId, "99");
});

test("rejects unsupported or malformed URLs", () => {
  assert.throws(() => normalizeXUrl("https://example.com/user/status/123"), /UNSUPPORTED_PLATFORM/);
  assert.throws(() => normalizeXUrl("https://x.com/user"), /INVALID_URL/);
  assert.throws(() => normalizeXUrl("not a url"), /INVALID_URL/);
});
