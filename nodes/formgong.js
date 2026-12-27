"use strict";

const api = require("../lib/api");

const OPERATIONS = ["listSubmissions", "listForms", "createForm"];

module.exports = function (RED) {
  function FormgongNode(config) {
    RED.nodes.createNode(this, config);
    const node = this;
    const account = RED.nodes.getNode(config.account);

    node.on("input", async function (msg, send, done) {
      send = send || node.send.bind(node);
      done = done || ((error) => error && node.error(error, msg));
      if (!account) {
        node.status({ fill: "red", shape: "ring", text: "no account" });
        done(new Error("Choose a Formgong account in the node settings."));
        return;
      }
      const operation = msg.operation || config.operation || "listSubmissions";
      if (!OPERATIONS.includes(operation)) {
        done(new Error(`Unknown operation "${operation}". Use one of: ${OPERATIONS.join(", ")}.`));
        return;
      }
      const client = account.client();
      node.status({ fill: "blue", shape: "dot", text: "requesting" });
      try {
        if (operation === "listForms") {
          const result = await api.listForms(client);
          msg.payload = result.forms || [];
          msg.endpoint = result.endpoint;
        } else if (operation === "createForm") {
          const name = msg.formName || (msg.payload && msg.payload.name) || config.formName;
          if (!name) throw new Error("A form name is needed: set it in the node or send msg.formName.");
          msg.payload = await api.createForm(client, { name, notifyEmail: config.notifyEmail !== false });
        } else {
          const formId = msg.formId || config.formId;
          const limit = Number(msg.limit || config.limit || 10);
          const result = await api.listSubmissions(client, formId, { limit, includeSpam: Boolean(config.includeSpam) });
          msg.formId = result.form_id || formId;
          msg.payload = result.submissions || [];
        }
        node.status({});
        send(msg);
        done();
      } catch (error) {
        node.status({ fill: "red", shape: "ring", text: error.code || "error" });
        done(error);
      }
    });
  }

  RED.nodes.registerType("formgong", FormgongNode);
};
