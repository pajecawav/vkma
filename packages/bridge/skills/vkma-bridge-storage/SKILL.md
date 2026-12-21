---
name: vkma-bridge-storage
description: Save or recover game progress, records and preferences with VKWebAppStorageGet and VKWebAppStorageSet in @vkma.dev/bridge. Diagnose lost saves, late reads and standalone localStorage fallbacks.
---

# Persist state with VK Storage

Trace one value from startup through the change that saves it and the
next launch. Identify the existing key, serialized format, backend and
account. Keep the key stable across releases. In the `game` starter,
`src/storage.ts` owns `diamond_best` and Init; `src/main.ts` owns the
in-memory best and the first-read gate.

## Read before replacing

Reuse the app's initialization. In VK, finish `VKWebAppInit` before
requesting storage. In a standalone browser, use a separate local store
if the app supports one. A VK failure must stay visible as an unsynced
state: switching to local storage on error can make a save appear to
succeed on one device and disappear on another.

For a non-negative integer high score, after initialization:

```ts
import bridge from "@vkma.dev/bridge";

const key = "diamond_best";
const options = { timeout: 4000 };

export async function readBest() {
    const raw = bridge.isStandalone()
        ? localStorage.getItem(key)
        : (await bridge.send("VKWebAppStorageGet", { keys: [key] }, options)).keys.find(
              item => item.key === key,
          )?.value;
    if (raw === null || raw === "") return 0;
    if (raw === undefined || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
        throw new Error("Missing or invalid score in storage response");
    }
    return Number(raw);
}

export async function writeBest(score: number) {
    if (!Number.isSafeInteger(score) || score < 0) throw new RangeError("Invalid score");
    const value = String(score);
    if (bridge.isStandalone()) {
        localStorage.setItem(key, value);
        return;
    }
    await bridge.send("VKWebAppStorageSet", { key, value }, options);
}
```

`StorageGet` takes a list and returns key/value pairs. Distinguish an
empty value from a failed read or an unexpected response. For structured
progress, check the serialized length before writing: VK can truncate
long values. Validate decoded fields and format version before migrating;
keep unreadable saves intact. Sending `value: ""` **deletes the key**.
Use `"0"` for a zero score.

## Resolve races at the caller

1. Keep writes disabled until a successful read. Let the player play while
   it is pending. On failure retain the session record and offer a retry.
2. Merge a late read with `Math.max(sessionBest, storedBest)` for records
   only. Save the merged result if it beats the stored value. For settings
   or checkpoints define which edit wins instead of comparing numbers.
3. Serialize writes per key and coalesce pending updates. Mark a value
   synced only after its write succeeds. A timeout leaves the outcome
   unknown; re-read before overwriting. A local queue cannot coordinate
   simultaneous writers on two devices.

Verify a fresh save and reopen with the same VK account. Check that the
write and subsequent read use the same key. Delay the initial read past
a round, try both a higher and lower stored score, then reject the read:
no write should follow that rejection. Test a failed write and a standalone
reload separately. Report which checks used a real VK host.

## References

Check the relevant VK page directly or through VK Dev MCP:

- [VKWebAppStorageGet](https://dev.vk.ru/ru/bridge/VKWebAppStorageGet) — requested keys, returned pairs and read failures.
- [VKWebAppStorageSet](https://dev.vk.ru/ru/bridge/VKWebAppStorageSet) — key format, value limits, deletion, quotas and write errors.
- [VKWebAppStorageGetKeys](https://dev.vk.ru/ru/bridge/VKWebAppStorageGetKeys) — page through stored names with `count` and `offset` when investigating a key mismatch.
- [Background mode](https://dev.vk.ru/ru/development/frontend/background-mode) — VK can suspend Bridge calls. Save at checkpoints rather than relying on a final write after hide.
