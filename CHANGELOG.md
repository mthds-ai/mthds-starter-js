# Changelog

## [Unreleased]

### Changed

- **`mthds` 0.43 (Breaking)**: the starter moves from `mthds` `^0.33.0` to `^0.43.0`, whose client never sends an API key to a base URL nobody chose: with `MTHDS_API_KEY` set and `MTHDS_BASE_URL` unset, every example now fails with a `client.not_configured` problem naming `base_url`, so set both in your `.env.local`, as `.env.example` does. Without a key, an unset `MTHDS_BASE_URL` now reaches a local MTHDS runner on `http://localhost:8081` instead of Pipelex's hosted API, and the README's configuration section says so.
- **Pipelex's hosted API is not a target for the examples**: the README no longer offers Pipelex's hosted API as an API to call, since it refuses the blocking execute every example uses with `501 runtime.unsupported`; it now points at a self-hosted MTHDS runner such as Pipelex's API server, and sends readers who want durable runs on the hosted API to `@pipelex/sdk`'s `PipelexApiClient.start()` and to the Pipelex starter.
- **`/release` skill gates**: the release runs `make check` and `make build` locally and no longer runs the Vitest suite there; the release pull request's own CI (`tests-check`) runs the unit tests, and its green run on the last head is the gate before the merge. The live `make test-e2e` run stays local and asks for approval.

### Fixed

- **The configuration hint keeps your key**: for an SDK refusal of the app's own settings, `<ErrorDisplay>`'s hint now names the setting the problem names. A missing base URL says to set `MTHDS_BASE_URL` to an MTHDS API you run yourself, host only, keeping the key already in `.env.local`, since Pipelex's hosted API refuses the examples. An unusable key says to set `MTHDS_API_KEY` to the key alone. Any other setting copies the example with `cp -n`, so nothing overwrites a `.env.local` that already holds a real key.

### Security

- **Patched Next.js**: the lockfile moves `next` and `eslint-config-next` from 16.3.6 to 16.4.6, within the declared range, past the Next.js advisories that include remote code execution through the Image Optimization API and `use cache` functions. A project already created from this template should run `npm update next eslint-config-next`.
- **Patched transitive and development dependencies**: the lockfile moves `sharp`, `axios`, `follow-redirects`, `zod`, `source-map-js`, `semver`, `ws`, `vite`, `vitest`, `cross-spawn`, `postcss-selector-parser`, `happy-dom` and `typescript-eslint` to patched releases within their declared ranges. `happy-dom` stays on 20.x, so the advisories fixed only in 21 still apply to the unit-test environment.

## [v0.2.0] - 2026-10-25

### Changed

- **`mthds` 0.33 (Breaking)**: the starter moves from `mthds` `^0.14.0` to `^0.33.0`, whose client reads its base URL from `MTHDS_BASE_URL`, so `.env.example`, the README and every hint name `MTHDS_BASE_URL` in place of `MTHDS_API_URL`: rename the variable in your `.env.local`, or the SDK calls its own default API.
- **Server Actions send the method's tree**: each action passes its method to `execute` as `files`, the map from tree path to file content (`{ "main.mthds": … }`), in place of the retired `mthds_contents` list, and `loadXxxBundle()` returns that map.
- **Failures shown from their problem (Breaking)**: `classifyPipelineError(err)` reads the problem document every SDK error carries, its title, detail, next step, `domain`, code and request id, and no longer takes an environment argument or branches on an error's class or a server class name; `PipelineError` loses `kind` and gains `domain`, `nextStep`, `code` and `requestId`. `<ErrorDisplay>` names who must act and takes its tone from the domain, shows the code and the request id under "Technical details", and adds the app's own hint for a credential, a configuration, a method to fix and an API that cannot be reached.

## [v0.1.1] - 2026-09-24

### Changed

- **Qualified pipe references in the Server Actions**: each action passes `pipe_code` as `<domain>.<pipe_code>` (`hello.extract_entities`, `summarize_pdf.summarize_pdf`, `generate_image.generate_image`) instead of the bare code, so the call names exactly one pipe and stays valid when another loaded domain declares the same code; copy that form into the actions you add.
- **README and `docs/`**: the README says what the app is, what it needs and how to start in the words of the MTHDS standard, naming any MTHDS-compliant API and Pipelex as one of them; the make targets, the optional end-to-end tests and local SDK development moved to `docs/development.md`, the file-input path to `docs/file-and-image-inputs.md`, and `/bootstrap` now removes the README's pointer to itself.
- **CI on every pull request**: `lint-check` and `tests-check` run on `pull_request` with no base-branch filter, so a pull request into `dev`, `main` or any branch you add later is gated without editing the workflows.
- **`/release` skill**: it declares only this repo's specifics (what ships, the version file and the lock, the gates, the release commit and the CI on the release pull request) and leaves the procedure to the Pipelex workspace's release play, which it links to.

### Security

- **Next.js 16.3.6**: `next` and `eslint-config-next` move from 16.2 to `^16.3.6`, out of the range of two critical remote-code-execution advisories (GHSA-p293-qw3h-jr36 on Windows-hosted servers, GHSA-2xp9-vwfh-vxw4 in the Image Optimization API with AVIF) and several lesser Next.js advisories, and the lockfile picks up the in-range fixes for `sharp`, `postcss`, `axios` and the other transitive packages `npm audit` flagged.

## [v0.1.0] - 2026-06-30

### Added

- Initial release of the **mthds-starter-js** template — a minimal Next.js 16 starter that calls an MTHDS API via the [`mthds`](https://www.npmjs.com/package/mthds) SDK to run AI methods (`.mthds` bundles) from a TypeScript app.
- Example pipelines presented as tabs: text entity extraction (`methods/hello`), PDF summary (`methods/summarize-pdf`), and image generation (`methods/generate-image`), with a sample PDF so the PDF example works out of the box.
- Structured error handling — `classifyPipelineError` / `classifyTransportError`, the `PipelineError` model, and `<ErrorDisplay>` — with tagged `BadPipelineOutputError` / `BadImageOutputError` subclasses.
- File-input pipeline: client-side base64 encoding (`clientFile.ts`) plus server-side validation and `Document` envelope building (`fileEncoding.ts`).
- Tooling: `/bootstrap` and `/release` skills, CI workflows (`lint-check`, `tests-check`), Vitest unit tests, and optional live-API Playwright e2e specs.
