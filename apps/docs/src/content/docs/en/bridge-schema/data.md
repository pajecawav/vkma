---
title: "The VK Bridge catalogue as data: /schema and /catalogue"
description: "The /schema and /catalogue subpaths: the raw JSON document, wiring tables and payload stubs."
sidebar:
    order: 2
    label: "The catalogue as data"
---

Besides types, the package exports the catalogue as runtime data: a JSON Schema document and wiring tables. Devtools panels, inspectors and validators read these.

## Subpaths

| Subpath      | Exports                     | For                                                       |
| ------------ | --------------------------- | --------------------------------------------------------- |
| `/schema`    | `eventsSchema`, `catalogue` | The full JSON Schema document with `$defs`                |
| `/catalogue` | `catalogue`, `stubs`        | Wiring tables and payload stubs without the heavy `$defs` |

```ts
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";

catalogue.props.VKWebAppInit; // "VKWebAppInitProps" — the definition name in $defs
catalogue.events.VKWebAppGetAuthToken; // { result: "VKWebAppAccessTokenReceived", failed: "VKWebAppAccessTokenFailed" }
eventsSchema.$defs.UserInfo; // the payload's JSON Schema node
```

## The document shape

`eventsSchema` is a JSON Schema draft 2020-12 document:

- `$defs` — payload definitions (plain objects, enums, `anyOf` branches);
- `x-vkma-catalogue` — three wiring tables: `props` (sendable methods), `receive` (receivable names), `events` (methods with `Result`/`Failed` wiring).

Table entries reference `$defs` by name.

```ts
import type { EventsCatalogue, EventsSchemaDocument } from "@vkma.dev/bridge-schema/schema";

const wiring: EventsCatalogue["events"] = catalogue.events;
const doc: EventsSchemaDocument = eventsSchema;
```

## Validation

`$defs` is a plain JSON Schema document. When data arrives from outside (a log record, a foreign collector), validate it with your validator of choice:

```ts
import { eventsSchema } from "@vkma.dev/bridge-schema/schema";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const validateUserInfo = ajv.compile(eventsSchema.$defs.UserInfo);

if (validateUserInfo(data)) {
    // data conforms to the catalogue's VKWebAppGetUserInfo payload
}
```

## Payload stubs

`stubs` from `/catalogue` maps a method to a minimal object of its required props. Only the required parts make it into the stub: the first `anyOf` branch is taken, and anything underivable is absent:

```ts
import { stubs } from "@vkma.dev/bridge-schema/catalogue";

stubs.VKWebAppStorageGet; // { keys: [] }
stubs.VKWebAppShowWallPostBox; // { attachments: "" }
```

The use case is a "pick a method, get a props skeleton" form. This is how the devtools panel fills in the Execute form, and the inspector its fields; the whole `$defs` document does not need to load for that.

`declare module` augmentation does not affect the data. [`Extending the catalogue`](/en/bridge-schema/extending/) extends types only.
