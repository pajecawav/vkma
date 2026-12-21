---
name: vkma-deploy-ci
description: Automate VK hosting releases with @vkma.dev/deploy in CI, set credentials and dev or production URL policies, diagnose E_UPDATE_FLAG_REQUIRED or confirmation requests, and resume timed-out hosting queues.
---

# Run vkma-deploy in CI

Identify the release job, working directory, installed CLI version and
intended URL changes. If a failed run already has a hosting version, go
straight to queue recovery before retrying the job.

## Make each target explicit

Run from the app directory with dev dependencies installed. Keep endpoints
in config. Set the app ID there or via `VKMA_APP_ID` per job. Check
`npx vkma-deploy config` with the job's flags: flags override environment
variables, which override the file. Check legacy `MINI_APPS_*` variables too.

Example GitHub Actions steps after checkout and dependency installation,
for an existing **development release** job:

```yaml
- run: npm run build
- run: npx vkma-deploy --dry-run --env dev --update-dev --no-update-prod
- run: npx vkma-deploy --env dev --update-dev --no-update-prod
  env:
      VKMA_ACCESS_TOKEN: ${{ secrets.VK_TOKEN }}
```

For validation-only jobs keep the first two steps. Scope the secret to the
upload step. Check its availability without printing it. Keep the same
artifact and flags for preflight and upload.

- Production only: `--env production --update-prod --no-update-dev`.
- Upload to both and retain the current URLs: `--env both --no-update-prod --no-update-dev`.
- `E_UPDATE_FLAG_REQUIRED`: set the missing switch explicitly with flags or
  `updateProd` / `updateDev` in config. `--yes` does not choose a CI policy.
- A dev test group can come from `VKMA_TEST_GROUP` or `--test-group`.
  Clear inherited test group settings in a production-only job.

## Recover without duplicating an upload

Identify the failed phase from the last log event (`--json` emits NDJSON).
Request, upload and hosting queue deadlines use `--request-timeout`,
`--upload-timeout` and `--timeout` respectively, in seconds.

If the queue timed out after task creation, use the recovery command from
the log with the original credentials, app ID, environment and task version.
For example, for version 17 of app 42:

```sh
npx vkma-deploy wait 17 --app-id 42 --env dev --timeout 120
```

`wait` only observes the existing task. If the version is unknown or VK
no longer returns its events, check the dashboard before resubmitting.
For a confirmation request (205), inspect the pending task in VK. Neither
CI nor `wait` can submit the code; use an interactive terminal if a new
deployment is needed.

## Verify

Run the build and dry run under CI conditions without a token. Check the
target, artifact and switches in the plan. A dry run allows unset switches,
so check for an explicit decision on each target. For a real release, record
the task version, completion and which URLs changed. A successful upload
alone does not establish that the hosting queue finished.

## References

- [VK hosting in CI](https://dev.vk.ru/ru/development/hosting/ci) — check VK's authorization requirements; use this package's CLI flags.
- [Environment variables and proxies](https://vkma.dev/en/deploy/env-and-ci.md) and [CLI reference](https://vkma.dev/en/deploy/cli.md) — resolve overrides, timeouts and exit codes.
