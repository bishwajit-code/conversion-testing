import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/qa-callback.js";

function call(method, query) {
  const result = { headers: {} };
  const response = {
    setHeader(name, value) { result.headers[name] = value; },
    status(code) { result.status = code; return this; },
    end() { return result; },
  };
  const original = console.log;
  let logged = null;
  console.log = (message) => { logged = JSON.parse(message); };
  try {
    handler({ method, query }, response);
  } finally {
    console.log = original;
  }
  return { ...result, logged };
}

test("accepts only a synthetic QA identifier and emits a sanitized receipt", () => {
  assert.deepEqual(call("GET", { qa: "qa-callback-1211" }), {
    status: 204,
    headers: { "Cache-Control": "no-store" },
    logged: { event: "qa_callback", token: "qa-callback-1211", status: 204, fields: {} },
  });
  assert.equal(call("POST", { qa: "qa-retry", mode: "fail" }).status, 503);
  const receipt = call("GET", { qa: "qa-map", click_id: "abc123", status: "approved", extra: "ignored" });
  assert.deepEqual(receipt.logged.fields, { click_id: "abc123", status: "approved" });
  assert.equal(call("GET", { qa: "qa-map", click_id: "not safe!" }).status, 400);
});

test("rejects unsupported methods and malformed test identifiers", () => {
  assert.equal(call("PUT", { qa: "qa-valid" }).status, 400);
  assert.equal(call("GET", { qa: "invalid" }).status, 400);
  assert.equal(call("GET", { qa: ["qa-one", "qa-two"] }).status, 400);
  assert.equal(call("GET", { qa: "qa-valid", mode: "unknown" }).status, 400);
});
