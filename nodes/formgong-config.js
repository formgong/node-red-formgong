"use strict";

const { DEFAULT_BASE_URL } = require("../lib/api");

module.exports = function (RED) {
  function FormgongConfigNode(config) {
    RED.nodes.createNode(this, config);
    this.name = config.name;
    this.baseUrl = config.baseUrl || DEFAULT_BASE_URL;
  }

  FormgongConfigNode.prototype.client = function () {
    return { baseUrl: this.baseUrl, token: this.credentials && this.credentials.apiToken };
  };

  RED.nodes.registerType("formgong-config", FormgongConfigNode, {
    credentials: { apiToken: { type: "password" } },
  });
};
