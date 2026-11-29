---
"@vkma.dev/bridge": minor
---

tap: `onSend`/`onEvent` deliver only what happens after the subscription (no more first-subscriber replay); the journal keeps the last 500 events and `tap.drain()` returns them at any time, so several observers on one page (devtools, extension) all catch up
