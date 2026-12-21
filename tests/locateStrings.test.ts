// The "Your location" strings against \u-escaped literals, so a reversed or mistyped string cannot pass.
import assert from "node:assert/strict";
import test from "node:test";
import { ar } from "../src/locales/ar.ts";

test("Arabic row: موقعك", () => {
  assert.equal(ar.journey.locate.yourLocation, "\u0645\u0648\u0642\u0639\u0643");
});

test("Arabic remove: إزالة موقعك", () => {
  assert.equal(ar.journey.locate.clear, "\u0625\u0632\u0627\u0644\u0629 \u0645\u0648\u0642\u0639\u0643");
});
