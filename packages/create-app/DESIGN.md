---
name: Game preset
description: A ten-second clicker with a faceted diamond inside a stopwatch dial.
colors:
    sapphire: "#0977ff"
    timer: "#145dc3"
    track: "#cee1fa"
    ticks: "#99bee9"
    trophy: "#ffb520"
    navy: "#102b55"
    ice: "#eef7ff"
    dial: "#fff"
typography:
    score:
        fontSize: "clamp(4rem, 14vh, 6rem)"
        fontWeight: 800
        lineHeight: 1
        letterSpacing: "-0.025em"
    timer:
        fontFamily: 'ui-rounded, "Avenir Next", system-ui, sans-serif'
        fontSize: "24px"
        fontWeight: 700
    cue:
        fontFamily: 'ui-rounded, "Avenir Next", system-ui, sans-serif'
        fontSize: "clamp(18px, 5vw, 24px)"
        fontWeight: 700
        lineHeight: 1.25
    record:
        fontFamily: 'ui-rounded, "Avenir Next", system-ui, sans-serif'
        fontSize: "18px"
        fontWeight: 700
rounded:
    circle: "50%"
spacing:
    trophy-gap: "8px"
    landscape-gap: "10px"
    stack-gap: "clamp(14px, 4vh, 36px)"
components:
    target:
        backgroundColor: "{colors.dial}"
        textColor: "{colors.sapphire}"
        rounded: "{rounded.circle}"
        size: "min(78vw, 42vh, 330px)"
        padding: "0"
    score:
        textColor: "{colors.navy}"
        typography: "{typography.score}"
    timer:
        textColor: "{colors.timer}"
        typography: "{typography.timer}"
    record:
        textColor: "{colors.navy}"
        typography: "{typography.record}"
    cue:
        textColor: "{colors.navy}"
        typography: "{typography.cue}"
---

# Design System: Game preset

## Overview

**Creative North Star: "The Diamond Stopwatch"**

The diamond is both the start button and the playing surface. The dial counts
down around the player's thumb while the score stays visible above it.

**Key Characteristics:**

- A stationary target with a moving time ring.
- Tabular numerals on ice blue.

## Colors

The sapphire arc recedes over a pale track. Darker blue marks seconds, and navy
keeps the score and cues legible against the ice blue field.

**The Trophy Rule.** Reserve gold for the personal best.

## Typography

Paint a thin stroke (0.045em) behind the score’s fill. Use tabular figures for
the score, record and tenths of a second so changing digits keep their width.

## Layout

Center the record, score, timer, dial and cue in one column. Reserve two lines
for changing instructions. In landscape up to 540px high, move the dial to the
right of the readouts and let the cue wrap at 16px.

## Elevation & Depth

Blue facets and two white highlights give the gem depth. The dial sits flat
against the field. Only the rising `+1` gets a soft white text shadow.

## Shapes

Fit the four-point vkma.dev diamond inside a white circle. Leave the 60 tick
marks and round ends of the time arc clear of the gem.

## Components

Keep the dial stationary on press. Compress only the gem to 94% and show a
brief rising `+1` per tap. With reduced motion, keep immediate press and
score feedback and skip the floating points. A navy outline marks keyboard focus.
