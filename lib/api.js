"use strict";

/**
 * Small client for the Formgong REST API (https://formgong.com/en/docs/api/).
 * `path` is relative to /api/v1. Errors come back as { error: { code, message } }.
 */

const DEFAULT_BASE_URL = "https://formgong.com";

class FormgongError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "FormgongError";
    this.status = status;
    this.code = code;
  }
}

function buildUrl(baseUrl, path, query) {
  const base = String(baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  const url = new URL(`${base}/api/v1${path}`);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function request({ baseUrl, token, fetchImpl = globalThis.fetch }, method, path, { body, query } = {}) {
  if (!token) throw new FormgongError("No API token. Add one in the Formgong config node.", 0, "no_token");
  const response = await fetchImpl(buildUrl(baseUrl, path, query), {
    method,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new FormgongError(`Formgong answered ${response.status} with a non-JSON body`, response.status, "bad_response");
    }
  }
  if (!response.ok) {
    const error = data && data.error ? data.error : {};
    throw new FormgongError(error.message || `Formgong answered ${response.status}`, response.status, error.code || "http_error");
  }
  return data;
}

const segment = (id) => encodeURIComponent(String(id ?? "").trim());

const listForms = (client) => request(client, "GET", "/forms");

const createForm = (client, { name, notifyEmail = true }) =>
  request(client, "POST", "/forms", { body: { name, notify_email: notifyEmail } });

const listSubmissions = (client, formId, { limit = 10, includeSpam = false } = {}) => {
  if (!String(formId ?? "").trim()) throw new FormgongError("Form id is required.", 0, "no_form_id");
  return request(client, "GET", `/forms/${segment(formId)}/submissions`, {
    query: { limit, include_spam: includeSpam ? "true" : undefined },
  });
};

/**
 * Picks the submissions not seen before, oldest first, and returns the updated set of seen ids.
 * The API gives at most 50 recent submissions newest first, so `seen` only needs to remember that many.
 */
function newSubmissions(submissions, seen, keep = 200) {
  const fresh = [];
  for (const submission of submissions || []) {
    if (submission && submission.id && !seen.has(submission.id)) fresh.push(submission);
  }
  const next = new Set([...(submissions || []).map((s) => s && s.id).filter(Boolean), ...seen]);
  return { fresh: fresh.reverse(), seen: new Set([...next].slice(0, keep)) };
}

module.exports = { DEFAULT_BASE_URL, FormgongError, buildUrl, request, listForms, createForm, listSubmissions, newSubmissions };
