---
title: "Modals and popouts"
description: "Declare overlays, pass parameters, close them and control history behavior."
sidebar:
    order: 3
    label: "Modals and popouts"
---

Use a modal for a screen that should open from a link. Use a popout for a temporary dialog, such as an `Alert` confirmation.

Modals have routes, but opening one from the app can leave the visible URL at the panel. A popout exists only in browser history and has no separate deep link.

## Declaration

Add modals to the panel options, for example in the `plansView` declaration file:

```tsx
import { modalProps } from "@vkma.dev/router/preset";
import { lazy } from "react";
import { DeleteMeetingPopout } from "./delete.ui";

export const meetingPanel = plansView.panel(
    "meeting/$id",
    {
        modals: {
            edit: lazy(() => import("./edit.ui")),
            share: {
                component: lazy(() => import("./share.ui")),
                props: modalProps<{ note?: string }>(),
            },
            attendees: {
                component: lazy(() => import("./attendees.ui")),
                modals: { invite: lazy(() => import("./invite.ui")) }, // nested
            },
        },
        popouts: { delete: DeleteMeetingPopout },
    },
    () => import("./meeting.ui"),
);
```

A nested `modals` object adds another level of modals. `modalProps` describes the data type you can pass when opening one. It does not set default values.

Pass `routeMasks` into the router, or opening a modal puts its own path in the address bar:

```ts
export const router = createRouter({
    routeTree: app.routeTree,
    routeMasks: app.routeMasks, // masks: the URL stays at the panel
    // …
});
```

## The modal component

Use `ModalPageSurface` or `ModalCardSurface` in the component file. They connect closing and animation to the router:

```tsx
// src/panels/plans/share.ui.tsx
import { ModalCardSurface, useModalProps, useNavigator } from "@vkma.dev/router/preset";
import { Button } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { meetingPanel } from "./plans.panel";

export default function ShareMeetingCard(): ReactElement {
    const { note } = useModalProps(meetingPanel.modals.share) ?? {};
    const navigator = useNavigator();

    return (
        <ModalCardSurface
            title="Share the meeting"
            description={note ?? "Pick a recipient"}
            actions={<Button onClick={() => navigator.hideModal()}>Close</Button>}
        />
    );
}
```

Set the header, size and appearance through the chosen component's props. Use `usePanelParams(meetingPanel)` to read the owning panel's parameters inside a modal.

## Opening and props

```tsx
const navigator = useNavigator();

void navigator.showModal(meetingPanel.modals.share, {
    params: { id: "1" },
    props: { note: "Pick a recipient" },
});
navigator.hideModal();
```

Pass data that structured clone can store as `props`. Functions and React elements are not supported. Read the data with `useModalProps`. It survives history navigation but is not included in a copied link. A departing modal retains its own props until its closing animation finishes.

A global modal is available from any panel. Declare it separately:

```tsx
// src/overlays.tsx
import { defineGlobalModal, ModalPageSurface } from "@vkma.dev/router/preset";
import type { ReactElement } from "react";

function SettingsModal(): ReactElement {
    return <ModalPageSurface>Settings</ModalPageSurface>;
}

export const settingsModal = defineGlobalModal("settings", { component: SettingsModal });
```

Add `settingsModal` through `createApp({ views: [plansView], modals: { settings: settingsModal } })` and open it with `navigator.showGlobalModal(settingsModal)`. Use `?modal=settings` to open it from a link.

`hideModal()` goes back one history level: from a nested modal to its parent, or from a regular modal to the panel. If a deep link opened the modal at the first history entry without reconstructed history, the router replaces that entry with the panel. If a popout is above the modal, close the popout first.

## Order of opening and closing

| Transition                          | What back does                                             |
| ----------------------------------- | ---------------------------------------------------------- |
| Between sibling modals of one panel | Return to the panel, since the previous modal was replaced |
| From a parent modal to a nested one | Return to the parent modal                                 |

The new modal opens after the previous one closes. Do not manage `open`, `onClose` or `onClosed` on `ModalPageSurface` or `ModalCardSurface` yourself.

## Popouts

Declare a popout component in the panel's or app's `popouts`. The example above provides the typed reference `meetingPanel.popouts.delete`:

```tsx
navigator.showPopout(meetingPanel.popouts.delete, { id: "1" });
navigator.hidePopout();
```

The router passes an `onClose` function to remove the popout. In VKUI 8's `Alert`, pass it as `onClosed` to wait for the closing animation:

```tsx
// src/panels/plans/delete.ui.tsx
import { Alert } from "@vkontakte/vkui";
import type { ReactElement } from "react";

export function DeleteMeetingPopout({
    id,
    onClose,
}: {
    id: string;
    onClose: () => void;
}): ReactElement {
    return (
        <Alert
            title={`Meeting ${id}`}
            onClosed={onClose}
            actions={[{ title: "Cancel", mode: "cancel" }]}
        />
    );
}
```

Back closes the popout. Props must be serializable. Use different names for panel and app popouts to avoid collisions.

When starting at the first history entry, enabled inflate restores the same screen without the popout underneath it. The first back then closes only the popout, even on the first panel. If a modal is underneath, its props and address are preserved; subsequent back follows the normal modal chain. Existing navigation history is unchanged. `createApp({ inflate: false })` disables this restoration too.

URL modes and host sync are covered in [history](/en/router/history/).
