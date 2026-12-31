---
title: "The devtools panel: bridge timeline, execute, clients"
description: "The bridge timeline, clients and execute in /__vkma/."
sidebar:
    order: 3
    label: "The panel"
---

Open `/__vkma/` on your dev server or click the floating button on the app page. The terminal prints the panel URL at startup. The panel has Timeline, Execute and Clients sections. The theme follows the system and can be changed in the header.

The interface defaults to Russian. Select **EN** next to the theme button to switch to English, or **RU** to switch back. On narrow panels, open the ⋯ menu and select **Switch to English**. The panel remembers the language for this server origin. Filters, expanded rows and request drafts survive the switch.

## Timeline

The log groups requests with their responses and shows host events separately:

| Entry                     | What it shows                               |
| ------------------------- | ------------------------------------------- |
| Request                   | Method name and parameters                  |
| Response inside a request | Response data, duration and ok/error status |
| Event                     | Data the host sent without a request        |

Expand a row to inspect its data in a JSON tree or copy it. For example, `result: true` in `VKWebAppInitResult` confirms that initialization succeeded.

![The timeline shows a successful host response expanded under VKWebAppInit.](/screenshots/en/timeline.webp)

Above the log sits the filter row:

- search by event name;
- filters for All, Requests, Events, Errors and Unanswered requests;
- a client switcher (appears once more than one client is connected);
- pause stops displaying new events and shows their count;
- **Copy filtered log as JSON** copies the entire filtered log, including rows outside the viewport;
- clear removes current entries while new events keep arriving.

To share a log, pause the timeline, select a client and filter the events. Click the copy button between pause and clear. Each request stays with its response even if only the method name matched the search. Events buffered during the pause stay out of the copy.

This works in Devtools, the extension and the inspector. The log copy masks credential fields such as `access_token` and `sign`. Check free text and personal data before sharing.

### Hidden events

By default, the panel hides frequent platform events: `VKWebAppScrollTop`, `VKWebAppResizeWindow`, `SetSupportedHandlers`, `VKWebAppUpdateInsets`, `VKWebAppUpdateConfig`, `VKWebAppUpdateInfo`.

Click "Ignore" on a row to hide events with that name. For a request, this also hides its response. Edit the ignored-event list in the filter row. The eye button disables this filter entirely.

### History

The dev server stores the last 500 events. They appear even if you open the panel after the app starts. Reloading the app page clears that page's history in all open panels.

## Execute

To call a bridge method in the running app:

1. Pick the target client (in the standalone panel; in the embedded one it is pinned).
2. Start typing a method name. Select it from the suggestions to get a parameter template.
3. Fill in Params as JSON. The send button is available when the JSON is valid.
4. Send the request and inspect the result below the form.

For example, to check the high score in the [game template](/en/create-app/presets/#game) running inside VK, call `VKWebAppStorageGet` with `{"keys":["diamond_best"]}`.

![The call on Android returned “48” for the diamond_best key.](/screenshots/en/execute.webp)

| Result         | Meaning                                                 |
| -------------- | ------------------------------------------------------- |
| Response       | The host returned a successful response                 |
| Error response | The host returned an error, expand the data for details |
| Timeout        | No response arrived within 60 seconds                   |
| No such client | The selected page disconnected                          |

## Clients

A client is a connected page, such as a desktop tab or a mini app on a phone. Its card shows:

- platform, a colored short ID and URL;
- User-Agent and connection time;
- online/offline status;
- launch parameters.

![A phone and a browser are connected. The phone’s card shows its launch parameters.](/screenshots/en/clients.webp)

Dots hide the values of `sign`, `access_token`, `auth_key`, `sid` and `secret`. Where the copy URL button is available, it copies the original URL with the real values. Check the link before sharing it.

Remove offline clients individually or with Remove offline. Connected clients cannot be removed.

## The FAB panel

The floating-button panel shows only the current page. Clients is hidden, and Execute sends requests to that page. To work with multiple pages, open `/__vkma/` in a separate tab and select a client in the filter.

On a narrow viewport (up to 560px) the overlay is a full-screen sheet and closes from the panel header (× or Escape). On a wider one the button stays visible under the panel and toggles it.

Change the button's position with DevTools position. On a narrow panel, it is in the ⋯ menu. The choice is saved for the dev server's origin. The plugin's `fabPosition` option sets the initial position.

## Next

See [Vite](/en/devtools/vite/) or [Rsbuild](/en/devtools/rsbuild/) for setup. To access the panel from an AI agent, connect [MCP](/en/devtools/mcp/).
