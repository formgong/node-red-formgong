"use strict";

// Loads the nodes in a real Node-RED runtime (node-red-node-test-helper) with fetch mocked.
const test = require("node:test");
const assert = require("node:assert/strict");
const helper = require("node-red-node-test-helper");
const configNode = require("../nodes/formgong-config.js");
const actionNode = require("../nodes/formgong.js");
const inNode = require("../nodes/formgong-in.js");

helper.init(require.resolve("node-red"));

const realFetch = globalThis.fetch;
let responses = [];
let calls = [];

function mockFetch() {
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const [status, body] = responses.length > 1 ? responses.shift() : responses[0];
    return { ok: status < 300, status, text: async () => JSON.stringify(body) };
  };
}

const cfg = { id: "c1", type: "formgong-config", name: "acct", baseUrl: "https://formgong.test" };
const creds = { c1: { apiToken: "fgp_test" } };

test.beforeEach(async () => {
  calls = [];
  responses = [];
  mockFetch();
  await new Promise((resolve) => helper.startServer(resolve));
});

test.afterEach(async () => {
  await helper.unload();
  await new Promise((resolve) => helper.stopServer(resolve));
  globalThis.fetch = realFetch;
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
const load = (nodes, flow) => new Promise((resolve) => helper.load(nodes, flow, creds, resolve));

test("formgong node returns submissions for msg.formId", async () => {
  responses = [[200, { form_id: "f1", submissions: [{ id: "s1", fields: { name: "Ada" } }] }]];
  await load([configNode, actionNode], [cfg, { id: "n1", type: "formgong", account: "c1", operation: "listSubmissions", limit: 5, wires: [["h1"]] }, { id: "h1", type: "helper" }]);
  const got = new Promise((resolve) => helper.getNode("h1").on("input", resolve));
  helper.getNode("n1").receive({ formId: "f1" });
  const msg = await got;
  assert.deepEqual(msg.payload, [{ id: "s1", fields: { name: "Ada" } }]);
  assert.equal(msg.formId, "f1");
  assert.equal(calls[0].url, "https://formgong.test/api/v1/forms/f1/submissions?limit=5");
  assert.equal(calls[0].init.headers.Authorization, "Bearer fgp_test");
});

test("formgong node lists forms and passes the endpoint", async () => {
  responses = [[200, { forms: [{ id: "f1" }], endpoint: "https://formgong.test/submit" }]];
  await load([configNode, actionNode], [cfg, { id: "n1", type: "formgong", account: "c1", operation: "listForms", wires: [["h1"]] }, { id: "h1", type: "helper" }]);
  const got = new Promise((resolve) => helper.getNode("h1").on("input", resolve));
  helper.getNode("n1").receive({});
  const msg = await got;
  assert.deepEqual(msg.payload, [{ id: "f1" }]);
  assert.equal(msg.endpoint, "https://formgong.test/submit");
});

test("formgong node reports an API error instead of sending", async () => {
  responses = [[401, { error: { code: "unauthorized", message: "Invalid token" } }]];
  await load([configNode, actionNode], [cfg, { id: "n1", type: "formgong", account: "c1", operation: "listForms", wires: [["h1"]] }, { id: "h1", type: "helper" }]);
  let sent = false;
  helper.getNode("h1").on("input", () => { sent = true; });
  const n1 = helper.getNode("n1");
  const errored = new Promise((resolve) => n1.on("call:error", resolve));
  n1.receive({});
  const call = await errored;
  assert.match(String(call.args[0].message || call.args[0]), /Invalid token/);
  assert.equal(sent, false);
});

test("formgong in sends only submissions that arrive after the first check", async () => {
  responses = [
    [200, { form_id: "f1", submissions: [{ id: "s1" }] }],
    [200, { form_id: "f1", submissions: [{ id: "s3" }, { id: "s2" }, { id: "s1" }] }],
  ];
  await load([configNode, inNode], [cfg, { id: "i1", type: "formgong in", account: "c1", formId: "f1", interval: 30, wires: [["h1"]] }, { id: "h1", type: "helper" }]);
  const received = [];
  helper.getNode("h1").on("input", (msg) => received.push(msg.payload.id));
  const i1 = helper.getNode("i1");
  await i1.ready;
  await tick(); // first check on start: seeds s1, sends nothing
  assert.deepEqual(received, []);
  await i1.check(); // second check: s2 and s3 are new
  await tick();
  assert.deepEqual(received, ["s2", "s3"]);
  await i1.check(); // same page again: nothing new
  await tick();
  assert.deepEqual(received, ["s2", "s3"]);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, "https://formgong.test/api/v1/forms/f1/submissions?limit=50");
});

test("formgong in with sendExisting sends current submissions oldest first", async () => {
  responses = [[200, { form_id: "f1", submissions: [{ id: "s2" }, { id: "s1" }] }]];
  await load([configNode, inNode], [cfg, { id: "i1", type: "formgong in", account: "c1", formId: "f1", interval: 30, sendExisting: true, wires: [["h1"]] }, { id: "h1", type: "helper" }]);
  const received = [];
  helper.getNode("h1").on("input", (msg) => received.push(msg.payload.id));
  await helper.getNode("i1").ready;
  await tick();
  assert.deepEqual(received, ["s1", "s2"]);
});
