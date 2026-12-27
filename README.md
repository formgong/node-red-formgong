# @formgong/node-red-formgong

Node-RED nodes for [Formgong](https://formgong.com), a form backend. You point your website's HTML form at Formgong, and the submissions show up in Node-RED.

Two nodes do the work:

- **formgong in** starts a flow for each new submission to a form.
- **formgong** reads recent submissions, lists your forms or creates a new one.

## Install

In Node-RED, open **Menu → Manage palette → Install** and search for `@formgong/node-red-formgong`.

Or install it from the command line in your Node-RED user directory (usually `~/.node-red`):

```bash
npm install @formgong/node-red-formgong
```

You need Node-RED 3.0 or newer and Node.js 18 or newer.

## Set up

1. [Create a free Formgong account](https://formgong.com/en/) and a form. To use a form that already exists on your site, point its `action` at the endpoint Formgong gives you.
2. In the Formgong dashboard, open **Settings → Integrations & API** and create an API token.
3. In Node-RED, drop a **formgong in** node, add a Formgong account, and paste the token.
4. Enter the form id, then deploy.

To find the form id, run the **formgong** node with **List forms**.

## formgong in

This node checks the form every 60 seconds by default (30 is the minimum). It sends one message per new submission, oldest first:

```json
{
  "topic": "form id",
  "formId": "form id",
  "payload": {
    "id": "submission id",
    "created_at": "2026-12-27T10:15:00Z",
    "fields": { "name": "Ada", "email": "ada@example.com", "message": "Hello" }
  }
}
```

Node-RED calls Formgong and nothing calls Node-RED, so the node works behind a firewall or on a Raspberry Pi at home.

It keeps the list of submissions it has seen in memory. After a restart or a new deploy, it starts from the submissions that exist at that moment. Tick **On deploy, also send the submissions that already exist** if you need them.

## formgong

| Operation | Input | Output in `msg.payload` |
|---|---|---|
| Get recent submissions | `msg.formId` and `msg.limit` (1–50), or set them in the node | an array of submissions, newest first |
| List forms | nothing | an array of forms; `msg.endpoint` is the URL your form posts to |
| Create a form | `msg.formName`, or set it in the node | the new form |

`msg.operation` overrides the operation set in the node.

## Example

Import **Menu → Import → Examples → @formgong/node-red-formgong → new-submission-to-debug**. It sends each new submission to the debug sidebar and lists your forms when you press inject.

## Notes

- Visitors typed the field values themselves, so treat them as untrusted text. Don't pass them into an exec node or a template without escaping.
- One API token gets 60 calls a minute.
- Formgong can also post each submission to a webhook, Slack, Discord or Telegram without Node-RED. See the [API docs](https://formgong.com/en/docs/api/).

## Links

- [Formgong](https://formgong.com)
- [API reference](https://formgong.com/en/docs/api/)
- [Issues](https://github.com/formgong/node-red-formgong/issues)

## License

MIT
