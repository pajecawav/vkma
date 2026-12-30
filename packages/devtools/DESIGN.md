---
name: "@vkma.dev/devtools"
description: A quiet gray/black/white devtools instrument where the bridge traffic reads as requests, responses and events.
colors:
    page: "oklch(98.5% 0 0) / dark: oklch(14.5% 0 0)"
    surface: "#ffffff / dark: oklch(21% 0 0)"
    ink: "oklch(14.5% 0 0) / dark: oklch(98.5% 0 0)"
    muted: "neutral-500 / dark: neutral-400"
    hairline: "neutral-200 / dark: neutral-800"
    positive: "emerald (500 indicator, 600/30 borders)"
    negative: "red (500 indicator, 500/30 borders)"
    warning: "amber (500 indicator, 500/30 borders)"
typography:
    ui: "ui-sans-serif, system-ui stack — committed choice, not fallback"
    data: "ui-monospace stack for event names, payloads, timestamps, ids"
    scale: "14 base, 13 secondary, 12 names, 10-11 metadata"
rounded:
    control: "0.375rem"
    card: "0.5rem"
spacing:
    row: "28px timeline rows, responses indented 20px"
    control: "28px controls, 32px inputs"
---

# Design System: @vkma.dev/devtools

## Overview

**Creative North Star: "The Quiet Ledger"**

The panel is a quiet instrument in the @pajecawav/ui lineage ("The Quiet
Instrument"): pure neutral ramp, near-black ink as the only primary, the
platform typeface, and color appearing exactly when meaning appears —
emerald for a resolved response, red for an error, amber for a trust
problem. The timeline is a ledger of transactions: each app request is a
28px row (`→` chip, mono method, inline payload preview) with its response
nested beneath it (`↩` chip, round-trip duration, ok/error mark);
unsolicited VK events stand alone (`◇` chip). There is no left/right
dialogue and no in/out vocabulary — the model is request / response /
event, matching the wire.

## Key Characteristics

- Neutral-only shell; semantic accents never decorate.
- One control grid: 28px buttons, 32px inputs, 6px control radius.
- Monospace is for data (names, payloads, timestamps with tabular
  numerals), never costume.
- Metadata (timestamps, client badges, durations) at 10px neutral-500/400
  — sized for scanning, contrasted for AA.
- Light and dark are both composed; `prefers-color-scheme` default with
  a persisted toggle; theme set pre-paint (no flash).
- One authored motion: rows surface from 4px below (160ms, ease-out),
  disabled under `prefers-reduced-motion`.
- Narrow is a designed tier, not a fallback: the FAB iframe goes down
  to a 320px phone. Chrome reflows by container queries (a row that can
  be too wide has a stacked copy), the panel root clips `overflow-x`,
  and no surface ever scrolls sideways.

## Components

- **Hints** — `IconButton` and `CopyButton` provide their own tooltips.
  Use the shared `Tooltip` for other hover/focus hints. Keep the default
  for short labels, `variant="description"` for prose and `variant="code"`
  for identifiers, paths and scrubbed URLs. Dense timeline badges wait
  600ms. Never put a browser `title` on the trigger.
- **TopBar** — wordmark (authored VK Mini Apps logo SVG), connection
  status dot + label, theme toggle; embedded panels show a colored client
  badge left of the status. Sized by the panel itself, items yield as the
  room runs out: on a FAB panel the wordmark gives way to the bare logo
  (below 640px, also in the inspector), secondary controls fold behind a ⋯ button (512px), the
  capture chip hides and the client badge keeps only its color dot
  (384px). The status never yields — its label truncates; theme and
  close are always there. Russian by default; the language button beside
  theme names the other language (EN/RU) and moves into ⋯ below 512px.
  The inspector repeats it in the connection settings dialog.
- **Rail** — icon+label nav (Timeline / Execute / Clients); left column
  ≥640px, segmented top bar below (the panel lives in small overlays).
  Embedded panels drop the Clients entry.
- **Timeline** — filter row (search, All/Requests/Events/Errors/Unanswered segmented
  control, client switcher once more than one client is connected, pause
  with the buffered count pinned to its corner, copy filtered log, clear) over the ledger:
  request groups with nested responses, standalone event rows, payload
  expands into a JsonTree with copy. API requests show the inner method;
  below 384px the client badge shrinks to its dot and API labels to VK/OK.
  Expanding reveals the Bridge name and Edit & Resend. Search matches names
  (including regex) and literal text in masked JSON. Ignored matches can
  be shown for the current search. Comparison marks changes to hidden
  fields without displaying their values. The filter row is single only where
  everything fits at its natural size — the search keeps its 160px;
  below 672px (896px with a client switcher), actions sit beside search
  and the selector and tabs move to the second row. Below 416px the
  all-clients trigger shows the Clients icon instead of the full label.
- **Execute** — target select (hidden in embedded mode), event name input
  with the Base UI Autocomplete popup (bridge catalogue + session-seen
  names; picking a catalogue event prefills Params with its generated
  stub unless the textarea holds user input), JSON params with live
  validation, result panel (tonal emerald/red/amber at 6% opacity) with a
  collapsible JsonTree that grows on large screens.
- **JsonTree** — Chrome-DevTools-style collapsible viewer on CSS modules:
  colored keys/strings/numbers/booleans/null (DevTools light palette,
  Catppuccin dark), collapsed containers preview their first entries
  inline (`{ key : {…}, count : 42 }`), arrays get a length row, children
  chunk by 500 with "show more". All nodes memoized.
- **Clients** — expandable registry cards: platform icon, colored short
  id, scrubbed URL and bridge warning. Devtools and the extension offer a
  full URL copy. Each launch value can be copied directly. Sensitive fields
  show a mask until individually revealed. The grid stacks at 380px or less.

## Icons

Use the Lucide exports and custom brand/platform icons from
`packages/ui/src/components/icons.tsx`. `UiProvider` sets the defaults
(16px, stroke 1.75). No unicode stand-ins.
