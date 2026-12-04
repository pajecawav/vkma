# Design: @vkma.dev/router

VK Mini Apps router built on top of TanStack Router. Successor to
`@vkontakte/vk-mini-apps-router`: **feature parity, not API parity** — a
migration guide ships instead of drop-in compatibility.

**Status: v0.1 implemented.** The original end-to-end validation used the
former `packages/router/playground` spike app, removed after the playgrounds
were consolidated. The current permanent manual-e2e target is
`playground/`, a VKUI task-list app that consumes the built package rather than
copies of it. See "Spikes" for the validation history and "Implementation
notes" for the hard-won invariants; `AGENTS.md` distills them for agents.

## Product frame

| Decision          | Choice                                                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layers            | Two-layer: a thin additive layer over TanStack Router (public, TanStack stays the single source of truth) + an optional batteries-included preset facade                                    |
| Parity            | Feature parity with the old router; new idiomatic API; migration guide                                                                                                                      |
| VKUI coupling     | Core is VKUI-agnostic; the VKUI integration lives in an isolated layer                                                                                                                      |
| Frameworks        | Agnostic core + React adapter (React 18/19); non-React adapters are a non-goal                                                                                                              |
| Package           | Single package `@vkma.dev/router` in this monorepo, subpath exports: `.` (core), `/react`, `/vkui`, `/preset`                                                                               |
| Bridge            | Structural minimum `{ send, subscribe }` — type-compatible with both `@vkontakte/vk-bridge` and `@vkma.dev/bridge`; no hard dependency on either                                            |
| TanStack          | Peer dependency; primitives (`createRouter`, `createRootRoute`, `createRoute`, `Link`, `useNavigate`, …) are re-exported so users import from one place                                     |
| Deep links        | Mandatory in v1: the URL restores the full navigation state (including modals); shareable links survive reload                                                                              |
| TanStack features | Loaders, `beforeLoad`, pending components, typed search schemas and route-level `lazy` must work through every layer — our API is strictly additive, never wrapping or hiding route options |

## URL & history

- **Custom VK history** built on TanStack's public `createHistory` factory
  (`createBrowserHistory` with swapped `parseLocation`/`createHref`), two
  modes (default `"hash"`):
    - `"hash"` — the hash IS the location (`#/item/7`), old
      `createHashRouter` parity.
    - `"hash-param"` — the location rides in one hash query param
      (`#?path=%2Fitem%2F7`); foreign hash params (launch params, UTM) are
      preserved next to it and never leak into the router's search; the real
      `location.search` is never touched. (Old `createHashParamRouter`
      parity — and the reason the history is custom: TanStack's stock hash
      history merges the real `location.search` into router search.)
    - Deep links written by the other mode resolve too (legacy tolerance on
      read; writes always use the active mode's canonical format).
- **Host sync**: on every location change send
  `VKWebAppSetLocation { location, replace_state: true }`; incoming
  `VKWebAppChangeFragment` / `VKWebAppLocationChanged` navigate the router
  (with loop protection). A manual hash edit by the user counts as a new
  history entry (fresh key via replace, like the old router's factories).
- **Browser mode** is an escape hatch for standalone (non-VK-hosted) web
  (TanStack's default history).
- **Inflate** (synthetic history after a deep link): v1, parent chain
  auto-derived from the route tree (no manual `hierarchy` config like the
  old router), replayed as a navigation transaction.
- **Two separate gestures**: the native host gesture EXITS the mini app:
  enabled at history index 0, disabled deeper. `createSwipeBackManager`
  defaults to `appType: "standard"` (SetSwipeSettings only);
  `"internal"` uses Enable/DisableSwipeBack only. `enabled: false` is a hard
  opt-out and `manager.setOverride(boolean | null)` overrides native exit.
  VKUI owns in-app panel swipes: `useEnableSwipeBack(enabled, panelRef)`
  gates `VkView.onSwipeBackStart`, independently of any native manager.
  An active `false` wins over other hook requests; `true` never invents a
  missing previous panel.
- Bridge facts: `VKWebAppGoBack` does not exist — back is always the local
  iframe/webview history; there is no `flushScopeBack` either.

## VKUI layer (`/vkui`)

- **Route tree convention**: story (Epic tab) and view are pathless layout
  routes; a panel is a path child of its view; a modal is a masked child
  route. The preset generates exactly this shape.
- **Nav key convention**: `<VkView>`'s VKUI nav id defaults to the story
  key — the view key the app author wrote in `defineView("feed")` —
  derived from the view route id (`/view:feed`). Epic/Root match children
  by getNavId over the ELEMENT props, so Epic shells must pass
  `nav={storyKeyOf(view.id)}` explicitly (the internal default serves
  standalone single-view shells, one level below Epic's inspection).
- **Static children rendering**: `<View>` renders its panel routes as
  always-mounted JSX children and feeds VKUI's `activePanel` from the
  matched route — VKUI hides the inactive panels itself and animates
  transitions (it infers direction from children order in JSX, not from an
  external flag). A plain `Outlet` would break VKUI animations.
- **`panelsHistory`** (for VKUI's iOS swipe-back): entries back from the
  current position until the view changes, overlay entries excluded — same
  formula as the old router's `ViewHistory.panelsHistory`.
- **Physical history indexes** come from `router.history.location.state`,
  including masked entries: the logical `router.state.location.state` may
  have a missing or stale `__TSR_index`. The mirror keeps physical slots,
  collapses repeated panel coordinates for VKUI, and swipes with `go(delta)`
  to the panel being previewed (skipping overlays and same-panel params).
  Entry keys distinguish forward traversals (retain intervening coordinates)
  from fresh pushes (truncate the forward branch). Overlay-only slots never
  become a panel swipe destination.
  Replay/overlay operations also use the stored canonical masked href:
  the pinned TanStack reparses masked hash fields without their leading `#`.
  This protects our operations; it does not patch upstream's logical state.
  Persistent custom shells observe foreign coordinates too. Per-hook
  router-scoped `onResolved` subscriptions record every idle commit even
  when React batches multiple navigations; no global active-router singleton.
- **Index panels** always use a pathless `id: "index"` wrapper with a real
  `path: "/"` leaf. The panel handle is `/view:<key>/index`; the leaf id
  `/view:<key>/index/` is only a matching detail. Modals are siblings of
  the leaf under the wrapper, keeping the panel's loader/search/context
  matched. Index leaves cannot own modal path children, while a bare
  pathless wrapper can fail to match `/` in multi-view apps even without
  modals (`_notFound: true` despite `"success"` statuses). Root matching
  tests check that flag and mounted default/Epic shells, including a return
  to `/` after cold modal-chain replay. URLs stay unchanged; the old index
  handle `/view:<key>/` is intentionally replaced by the wrapper id.
- **Errors in static panels** resolve a boundary from the FAILED route
  upwards (panel → view → root → router-default for a panel failure;
  view failures cannot be caught by a child panel). Match errors suppress ordinary content; a CatchBoundary also
  catches render errors and resets on navigation or loader invalidation.
  Render-time `notFound()` is rethrown before ordinary error fallbacks or
  `onCatch`, leaving it to TanStack's enclosing not-found boundary.
  The preset's explicit root notFoundComponent forwards to the configured
  router default (or VKUI NotFound), ensuring that boundary exists for
  render-time throws as well as loader not-found results.
- **Bare names from the subpath**: `import { App, View, Panel, ModalPage }
  from '@vkma.dev/router/vkui'` — the subpath isolates the namespace; alias
  in files that also import VKUI directly.
- **Own data hooks (spike-1 requirement)**: panels must read route data
  through `/vkui` hooks (`usePanelParams`, `usePanelSearch`, …) built as
  `shouldThrow: false` + retain-last-value — raw TanStack data hooks crash
  in a departing panel during the back animation (see spike 1 verdict).
- VKUI 8 facts that constrain us: `View`/`Root`/`Epic` are not deprecated;
  the `history` prop is only used for iOS swipe-back (`slice(-2)[0]`);
  `onTransition` is the completion signal; `ModalRoot` is deprecated
  (removed in v10) and `useModalManager` is imperative with its own
  internal history. The recommended hook still uses `ModalRoot` internally
  as VKUI 8's shared-overlay engine. Our host isolates that primitive while
  retaining its own route history and sequential sheet choreography.

## Overlays

- **Modals are routes** (+ route masking, a documented TanStack pattern):
  back closes for free, deep links work.
    - Local modals: SIBLING child routes of a panel (chain steps are
      siblings; recursive declarations may also nest modal routes, keeping
      the parent route matched without keeping its sheet open). URL-
      masked back to the owning panel via declarative `routeMasks`
      (`app.routeMasks` → `createRouter`): the address stays at the panel
      while any level is open, the raw modal path still deep-links
      (parsing is never masked) and the mask survives reload
      (`history.state.__tempLocation`).
- Global modals: rendered by the host from `?modal=<id>` on any panel
  (deep-linkable; the imperative open carries its own `mask` so the
  URL stays at the panel).
    - Resolution local → global; the same `id` declared in both places is a
      dev-time error.
    - **Sequential choreography**: when the matched modal changes, the host
      closes the displayed sheet (`open={false}` + keepMounted) and opens
      the new one only after the exit completes. This applies equally to
      sibling, nested and back-to-parent transitions — exactly one sheet
      has `open={true}` at any moment. Back still unwinds one history level;
      the parent reopens only after the child's exit. Exit completion is
      EVENT-DRIVEN on the surface's `onClosed`
      (VKUI's useCSSTransition backs it with a computed-duration fallback —
      more accurate than any host constant); the host keeps only a watchdog
      for the unmount-mid-exit case, and re-targeting the displayed modal
      while it exits CANCELS the exit (VKUI reverses the transition
      mid-flight). Modal→modal navigation REPLACES the history entry
      (old-router parity: back returns to the panel).
    - **One shared VKUI overlay**: standalone ModalPage/ModalCard instances
      each animate their own overlay, which makes the backdrop fade out and
      in between sequential sheets. `useModalManager` avoids that through
      `ModalRoot`; our host uses the same primitive. `activeModal` follows
      the latest target while the target sheet waits unmounted, keeping the
      shared overlay visible without opening two sheets. This also preserves
      VKUI's shared-backdrop ref for bottom-sheet gestures.
    - **The entry component owns its surface**: the host binds
      nav/open/close choreography through context, and the component
      renders a `ModalPageSurface` or `ModalCardSurface` root with every
      other prop (header, card chrome, size) as ordinary runtime props —
      no static chrome in the registry (registry-declared chrome was tried
      and rejected: modal content is contextual, not declarative).
- **Popouts** (Alert/ActionSheet/ScreenSpinner) are transient overlays, not
  routes: `history.state` holds `{ popout: id, props }`; back closes them.
  Components are declared per-panel and/or globally (same resolution and
  collision rules as modals). No React elements in history state.
- **Props channels** for overlays:
    1. URL — path params + search params (typed by builders, resolved by
       loaders); the shareable channel.
    2. `location.state` — transient serializable props; survives back/forward
       within the session, never shared. Modals: `showModal({ props })` /
       `showGlobalModal(id, { props })` stash them under the `vkma:modal`
       state key; `useModalProps()` reads an entry-scoped snapshot. Only the
       settled active target receives new props; departing and still-matched
       ancestor sheets retain theirs, including when prop shapes differ.
    3. Callbacks cannot be serialized: `onClose` is injected by the router
       (→ router-aware back / first-entry panel fallback / hidePopout);
       sheet close requests are ignored while a popout is above them;
       business callbacks become navigation or store
       subscriptions.
- Popout props are typed from the declared component (2026-11-13
  implementation, see "Type safety"): `popouts: { 'delete-confirm':
  ConfirmDelete }` ⇒ `panel.popouts['delete-confirm']` is a typed handle
  and `showPopout(handle, { itemId })` type-checks against the
  component's own props (minus the injected `onClose`).

## Preset facade (`/preset`)

- **`defineView(view, options?)`** declares a view hub — the one place the
  view key is written; its `panel()` method is a view-scoped `definePanel`
  that registers definitions in call order. `createApp` takes the hubs as a
  flat array (`views: [feedView, ...]`). See the AGENTS invariants for the
  acyclicity rules.
- **Typed builders** (`createApp`, `createView`, `createPanel`,
  `createModal`, popout declarations) that generate the TanStack route tree.
  Every node accepts raw TanStack options (`loader`, `beforeLoad`,
  `validateSearch`, `lazy`, …) passed through untouched, and exposes the
  underlying route as an escape hatch. Typed Page objects power navigation
  (`push(PanelPage, { params })`).
- **Auto-shell**: `<App>` renders Epic/Root/View/modals/popouts from the
  config with slots for customization; headless `/vkui` components remain
  available for custom shells.
- **Inflate defaults**: `createApp({ inflate: false })` applies to both
  `AppRootShell` and `useInflate`; an explicit component/hook argument wins.
  Replay preserves target user state and masks, regenerates TanStack entry
  metadata, and stops after unmount or superseding user navigation.
  A cold restored popout synthesizes its exact underlying screen without
  the popout before restoring it: first back only closes the popout. Under a
  modal this retains that modal's props/search/hash/mask, then back follows
  the normal modal chain. This applies even to the first panel; warm history
  and disabled inflate are untouched. Cancellation compares the incoming
  event's own canonical snapshot, never the mutable current physical entry.
- **`useActiveStory(app)`** (extracted 2026-10-29): the active story key for
  custom Epic/Root shells — the owning view of the deepest match (a modal
  child route resolves to its panel's view), `null` on a notFound
  navigation (the shell shows the NotFound screen; a story fallback would
  spin forever on an unloaded lazy chunk). `AppRootShell` resolves its
  active view through the same shared helper (`owningViewIdOf`), so the
  package — not every shell — owns the TanStack notFound-match sniffing.
- **`createVkLink(Comp)`**: turn ANY component (VKUI `CellButton`, your own
  button) into a router link with the typed Page-object targets
  `navigator.push` accepts, plus route preloading on hover/focus/touchstart
  (`preload="intent"` by default — TanStack `useLinkProps` under the hood).
  A loaded panel component is never replaced by a spinner; the pending
  fallback shows only after a 200ms grace delay — and the grace window
  itself paints a bare `<PanelHeader />` stub (every panel starts with its
  own header, so the stub holds the layout slot; an empty panel reads as
  broken). The canonical pending screen ships as
  `DefaultPanelPendingComponent` (header stub + large `PanelSpinner`),
  exported from `/vkui` and `/preset` — pass it as a panel's
  `pendingComponent` to opt out of the grace delay.
- **Parity navigator**: `useNavigator()` → `{ push, replace, back,
  backToFirst, showModal, hideModal, showPopout, hidePopout }` on top of
  TanStack `navigate`/history; the router instance stays reachable. A
  typed page object (the panel definition or handle) is accepted in place
  of `to` — `push(panelDef, params)` — with the params type flowing from
  the definition's phantom. The overlay methods have typed handle
  overloads (see "Type safety"); the loose string forms stay as
  fallbacks.

## Type safety (audit 2026-11-13)

A probe of eleven deliberately broken navigation calls in the playground
caught exactly one compile error (`push(meetingPanel, {})` — missing
param). The findings and the decisions:

- **Typed**: the panel phantom handles — `push/replace(panelDef,
  params)`, `usePanelParams/Search/LoaderData(handle)`, and required
  `params` on `createVkLink` targets (fixed 2026-11-13: `params` was
  optional on links, so a `$param` page linked without params compiled
  and broke at runtime).
- **The route tree is `AnyRoute` by construction** — a recorded
  decision, not an accident to "fix" locally: `createApp` builds routes
  in runtime loops over `Object.entries`, so every `createRoute` call
  site gets one widened type; a typed tree needs per-entry static types
  (user-unrolled builder chains — rejected, the hub ergonomics exist to
  avoid that) or codegen — the problem TanStack's own file-based
  `routeTree.gen.ts` generator exists to solve. Consequence: `declare
  module Register` registers an erased tree, so raw TanStack
  `to`/`params`/`search` typing (`navigate`, `Link`, `useLinkProps`)
  is INERT in builder apps — nonexistent routes, missing params and bad
  search all compile. Decision: v0.x stays loose on the TanStack
  primitives; the typed surface is the preset's handles + navigator
  sugar, and the loose string/`NavigateOptions` forms remain the escape
  hatch everywhere. A typed tree via a codegen step is an open v2
  question (see Open questions).
- **Overlays are definition-typed** (2026-11-13, closing the gap
  between the popout promise above and the code — every overlay channel
  was `string` ids + `unknown` props):
    - A modal declaration carries its props as a phantom (`props: {} as
      ShareProps` — inert at runtime); the panel definition exposes
      FLATTENED typed handles — `panel.modals.share`,
      `panel.modals['owner.invite']` for nested chains — with the panel's
      path params and the declaration's props in the phantom.
    - `showModal(handle, { params, props })`, `showGlobalModal(handle,
      { props })`, `showPopout(handle, props)` and `useModalProps(handle)`
      type-check against the handle's phantom; the loose string forms
      stay as fallbacks.
    - Global modals and popouts are declared as definitions OUTSIDE the
      app (`defineGlobalModal('settings', { component, props })`,
      `definePopout(ResetPopout)`) — mirrors `defineView` hubs: the id is
      written once where the overlay lives, `createApp` nests it and
      mismatches are dev-time console errors. This keeps overlay modules
      (imported by the app) from importing the app back.
    - Popout props infer from the component's own signature (the declared
      component IS the props declaration); modal props cannot — the entry
      component renders from context and `useModalProps`, so nothing
      React-props-shaped to infer from: the phantom carrier is explicit.
    - Props phantoms are declared DECOUPLED from chunk component types:
      a component type riding the definition's phantom re-opens the
      TS7022 inference cycle the definition boundary exists to break (a
      modal chunk imports its panel's hub for the handle). Popout
      components imported into a hub must carry annotated signatures if
      their module imports the hub back (same rule as UI chunks).

## v1 scope

- **Environment matrix**: web (vk.ru iframe), mobile webviews (iOS,
  Android), standalone browser (browser-history mode). Mobile transports
  are unit-tested via fakes; a manual device checklist gates each release
  (same ritual as the bridge package).
- **Non-goals**: SSR, non-React adapters, file-based routing.

## Research digest (constraints we design against)

- **Bridge**: `VKWebAppSetLocation { location, replace_state? }`,
  `VKWebAppChangeFragment { location }`, `VKWebAppLocationChanged`,
  `VKWebAppSetSwipeSettings { history }`, `VKWebAppEnable/DisableSwipeBack`.
  Launch params never carry a location/hash.
- **TanStack** (`@tanstack/react-router` 1.170.x): public `createHistory`
  factory (subscriptions, blockers and stack indices handled for us — we
  implement `getLocation/pushState/replaceState/back/forward/go/createHref`
  and `notify` on external events); hash history keeps the whole location
  in `#/path?search#frag` **and merges the real `location.search`**;
  modal routes + `createRouteMask` documented; blockers intercept system
  back with rollback; `createLazyRoute` + `route.lazy()` enables chunk
  splitting without file-based routing; memory history for tests.
- **Old router internals worth reusing**: the parallel
  VKUI-coordinates stack (`ViewHistory`) for `panelsHistory`; overlay
  entries in `history.state` with forward-blocking; inflate via
  navigation transactions (one step per commit tick); the "modal match →
  parent panel path" fallback; typed Page builders with collision-suffixed
  ids; throttled context + previous-value reads during back animations
  (may be unnecessary in the static-children model — spike 1 decides).
- **VKUI 8.4**: navigation primitives above; `useNavId`/NavIdProps;
  popout slots removed (portal components rendered anywhere);
  `transitionMotionEnabled`/`SplitCol.animate` control motion; not-active
  panels are unmounted, their scroll cached by VKUI.

## Spikes (throwaway prototypes, in this order)

The verdicts below are historical: all four spikes ran in the former
`packages/router/playground`, which was removed after consolidation into
`playground/`. The paths in the headings identify that historical
provenance, not a live app.

1. **Panels + animations** — ✅ done in the historical spike playground
   (commit `feat(router): spike 1`), see "Spike 1 verdict" below.
2. **Modals** — ✅ done (commit `feat(router): spike 2 — modals as routes
   with masking`), see "Spike 2 verdict" below.
3. **VK-history** — ✅ done (commit `feat(router): spike 3 — VK history +
   fake host bridge sync`), see "Spike 3 verdict" below.
4. **TanStack passthrough** — ✅ done (commit `feat(router): spike 4`),
   see "Spike 4 verdict" below.

### Spike 1 verdict (2026-10-25, packages/router/playground)

**The static-children model works.** Questions answered:

- ✅ **Static children + `activePanel` from the match**: VKUI renders both
  panels during a transition (`panelNext`/`panelPrev` → `panelActive`
  after ~640ms on iOS), hides inactive panels itself. No `<Outlet>`.
- ✅ **Lazy panels in the static model**: `route.lazy(() => import())` +
  `createLazyRoute` works code-based; `route.options.component` is merged
  in place when the chunk resolves (the panel renders a Spinner fallback
  until then). File-based routing is not needed for splitting.
- ✅ **panelsHistory mirror** indexed by `location.state.__TSR_index`:
    - writes must be gated on router `status === "idle"` — the location
      commit lands one render **before** match resolution, and a naive
      mirror writes the stale panel at the new index (self-healed by the
      replace-on-same-index rule, but still wrong);
    - init (cold start/reload/deep link) must **anchor at the real
      `__TSR_index`** — it survives reloads in `history.state`; earlier
      slots stay `null` and are skipped.
- ❌→✅ **Departing-panel data (the critical finding)**: raw TanStack data
  hooks (`useParams` etc.) **crash** in a departing panel —
  `Invariant failed: Could not find an active match` — because VKUI keeps
  the panel mounted during the back animation while its route no longer
  matches. The error flies past the router's error boundary ("wasn't
  caught by any route") and remounts the whole tree: animation broken,
  scroll/state lost. Fix validated: the `/vkui` layer ships its own data
  hooks (`usePanelParams`: `shouldThrow: false` + retain-last-value while
  mounted) — the departing panel shows frozen data for the entire
  animation. **This is now a hard requirement for the /vkui layer.**
- ⚠️ **Inherent VKUI limitations to document** (same as the old router):
  direction follows JSX declaration order, not history semantics — a PUSH
  back-skip (item → home) animates BACK; `replace` still animates the
  panel change; a same-panel param change does not transition (the panel
  just stays live — correct for `item/7 → item/8`).
- Not needed: the old router's throttled context — VKUI handles the
  transition itself once data hooks stop throwing. The prevValue idea
  survives, but at the data-hook level, not the context level.

### Spike 2 verdict (2026-10-25, packages/router/playground)

**Modals-as-routes fully validated.** Questions answered:

- ✅ **Standalone controlled `ModalPage`** (no ModalRoot): renders through
  its own `vkuiModalOutlet` + `vkuiModalOverlay`; full open/close
  animations (enter/closing state classes observed mid-transition);
  visually verified on 8 screenshots (bottom sheet, dimmed overlay, no
  artifacts) — including deep link, chains and the global modal.
- ✅ **Local modal = child route + declarative `createRouteMask`**: the
  browser URL stays at the panel path (`/item/7`) while the modal is open;
  the real location (`/item/7/details`) rides in `history.state`; deep
  link to the full path opens the modal; back closes it with animation.
- ✅ **Modal chains are just history**: `details → more → back → details`
  works. The spike initially stacked both open sheets; superseded on
  2026-11-07: all modal transitions are sequential, with one open sheet.
- ✅ **Closing animation after unmatch**: the modal host keeps every seen
  modal mounted (`keepMounted`) and flips `open` to false when its route
  stops matching — `onClose = history.back()` is the natural close.
- ✅ **Global modal via search param** (`?modal=settings`) opens from any
  panel; back closes it. Spike read the param directly; the real
  implementation uses the pathless root route; **masking the global modal
  was not validated** (declarative masks are pairwise; the real impl needs
  an imperative `mask` on the open action — implementation note).
- VKUI housekeeping: `Div` is deprecated (use `Box`) — the spike uses it,
  the real package must not.

### Spike 3 verdict (2026-10-25, packages/router/playground)

**VK history + bridge sync validated.** Questions answered:

- ✅ **`createVkHistory`** = `createBrowserHistory` with swapped
  `parseLocation`/`createHref` (the same trick TanStack's own hash history
  uses) — inherits blockers, popstate classification, throttling, TSR
  index/key stamping. The whole router location rides in one hash query
  param (`#?path=%2Fitem%2F7`), **foreign hash params (UTM) survive every
  navigation**, and the real `location.search` (launch params) is never
  touched.
- ✅ **`VKWebAppSetLocation` sync**: must serialize from the history
  EVENT's location, not `window.location` — history notifies subscribers
  synchronously BEFORE its microtask flush writes the URL, so the hash is
  stale by one entry. The initial location is sent once at init. Host
  semantics: `replace_state: true`.
- ✅ **`VKWebAppChangeFragment` inbound**: navigate `{ href, replace }`;
  an echo of the current location is ignored — loop protection verified
  (re-sending the current fragment twice: suppressed, no navigation).
- ✅ **Manual hash edits**: an entry without TanStack state is stamped
  `lastIndex + 1` inside `parseLocation`, so popstate classifies it as
  FORWARD — it behaves like a push (the old router's trick, now proven
  against `__TSR_index`). Verified: editing the hash navigates, back
  returns.
- ⚠️ The sync layer must be initialized AFTER the router exists (a module
  cycle with routes.ts is a TDZ crash); the fake-host model also showed
  that "host back" is NOT a fragment pop (that's `VKWebAppClose`
  territory) — `ChangeFragment` models host-initiated jumps.
- Not separately validated: the browser-history escape hatch (stock
  TanStack history, trivial swap) — covered by TanStack's own tests.

### Spike 4 verdict (2026-10-25, packages/router/playground)

**TanStack features pass through the VKUI layer untouched.**

- ✅ **`loader` + `pendingComponent`** render inside the static-children
  model: the pending spinner lives inside the panel, the loader data
  arrives on settle. Note: `useLoaderData` has NO `shouldThrow` option —
  read loader data through `useMatch({ shouldThrow: false }).loaderData`;
  the `/vkui` data hooks must wrap exactly that family.
- ✅ **`beforeLoad` guard**: `throw redirect({ to: "/" })` for a forbidden
  param (`/item/666`) redirects home, works through the VK history.
- ✅ **Typed search** (`validateSearch`): typed reads in the panel (with
  the departing-freeze semantics), round-trips through the hash-param
  encoding (`#?path=%2Fitem%2F7%3Ftab%3Dreviews`) and `SetLocation`.
- ⚠️ **Finding**: a function-based `validateSearch` must return an
  explicitly all-optional shape (`{ tab?: string }`), otherwise
  `Link`/`navigate`/masks DEMAND `search` (MakeRequiredSearchParams). The
  real package should recommend Standard Schema validators (zod v4 /
  valibot + the TanStack adapters) for proper input/output inference.
- ⚠️ TanStack warns about a missing `defaultNotFoundComponent` — the real
  package must ship a VKUI-styled 404 default (parity with the old
  router's `notFound` option).

## Open questions

- **Typed route tree via codegen** (2026-11-13 audit): the only known
  way to give raw TanStack primitives real `to`/`params`/`search`
  typing in builder apps is a generator step (a `routeTree.gen.ts`
  emitted from the declared views/panels/modals, TanStack's own
  file-based solution to the same problem). v0.x compensates with typed
  preset handles; revisit if raw-`Link` typing demand grows.
- Global modal masking strategy (imperative `mask` on the open action vs
  per-panel declarative masks) — decide during implementation.
- Peer versions to pin: `@vkontakte/vkui` `^8` (v7 compatibility to be
  fact-checked against the `open` prop history), TanStack `^1.170` (floor
  to be confirmed against the `useMatch({ shouldThrow })` API surface).
- Mobile webviews: unit-tested via fakes here; the manual device checklist
  gates the first release (same ritual as the bridge package).

## Implementation notes carried out of the spikes

- The `usePanelParams`/`usePanelSearch`/loader-data hooks (`shouldThrow:
  false` + retain-last-value) are a hard requirement (spike 1).
- The stack mirror writes on `status === "idle"` only and anchors init at
  the physical history's `__TSR_index`, not masked logical state;
  `__TSR_index` survives reloads.
- Serialize `SetLocation` from the history event, not `window.location`
  (spike 3); stamp stateless entries from the current optimistic index + 1
  using native replaceState, never the patched notifying method.
- Keep-seen-modals-mounted (`keepMounted`) for closing animations (spike 2).
- Prefer Standard Schema validators over function `validateSearch` (spike 4).
- Ship a VKUI `defaultNotFoundComponent`; avoid deprecated VKUI `Div`
  (use `Box`) and build for a `ModalRoot`-free future (spikes 2).
- 2026-11-13: the Popouts host now DELIVERS the props stashed by
  `showPopout(id, props)` (they were silently dropped — the playground's
  delete confirmation closed without deleting); `onClose` is injected
  after the spread so a component cannot override it.
