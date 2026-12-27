"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const api = require("../lib/api");

function fakeFetch(status, body, calls = []) {
  return async (url, init) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? "" : JSON.stringify(body)) };
  };
}

test("buildUrl joins base, path and query", () => {
  assert.equal(api.buildUrl("https://formgong.com/", "/forms/a%20b/submissions", { limit: 5, include_spam: undefined }), "https://formgong.com/api/v1/forms/a%20b/submissions?limit=5");
  assert.equal(api.buildUrl("", "/forms"), "https://formgong.com/api/v1/forms");
});

test("request sends the bearer token and parses JSON", async () => {
  const calls = [];
  const result = await api.listForms({ token: "fgp_x", fetchImpl: fakeFetch(200, { forms: [{ id: "f1" }], endpoint: "https://formgong.com/submit" }, calls) });
  assert.deepEqual(result.forms, [{ id: "f1" }]);
  assert.equal(calls[0].init.headers.Authorization, "Bearer fgp_x");
  assert.equal(calls[0].init.method, "GET");
});

test("createForm posts name and notify_email", async () => {
  const calls = [];
  await api.createForm({ token: "t", fetchImpl: fakeFetch(201, { id: "f2" }, calls) }, { name: "Contact", notifyEmail: false });
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), { name: "Contact", notify_email: false });
});

test("listSubmissions encodes the form id and passes spam flag", async () => {
  const calls = [];
  await api.listSubmissions({ token: "t", fetchImpl: fakeFetch(200, { submissions: [] }, calls) }, " a/b ", { limit: 50, includeSpam: true });
  assert.equal(calls[0].url, "https://formgong.com/api/v1/forms/a%2Fb/submissions?limit=50&include_spam=true");
});

test("API errors keep status, code and message", async () => {
  await assert.rejects(
    api.listForms({ token: "t", fetchImpl: fakeFetch(401, { error: { code: "unauthorized", message: "Invalid token" } }) }),
    (error) => error.status === 401 && error.code === "unauthorized" && error.message === "Invalid token",
  );
});

test("missing token or form id fails before any request", async () => {
  const calls = [];
  await assert.rejects(api.listForms({ token: "", fetchImpl: fakeFetch(200, {}, calls) }), /No API token/);
  assert.throws(() => api.listSubmissions({ token: "t", fetchImpl: fakeFetch(200, {}, calls) }, "  "), /Form id is required/);
  assert.equal(calls.length, 0);
});

test("non-JSON body is an error, not a crash", async () => {
  const fetchImpl = async () => ({ ok: false, status: 502, text: async () => "<html>bad gateway</html>" });
  await assert.rejects(api.listForms({ token: "t", fetchImpl }), (error) => error.code === "bad_response" && error.status === 502);
});

test("newSubmissions returns unseen ones oldest first and remembers all", () => {
  const page = [{ id: "s3" }, { id: "s2" }, { id: "s1" }]; // API order: newest first
  const first = api.newSubmissions(page, new Set(["s1"]));
  assert.deepEqual(first.fresh.map((s) => s.id), ["s2", "s3"]);
  assert.ok(["s1", "s2", "s3"].every((id) => first.seen.has(id)));
  const again = api.newSubmissions(page, first.seen);
  assert.equal(again.fresh.length, 0);
});

test("newSubmissions caps memory but keeps the newest ids", () => {
  const old = new Set(Array.from({ length: 300 }, (_, i) => `old${i}`));
  const { seen } = api.newSubmissions([{ id: "new1" }], old, 200);
  assert.equal(seen.size, 200);
  assert.ok(seen.has("new1"));
});
