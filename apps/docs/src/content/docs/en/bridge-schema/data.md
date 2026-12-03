---
title: "The VK Bridge catalogue as data: /schema and /catalogue"
description: "The /schema and /catalogue subpaths: the raw JSON document, wiring tables and payload stubs."
sidebar:
    order: 2
    label: "The catalogue as data"
---

Use the catalogue to validate VK Bridge data or build a method selection form. `/schema` contains JSON Schema. `/catalogue` provides method names and parameter templates without loading the schemas.

## Subpaths

| Subpath      | Exports                     | For                                                       |
| ------------ | --------------------------- | --------------------------------------------------------- |
| `/schema`    | `eventsSchema`, `catalogue` | The full JSON Schema document with `$defs`                |
| `/catalogue` | `catalogue`, `stubs`        | Wiring tables and payload stubs without the heavy `$defs` |

```ts
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";

catalogue.props.VKWebAppInit; // definition name "VKWebAppInitProps" in $defs
catalogue.events.VKWebAppGetAuthToken; // { result: "VKWebAppAccessTokenReceived", failed: "VKWebAppAccessTokenFailed" }
eventsSchema.$defs.UserInfo; // the payload's JSON Schema node
```

## The document shape

`eventsSchema` is a JSON Schema draft 2020-12 document:

- `$defs` contains schemas for parameters, responses and events.
- `x-vkma-catalogue` contains `props`, `receive` and `events` tables for looking up schemas and response event names.

Table entries reference `$defs` by name.

```ts
import type { EventsCatalogue, EventsSchemaDocument } from "@vkma.dev/bridge-schema/schema";

const wiring: EventsCatalogue["events"] = catalogue.events;
const doc: EventsSchemaDocument = eventsSchema;
```

## Validation

To validate a response, install a validator with draft 2020-12 support, such as Ajv. Keep the full `$defs` so references between definitions resolve:

```ts
import { eventsSchema } from "@vkma.dev/bridge-schema/schema";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const validateUserInfo = ajv.compile({
    $defs: eventsSchema.$defs,
    $ref: "#/$defs/UserInfo",
});

if (validateUserInfo(data)) {
    // data conforms to the catalogue's VKWebAppGetUserInfo payload
}
```

## Payload stubs

`stubs` contains templates for required parameters:

```ts
import { stubs } from "@vkma.dev/bridge-schema/catalogue";

stubs.VKWebAppStorageGet; // { keys: [] }
stubs.VKWebAppShowWallPostBox; // { attachments: "" }
```

Use a template to populate a form after the user selects a method. Fill in real values before sending it. Templates may be incomplete and use the first variant when a schema has several.

[`declare module` augmentation](/en/bridge-schema/extending/) changes types only, not JSON Schema or templates.
