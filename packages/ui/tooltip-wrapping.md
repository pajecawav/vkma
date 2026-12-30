# Tooltip wrapping

Audit of `origin/master` at `0e6005e` (RU and EN). The shared panel, extension and
inspector use [Tooltip](src/components/Tooltip.tsx) directly or through `IconButton`,
`ExternalIconLink`, `CopyButton`, `StatusLine` and `Switch`. Native `title` attributes
and VKUI tooltips do not use this popup.

## Tooltip variants

[Tooltip](src/components/Tooltip.tsx) caps the positioner’s width;
the popup paints the background and controls how the label wraps.
The popup uses `wrap-anywhere` and respects the [available width](https://base-ui.com/react/components/tooltip#positioner)
inside the collision padding. Choose `variant` by content, not by character count.

| Content       | Style                      | Observations                                                                                                                                                                                                           |
| ------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default`     | `text-balance text-center` | The clearest wins are `Clients.copyFullUrl` (RU) and `Clients.remove` (both). No visible change for most one-line hints.                                                                                               |
| `description` | `text-pretty text-left`    | Keep a common reading edge for `TopBar` capture mode, `Timeline` search help, inspector connection and pinning. Balance works well for RU pinning, but separates “через / STUN” and “Regular / expressions” elsewhere. |
| `code`        | `text-left font-mono`      | For all three `Initiator` sites, prefer ordinary breaks over `break-all`. Balancing with `break-all` can break `components` into `compone / nts` even when it fits.                                                    |

## Inventory

Keys from the panel [messages](https://github.com/pajecawav/vkma/blob/0e6005e/packages/ui/src/messages.ts),
including states reached through wrappers. Parentheses mark dynamic text.

| Source                                                                                                    | Hints                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TopBar, LanguageSwitch                                                                                    | `more`, `reconnect`, `lightTheme`, `darkTheme`, `closePanel`, language action, `directHint`, `spyHint`, `scoped(id)`                                       |
| Timeline                                                                                                  | `searchHelp`, `filterClient`, `errors`, `unanswered`, `showIgnored`, `hideIgnored`, `editIgnored`, `resume`, `pause`, `buffered(n)`, `copyLog`, `clearLog` |
| EventRow                                                                                                  | `requestHint`, `responseHint`, `eventHint`, `copyJson`, `ignoreRow(name)`, `editResend`, `openSandbox`                                                     |
| Clients                                                                                                   | `copyUrl`, `copyFullUrl`, `locate`, `remove`                                                                                                               |
| Execute                                                                                                   | `bridgeDocs`, `format`, `copyCode`                                                                                                                         |
| CopyButton, Modal, ResponseComparison                                                                     | `copyError`, `close`, `closeDiff`                                                                                                                          |
| [Extension](https://github.com/pajecawav/vkma/blob/0e6005e/apps/devtools-extension/src/panel/messages.ts) | `openSide`                                                                                                                                                 |
| [Inspector](https://github.com/pajecawav/vkma/blob/0e6005e/apps/inspect/src/panel/messages.ts)            | `directHint` (STUN, distinct from TopBar), `pinTooltip`                                                                                                    |
| Initiator                                                                                                 | Location (`file:line:column`), collapsed and expanded function names (`frame.name`)                                                                        |

## Render check

Chromium 159 on Linux, panel CSS, system sans at 12px, 8px horizontal padding
per side. Isolated popup layout with actual strings, not a positioning test.
At both 320px and 304px caps, 31 of 38 fixed RU labels and 32 of 38 EN labels
fit on one line. The multi-line ones are the five explanations above, `remove`
and (RU only) `copyFullUrl`. Font metrics affect these counts.

For dynamic text, tested eight-character client IDs, buffer counts 1/2/99/500,
sample stack frames and 303 distinct [catalogue](../bridge-schema/schema/events.json)
names (`props` and `receive` keys plus result/failed names). The new `ignoreRow`
for `VKWebAppSetLocation` fits on one line (253px RU, 238px EN including padding).

| Popup cap | `ignoreRow` single line, RU / EN | Names exceeding the content width, ordinary / `anywhere` |
| --------- | -------------------------------- | -------------------------------------------------------- |
| 320px     | 245 / 278                        | 0 / 0                                                    |
| 304px     | 196 / 242                        | 2 / 0                                                    |

304px models a 320px panel with 8px gutters. The overflowing names were
`VKWebAppShowCommunityWidgetPreviewBoxResult` and `VKWebAppShowCommunityWidgetPreviewBoxFailed`.
Breaking the name is a fallback. It does not constrain the positioner itself.

## CSS references

**Line breaks.** [`text-wrap: balance`](https://drafts.csswg.org/css-text-4/#valdef-text-wrap-style-balance)
evens out the space left on each line, preserving the normal line count for up to five lines.
Use it for similarly sized lines. For a left-aligned hint, [`pretty`](https://webkit.org/blog/16547/better-typography-with-text-wrap-pretty/#text-wrap-balance)
can avoid a lone final word while filling more of the box; [the browser chooses the tradeoffs](https://drafts.csswg.org/css-text-4/#valdef-text-wrap-style-pretty).

**Box width.** [Balancing doesn’t resize the box](https://developer.chrome.com/docs/css-ui/css-text-wrap-balance).
[`fit-content`](https://drafts.csswg.org/css-sizing-3/#fit-content-size) clamps the available width
between intrinsic sizes; it doesn’t measure the longest balanced line. Blink’s `max-content-sizing: shrink-to-fit`
is [test-only](https://github.com/chromium/chromium/blob/2f10dae70a35d3af0da1e4028f15c4c69adc925b/third_party/blink/renderer/platform/runtime_enabled_features.json5#L2160-L2163).
The [CSSWG is still deciding the syntax](https://github.com/w3c/csswg-drafts/issues/14551#issuecomment-6525809870).

**Long event names.** Use [`overflow-wrap: anywhere`](https://drafts.csswg.org/css-text-4/#valdef-overflow-wrap-anywhere)
on the popup. It breaks an identifier only when ordinary breaks won’t work, without adding a hyphen.
Unlike `break-word`, `anywhere` counts those emergency breaks when calculating `min-content`.
