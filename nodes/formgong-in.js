"use strict";

const api = require("../lib/api");

const MIN_INTERVAL_SECONDS = 30;

module.exports = function (RED) {
  function FormgongInNode(config) {
    RED.nodes.createNode(this, config);
    const node = this;
    const account = RED.nodes.getNode(config.account);
    const intervalSeconds = Math.max(Number(config.interval) || 60, MIN_INTERVAL_SECONDS);
    let seen = null; // null until the first check: submissions that already exist are not sent again
    let timer = null;
    let busy = false;

    if (!account) {
      node.status({ fill: "red", shape: "ring", text: "no account" });
      return;
    }
    if (!String(config.formId || "").trim()) {
      node.status({ fill: "red", shape: "ring", text: "no form id" });
      return;
    }

    async function check() {
      if (busy) return;
      busy = true;
      try {
        const result = await api.listSubmissions(account.client(), config.formId, {
          limit: 50,
          includeSpam: Boolean(config.includeSpam),
        });
        const submissions = result.submissions || [];
        if (seen === null) {
          seen = api.newSubmissions(submissions, new Set()).seen;
          if (config.sendExisting) for (const submission of [...submissions].reverse()) emit(submission, result.form_id);
        } else {
          const next = api.newSubmissions(submissions, seen);
          seen = next.seen;
          for (const submission of next.fresh) emit(submission, result.form_id);
        }
        node.status({ fill: "green", shape: "dot", text: `checked ${new Date().toLocaleTimeString()}` });
      } catch (error) {
        node.status({ fill: "red", shape: "ring", text: error.code || "error" });
        node.error(error);
      } finally {
        busy = false;
      }
    }

    function emit(submission, formId) {
      node.send({ topic: formId || config.formId, formId: formId || config.formId, payload: submission });
    }

    node.check = check; // lets tests run a check without waiting for the timer
    node.ready = check();
    timer = setInterval(check, intervalSeconds * 1000);

    node.on("close", function () {
      if (timer) clearInterval(timer);
      timer = null;
    });
  }

  RED.nodes.registerType("formgong in", FormgongInNode);
};
