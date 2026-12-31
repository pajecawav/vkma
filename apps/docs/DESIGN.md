---
name: "@vkma.dev/docs"
description: A paper-white reference where a hairline header and one centred island of navigation, column and contents frame a calm reading column; VK blue appears only where it means something.
colors:
    page: "#ffffff / dark: #17181c"
    subtle: "#fafafa / dark: #1e1f24"
    ink: "#141417 / dark: #ededf0"
    muted: "#55555e / dark: #a3a3ad"
    faint: "#6f6f7b / dark: #8b8b96"
    hairline: "rgba(20,20,23,.10) / dark: rgba(237,237,240,.10)"
    accent: "#0077ff — markers and fills; text #005ff8 light / #71aaff dark"
    code: "#f7f7f8 / dark: #1c1d23"
typography:
    text: "Inter Variable (wght + opsz, Fontsource) — UI 14, secondary 13, meta 12, body 16/1.7 at 62ch, h1 36/600/−0.028em, h2 21/600"
    data: "Geist Mono Variable — code 13.5/1.7, inline code .875em"
rounded:
    control: "6–8px"
    code: "8px"
layout:
    island: "216 + 36 + 720 + 56 + 232 = 1260px, centred; the header content aligns to it"
    header: "56px, hairline bottom, 92% page colour + blur, sticky"
    breakpoints: "1340px contents fold away; 1024px navigation moves to a drawer; 899px compact header"
---

# Design System: @vkma.dev/docs

## Overview

**Creative North Star: "The Quiet Sheet"**

The documentation is a sheet of paper with rules, not boxes. Everything the
reader came for sits in one centred island — navigation, column, contents —
under a single hairline header. The frame is drawn with 1px rules; colour enters
only when it carries meaning: the page you are on, the section you are reading,
the tab you chose, a link. The reader is a developer with a task; the page's job
is to get out of the way of the answer.

## Key Characteristics

- One accent (VK blue) for state: the current page, the active contents entry,
  the active package-manager tab, links, focus rings. Never decoration.
- Hairlines over boxes: the header, the article head, tables, the package index
  and the contents rail are all 1px rules.
- Measure: prose at 62 characters; code and tables take the full 720px column.
- Monospace is for data — code and keyboard keys. Everything a reader navigates
  by is set in Inter.
- Light and dark are both composed. The theme follows the system by default, is
  set before the first paint and is remembered per browser.
- The fonts are preloaded and never swapped in after the first paint
  (`font-display: optional`); a metric-matched fallback stands in on a cold,
  slow load, so the text never jumps.
- What the reader chose is there at the first paint: the navigation groups and
  the package-manager tab take their remembered state from a blocking script
  right behind their markup, never from the page script — a deferred module is
  a frame late, and the page would be drawn twice.
- Nothing moves once the page is on screen. The sticky columns start where
  they stick (a sticky box may only move inside its row, and the article is
  short while the page streams in), the scrollbar's room is kept before there
  is a scrollbar, and the first contents entry is marked before the script
  runs.
- No entrance animation. Motion answers actions only: the drawer slides, a
  copied button turns into a check, the contents marker follows the scroll.
- Without JS the document is complete: every code variant is visible, the
  navigation is native `<details>`, the contents are plain anchors.

## Frame

- **Header** — the wordmark (Diamond-V tile and `vkma.dev`) on the left; the
  search field, language, theme and GitHub on the right. Its content aligns to
  the island: the wordmark sits over the navigation text, the controls end over
  the contents.
- **Navigation** — links to the start page and guides, then one group per
  package. The package name in Inter 600 links to its overview. A separate
  chevron at the row end opens and closes the list without navigating; it
  points right when closed and down when open. The link and chevron have
  separate hover and focus states. The pages inside are indented under the
  name in Inter 400 and a muted ink. An open group hangs its pages on a
  hairline rail that lines up with the package name's text, like the contents
  rail. The current page is named in accent on a translucent accent field,
  the way Nitro marks it, on the start page and inside a group alike. What a
  reader opens or folds follows them across the pages of the tab. The current
  page's group is open on arrival. Following the package link reopens a
  folded group; reloading respects a manual fold. The island and the drawer
  share the same open groups. The column is no taller than the
  window under the header: a tree that outgrows it scrolls inside the column,
  the wheel passes on to the page past either end, and the scroll offset is
  restored from the first paint. With no saved offset, the current page is
  brought into view. A scrollbar takes the gap before the article,
  never the rows. The first row begins on the line of the article's title, and
  so does the contents title: the three columns share one air under the
  header.
- **Contents** — `На этой странице` as a quiet rail: every entry hangs on a
  shared 1px vertical rule; the entry in view turns to ink and its segment to
  accent. Under 1340px it folds into a `<details>` under the article head.
- **Article head** — the h1, a metadata row, a hairline. “Открыть Markdown”
  opens the source in a new tab. It sits opposite the breadcrumbs, starts
  flush left when they are absent and wraps as a unit above the mobile contents.
  The frontmatter `description` is not
  drawn here: it is the search snippet, the link preview and the `llms.txt`
  line, and the opening paragraph already says it. On the start page the h1 is
  44px.
- **Paginator** — a hairline, then previous and next with a 12px direction label
  and the page's sidebar name.
- **Article footer** — quiet links to the current language's `llms.txt`
  index and `llms-full.txt` dump follow the paginator or the prose on pages
  without neighbours. On phones each link has its own line.
- **Small screens** — under 1024px the navigation moves into a left drawer
  (`<dialog>`) that opens on the current page; under 899px the header compacts
  the search field into its icon.
- **Print** — the article alone, full width, in light ink whatever the screen
  theme says; external links print their URL.

## Code

A block is a figure with a 1px rule and an 8px radius on the code ground. Its
header carries either a file (a type tile, a dimmed directory, the file name) or
a package-manager tab row whose active tab is attached to the code below it;
the copy button is the header's last item. Plain blocks have no header — the
copy button sits on the block itself, appears on hover and never overlaps the
first line; it stays in the corner while the code scrolls. A body wider than
the block fades out on the side there is more on, and the scroll ends with
the same 16px of air it starts with. Syntax keeps to one calm
palette in both themes: keywords and constants in accent blue, strings in green,
types and functions in violet, punctuation grey, comments grey italic; comments
and punctuation stay at or above 4.5:1 on the code ground.

Inline code is a chip: it moves to the next line whole and breaks only when it
is wider than its container; in a table the column gives way instead and the
wrapper scrolls sideways.

## Icons

An authored set with one stroke weight (1.75), round caps, a 24-box drawn at
16px: search, sun, moon, chevron, copy, check, menu, close, arrows,
anchor. No unicode stand-ins.
