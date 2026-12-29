# @vkma.dev/ok-api-schema

Unofficial **request** schemas derived from [OK's REST reference](https://apiok.ru/dev/methods/rest/). The snapshot contains 193 methods. It models `{ method, params }` before authentication, not responses, a signed HTTP request or the outer Bridge event.

```ts
import type { MethodParams, OkRequest } from "@vkma.dev/ok-api-schema";

const params: MethodParams<"users.getInfo"> = {
    uids: "123,456",
    fields: "first_name,last_name",
};
const request: OkRequest = { method: "users.getInfo", params };
```

- `MethodName`, `MethodMap`, `MethodParams<Name>` and the discriminated `OkRequest` union are type-only. No runtime dependency on Bridge.
- `@vkma.dev/ok-api-schema/requests.json` is the complete JSON Schema (draft 2020-12). `x-ok-session`, `x-ok-allowlist`, `x-ok-type`, `x-ok-csv` and `x-ok-values` are annotations. Register them or allow extension keywords in strict validators.
- `@vkma.dev/ok-api-schema/catalogue` exports `methodParameters` for editors. This smaller catalogue excludes deprecated methods, methods requiring a special allowlist and those prohibiting a user session. Remaining methods can still require permissions or other conditions.

Lists and `fields` are comma-separated strings. CSV choices are suggestions, not exhaustive validation. Numeric and boolean fields use JSON scalars; complex REST parameter encodings and dates are strings. Method-specific prose constraints and nested serialized payloads are not validated. [Sources and limitations](SOURCES.md).

## Maintenance

`pnpm update-schema` in this directory refreshes the checked-in JSON from apiok.ru. To replay a capture offline, pass the directory containing `menu.json` and `<method>.html` files as the first argument. Inspect the diff, including session restrictions and enum changes. The extractor reads the request table and cross-checks its keys against the page calculator. For [market.pin](https://apiok.ru/dev/methods/rest/market/market.pin) the table says `on` while the calculator says `true`; the table wins.

`pnpm build` and `pnpm test` use the snapshot offline. `json2code` generates TypeScript from the same document the editor catalogue is built from.
