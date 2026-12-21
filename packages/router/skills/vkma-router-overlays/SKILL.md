---
name: vkma-router-overlays
description: Add or debug @vkma.dev/router modal routes, nested VKUI sheets, URL masks, runtime props, Alert popouts and dismissal order when overlays overlap.
---

# Modals and popouts

Use a **modal** for a route a user can open by link. Use a **popout** for a
temporary confirmation that belongs to a history entry. Pass only serializable
runtime props; callbacks and React elements cannot travel through history.

Check the app root first. `AppRootShell` provides the hosts. A custom root
needs `<Modals entries={app.modals} />` and `<Popouts entries={app.popouts} />`
from `@vkma.dev/router/preset` once, outside individual panels.

## Linkable panel modal

Merge the declaration into the owning panel's existing options. For example,
the `router` starter's `feed.panel.ts` declares a share sheet on `postPanel`:

```ts
import { modalProps } from "@vkma.dev/router/preset";
import { lazy } from "react";

export const postPanel = feedView.panel(
    "post/$id",
    {
        modals: {
            share: {
                component: lazy(() => import("./share.ui")),
                props: modalProps<{ note?: string }>(),
            },
        },
    },
    () => import("./post.ui"),
);
```

In a component, get `const nav = useNavigator()` from `/preset`. In the
handler call `void nav.showModal(postPanel.modals.share, { params: { id }, props: { note: "Hello" } })`.
Pass `routeMasks: app.routeMasks` to `createRouter` to keep `#/post/7` visible
when opening from the panel. To share the sheet itself use `#/post/7/share`.

```tsx
// share.ui.tsx
import {
    ModalCardSurface,
    useModalProps,
    useNavigator,
    usePanelParams,
} from "@vkma.dev/router/preset";
import { Button } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { postPanel } from "./feed.panel";

export default function SharePost(): ReactElement {
    const { id } = usePanelParams(postPanel);
    const note = useModalProps(postPanel.modals.share)?.note;
    const nav = useNavigator();
    return (
        <ModalCardSurface
            title={`Share post ${id}`}
            description={note ?? "Choose a recipient"}
            actions={<Button onClick={() => nav.hideModal()}>Close</Button>}
        />
    );
}
```

`modalProps<T>()` declares a type, not defaults. A fresh link has no runtime
props. Put required data in the route. The component owns the content and
chrome of `ModalCardSurface` or `ModalPageSurface`; leave `open`, `onClose`
and `onClosed` to the host.

## Nested and global sheets

For a second step that should return to Share, put `modals: { recipients: Recipients }`
inside `share` next to `component`. From Share, open
`nav.showModal(postPanel.modals["share.recipients"], { params: { id } })`.
The dotted handle maps to `#/post/7/share/recipients`. A child pushes a level;
a sibling replaces the current step. The previous sheet exits before the next
appears. Use `nav.hideModal()` for custom close controls so a first-entry
deep link without reconstructed history falls back to the panel.

For an app-wide sheet, export `const settingsModal = defineGlobalModal("settings", { component: Settings })`,
register the definition under the same `settings` key in `createApp({ modals, views })`
and call `nav.showGlobalModal(settingsModal)`. Test a direct `?modal=settings`
in the router's search as well as opening from the UI.

## Popout

Register `popouts: { confirm: ConfirmPost }` on `postPanel`. A component
signature such as `ConfirmPost({ id, onClose }: { id: string; onClose: () => void }): ReactElement`
lets `nav.showPopout(postPanel.popouts.confirm, { id })` infer the caller's
props. The router injects `onClose`. For VKUI 8 `Alert`, pass it as `onClosed`
so the exit animation finishes before removal. Use `definePopout("confirm", ConfirmPost)`
for an app-wide definition and register it in `createApp` under that key.
Keep local and global IDs distinct.

## Verify the stack

- Typecheck the consumer. Compare a masked UI open with a fresh link: same
  post, default note on the fresh link. Check that an exiting sheet keeps its note.
- Open the nested URL with default history restoration. Back should reveal
  Share, then the post. Switching between top-level siblings should skip the old sheet.
- Cover a modal with a popout. Sheet dismissal is blocked; Back or
  `nav.hidePopout()` should remove only the popout and preserve the sheet's props.

## References

- [Modals and popouts](https://vkma.dev/en/router/modals-and-popouts.md) — compare declarations, surface props and the order of closing overlapping layers.
- [Router history](https://vkma.dev/en/router/history.md) — trace how the visible address reaches the VK host.
