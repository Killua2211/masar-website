import assert from "node:assert/strict";
import test from "node:test";
import { authErrorKey } from "../src/lib/authErrors.ts";

test("wrong password, account exists, not verified, unreachable", () => {
  assert.equal(authErrorKey({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 }), "account.errWrongPassword");
  assert.equal(authErrorKey({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", status: 422 }), "account.errAccountExists");
  assert.equal(authErrorKey({ code: "EMAIL_NOT_VERIFIED", status: 403 }), "account.errNotVerified");
  assert.equal(authErrorKey({ code: "PASSWORD_TOO_SHORT", status: 400 }), "account.errPasswordShort");
  assert.equal(authErrorKey({ code: "INVALID_ORIGIN", status: 403 }), "account.errUnreachable");
  assert.equal(authErrorKey({ status: 0 }), "account.errUnreachable");
  assert.equal(authErrorKey({ status: 503 }), "account.errUnreachable");
  assert.equal(authErrorKey({ status: 429 }), "account.errTooMany");
  assert.equal(authErrorKey({ code: "invalid_credentials", status: 401 }), "account.errWrongPassword");
  assert.equal(authErrorKey({ code: "user_already_exists", status: 422 }), "account.errAccountExists");
  assert.equal(authErrorKey({ code: "email_not_confirmed", status: 400 }), "account.errNotVerified");
  assert.equal(authErrorKey({ code: "validation_failed", status: 422, message: "User already exists. Use another email." }), "account.errAccountExists");
  assert.equal(authErrorKey({ code: "SOMETHING_NEW", status: 400 }), "account.genericError");
});
