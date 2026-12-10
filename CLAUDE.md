# mthds-starter-js

Minimal Next.js 16 starter that calls an [MTHDS](https://mthds.ai) API via the [`mthds`](https://www.npmjs.com/package/mthds) SDK to run AI methods (`.mthds` bundles) from a TypeScript app.

This repo is a **reference template**. Keep it small, clear, and high-quality — clarity beats features. When adding anything, ask: "would I want every consumer of this template to inherit this?"

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **UI**: React 19, TypeScript 5 (strict mode)
- **Styling**: Tailwind CSS 3 (minimal, no design system — keep classes inline and obvious)
- **Testing**: Vitest 4 + Testing Library (happy-dom) for unit; Playwright for e2e
- **Linting**: ESLint 9 (flat config via `eslint-config-next`)
- **Formatting**: Prettier 3
- **Git hooks**: Husky + lint-staged
- **SDK**: [`mthds`](https://www.npmjs.com/package/mthds) (`MthdsApiClient`)

## Project Structure

```
methods/
  hello/main.mthds            # text → entities pipeline (TOML)
  summarize-pdf/main.mthds    # PDF Document → structured summary
  generate-image/main.mthds   # text prompt → image (gpt-image-1-mini)
public/
  sample-invoice.pdf          # sample PDF the PDF example loads out of the box
src/
  app/                        # Next.js App Router (layout, page, globals.css)
  actions/                    # 'use server' Server Actions — one per pipeline
    runHelloPipeline.ts
    runSummarizePdfPipeline.ts
    runGenerateImagePipeline.ts
  lib/
    mthdsClient.ts          # MthdsApiClient singleton factory
    loadBundle.ts             # reads each .mthds bundle into the method's `files` map
    errors.ts                 # classifyPipelineError: a problem document → PipelineError display model
    fileEncoding.ts           # data-URL validation + Document input envelope (server)
    clientFile.ts             # browser File → base64 data URL (client)
  components/
    ExampleTabs.tsx           # client component — tab switcher for the 3 examples
    EntityForm/PdfForm/ImageForm.tsx        # client components (per-example input)
    EntityResult/PdfSummaryResult/ImageResult.tsx  # server components (render output)
    ErrorDisplay.tsx          # server component (renders a PipelineError, its tone from the domain)
  types/
    pipelineError.ts          # BadPipelineOutputError + BadImageOutputError (tagged)
    helloPipeline.ts          # ExtractedEntities + parseEntities()
    summarizePipeline.ts      # DocumentSummary + parseDocumentSummary()
    generateImagePipeline.ts  # GeneratedImage + parseGeneratedImage()
e2e/
  extract.spec.ts             # Playwright e2e (hits live API)
  summarize-pdf.spec.ts
  generate-image.spec.ts
  error-display.spec.ts       # offline: the unreachable-API problem, rendered
docs/
  file-and-image-inputs.md    # the file-input and image-output path, for human readers
  development.md              # make targets, optional e2e, local SDK development
```

### What lives where

- **`methods/`** — `.mthds` bundles (TOML). Treat them as first-class artifacts, not embedded strings. Author and change them with the [Pipelex plugin](https://github.com/Pipelex/pipelex-plugins)'s skills (`/pipelex-design` to build one, `/pipelex-edit` to change one), whose hook validates every `.mthds` edit.
- **`src/actions/`** — Server Actions (`"use server"`). The only place that calls the MTHDS SDK. Keep them thin: load bundle → call SDK → narrow output → return.
- **`src/lib/`** — Server-side utilities. No React. Two deliberate client-touching exceptions: `errors.ts` (its types cross the server→client boundary, and `classifyTransportError` runs client-side), and `clientFile.ts` (a browser `FileReader` wrapper imported only by client components). `fileEncoding.ts` is pure (no React, no `process.env`) so it is safe to import from either side. Because `errors.ts` is bundled into the client, it imports the problem document's readers and the SDK's error classes from the **`mthds/errors`** subpath, never the top-level `mthds` barrel — the barrel pulls `MthdsApiClient` → `node:fs` into the graph, which a client bundler cannot externalize and which breaks `make build`. Only `mthdsClient.ts` (server-only) imports `MthdsApiClient` from `mthds`.
- **`src/components/`** — React components. `"use client"` only when the component uses hooks, event handlers, or browser APIs.
- **`src/types/`** — TS types and runtime narrowers (`parseXxx()`). Narrowers throw on shape mismatch; that's deliberate (system boundary).
- **`docs/`** — reference for human readers, linked from the README, which stays the front page. A change to what a page describes updates that page in the same change.

## MTHDS Integration Pattern

**The examples use the blocking execute, which Pipelex's hosted API refuses.** `MthdsApiClient.execute()` sends one request that waits for the run's output. A self-hosted MTHDS runner such as Pipelex's API server (`Pipelex/pipelex`, its `api/` member, where `.env.example` points) serves it. Pipelex's hosted API, `https://api.pipelex.com`, runs methods durably only and answers `POST /v1/execute` with `501 runtime.unsupported`. Never present the hosted API as a target for this starter's examples. Point a reader who wants durable execution to `@pipelex/sdk` (`PipelexApiClient.start()`, then `getRunStatus()`, `getRunResult()` or `waitForResult()`) and to the Pipelex starter, `Pipelex/pipelex-starter-js`, whose `src/lib/durableRun.ts` starts a run and polls it to completion. The README's "Pipelex's hosted API" section is the reader-facing account.

The Server Action pattern: bundle on disk → the method's `files` map → SDK call → narrow → return discriminated union.

```ts
// src/actions/runHelloPipeline.ts
"use server";
import { getMthdsClient } from "@/lib/mthdsClient";
import { loadHelloBundle } from "@/lib/loadBundle";
import { parseEntities, type ExtractedEntities } from "@/types/helloPipeline";
import { classifyPipelineError, type PipelineError } from "@/lib/errors";

export type RunHelloPipelineResult =
  | { ok: true; entities: ExtractedEntities }
  | { ok: false; error: PipelineError };

export async function runHelloPipeline(text: string): Promise<RunHelloPipelineResult> {
  try {
    const files = await loadHelloBundle(); // { "main.mthds": "<the bundle's TOML>" }
    const response = await getMthdsClient().execute({
      pipe_code: "hello.extract_entities",
      files,
      inputs: { text: text.trim() },
    });
    return { ok: true, entities: parseEntities(response.pipe_output) };
  } catch (err) {
    return { ok: false, error: classifyPipelineError(err) };
  }
}
```

Conventions:

- **Bundle source**: ship `.mthds` files in the repo at `methods/<name>/main.mthds` and read them at request time with `fs.readFile`. Do **not** inline bundle TOML as a string in `.ts` — bundles are first-class.
- **The method travels as its tree**: `execute` takes the method as `files`, a map from tree path to file entry (the protocol's method tree), never a list of bundle texts. Each example is a single `.mthds` file, so `loadBundle.ts` returns `{ "main.mthds": <its text> }`. A method of several files (Python, templates, images) is listed from its directory with the SDK's `listMethodTree` and passed as `tree` instead, and the client chooses whether each file travels inline or by hash.
- **One client**: instantiate `MthdsApiClient` once via `getMthdsClient()`. Never `new MthdsApiClient()` directly in actions or components.
- **Qualified pipe reference**: pass `pipe_code` as `<domain>.<pipe_code>` — the `domain` declared at the top of the bundle, then the pipe's code (`hello.extract_entities`). The qualified form is an exact key. A bare code only works while one domain declares it: the reference runtime, Pipelex, searches every domain for a bare code and answers `422` once two of them declare it.
- **Narrow at the boundary**: the SDK returns loosely-typed `pipe_output`. Always pass it through a `parseXxx()` narrower in `src/types/` that throws a tagged subclass of `Error` (e.g. `BadPipelineOutputError`) on shape mismatch. Do not `as` your way through.
- **Return classified errors, don't throw across the server→client boundary**: server actions return `{ ok: true, ... } | { ok: false, error: PipelineError }`. Throwing works in dev but Next.js production builds strip server-action error messages to opaque digests, which destroys the developer-facing error UX. Wrap the SDK call in `try/catch`, hand the caught value to `classifyPipelineError(err)`, and return the structured error. Render it client-side with `<ErrorDisplay>`.
- **Present an SDK failure from its problem, never from its class**: every error the `mthds` SDK raises carries the protocol's problem document (`err.problem`), and `classifyPipelineError` reads only that: the title and the detail, the next step, who must act (`domain`, which sets `<ErrorDisplay>`'s tone), the code and the request id, which go under "Technical details". The app's own help is chosen by `next_step.kind` (`check_credentials` → the `MTHDS_API_KEY` snippet, `fix_configuration` → the line of the app's `.env.local` for the setting the problem names, never a command that overwrites a key already there; either of them on an `operator` problem → the API's own set-up, `change_method` → the bundle) and by one code, `client.unreachable` → start the API. Never branch on an error's class name, a server class name or the message text; to help with another situation, add a case on a step kind or a code in `hintFor` and cover it in `src/lib/errors.test.ts` (table-driven). Keep `classifyPipelineError` pure — no `process.env` reads inside.
- **Failures the app catches itself have no problem**: the tagged errors of the `parseXxx()` narrowers, a missing bundle file, an empty input and a file refused before sending are written by hand as a `PipelineError` with the `domain` that must act and no code. The pre-flight file checks (`fileInputErrorToPipelineError`) are built inline by a Server Action _before_ the SDK call, so they never reach `classifyPipelineError`. Client-side rejections of awaited Server Actions go through `classifyTransportError` instead — the SDK's errors don't survive the server→client boundary, so no problem reaches the client to read.
- **Wrap awaited Server Action calls in `try/catch` on the client** and route catches through `classifyTransportError(err)`. Even though the action's own catch turns application errors into `{ ok: false, error }`, the await itself can still reject (network drop, dev server crash, stale Server Action ID after a deploy) — without the client-side catch, the rejection escapes `startTransition` and bypasses `<ErrorDisplay>` via React's error boundary.

### File & image inputs

Text inputs are plain strings. File inputs (PDFs, images) take one extra step, demonstrated by the PDF example:

- **Encode client-side, never cross the boundary with a `File`.** The browser reads the `File` into a base64 data URL via `fileToDataUrl` (`src/lib/clientFile.ts`). Server Actions accept only serializable arguments — pass the `string` data URL + filename, never a `File`, `Blob`, or `FormData`.
- **Validate, then build the envelope server-side.** The Server Action calls `validateDataUrl` (authoritative MIME + size gate) and `buildDocumentInput` (`src/lib/fileEncoding.ts`), which produces an MTHDS `Document` input: `{ concept: "Document", content: { url, filename, mime_type } }`. Images use the same shape with `concept: "Image"`. The MTHDS API decodes the base64 data URL server-side.
- **Re-validate on the server.** The client may also pre-check for fast UX feedback, but that is trivially bypassed — the Server Action's `validateDataUrl` call is the real gate.
- **Mind the Server Action body limit.** Next.js caps Server Action bodies at 1 MB by default; base64 inflates payloads ~37%. `next.config.js` raises `serverActions.bodySizeLimit`, and `MAX_PDF_BYTES` in `fileEncoding.ts` caps the raw file size with margin.
- **File/image outputs come back as a URL** — a storage URL or a base64 data URL — in `pipe_output`. The `parseXxx()` narrower extracts it; render it directly in an `<img>` (see `ImageResult.tsx`).

To add a new pipeline:

1. Create `methods/<name>/main.mthds` (use `/pipelex-design`).
2. Add `loadXxxBundle()` in `src/lib/loadBundle.ts` (or one helper per bundle), returning the method's `files` map.
3. Add the type + narrower (with a tagged error subclass) in `src/types/<name>.ts`.
4. Add a Server Action in `src/actions/run<Name>Pipeline.ts` that names the pipe as `<domain>.<pipe_code>`, returns a `Run<Name>PipelineResult` union and uses `classifyPipelineError` in the catch.
5. Wire it from a component, render `<ErrorDisplay error={result.error} />` when `!result.ok`, and wrap the awaited action call in `try/catch` so transport-level rejections route through `classifyTransportError`. See `src/components/EntityForm.tsx` for the canonical pattern.

## Component Conventions

- **Named exports** for all components: `export function MyComponent() {}`
- **Default exports** only for App Router pages/layouts (`export default function Page()`)
- Add `"use client"` only when the component needs hooks, event handlers, or browser APIs
- Use the `@/` path alias for all imports (maps to `./src/`)
- **No barrel files** (`index.ts` re-exports) — import directly from the source file
- **No relative imports** across folders — always use `@/`

## Code Style (Prettier)

Configured in `.prettierrc`:

- Double quotes
- Semicolons
- Trailing commas (all)
- Print width: 100
- Tab width: 2 (spaces)

Enforced via Husky + lint-staged on commit.

## Testing

### Unit (Vitest, default)

- **Runner**: Vitest with happy-dom environment
- **Library**: `@testing-library/react` + `@testing-library/jest-dom`
- **Location**: co-located `.test.ts` / `.test.tsx` next to the source file
- **Queries**: prefer accessible queries (`getByRole`, `getByLabelText`) over `getByTestId`
- **Mocking the SDK**: mock `@/lib/mthdsClient` with `vi.mock`, returning `{ execute: vi.fn() }`. Do **not** mock the `mthds` package directly — it's harder to wire as a constructor and the indirection adds noise. To fail an SDK call, reject with the error the SDK raises, built from a registered problem (`new ApiTransportError(buildProblem("client.unreachable", { base_url }), { apiUrl })`, `new ApiResponseError(problem, facts)`), as the action tests and `src/lib/errors.test.ts` do.

### E2E (Playwright)

- **Location**: `e2e/*.spec.ts`
- **Optional, and gated.** The three live-API specs (`extract`, `summarize-pdf`, `generate-image`) hit the live MTHDS API using `MTHDS_API_KEY` from `.env.local` and cost an LLM call each. Two guards make this safe: (1) they **auto-skip** when no key is set — `requireLiveApi()` in `e2e/liveApi.ts` calls `test.skip()`, and `playwright.config.ts` loads `.env.local` via `@next/env` so a configured key is visible to the runner; (2) `make test-e2e` **prompts for confirmation** before spending (the `confirm-live-e2e` target — skipped in CI / non-TTY shells, bypass with `CONFIRM=1`). The fourth spec, `error-display`, tests the offline error UX, the SDK's `client.unreachable` problem as `<ErrorDisplay>` renders it — it needs no key, is **not** guarded, and runs out of the box.
- **Excluded from `make all`** — run explicitly with `make test-e2e`
- **First-time setup**: `npx playwright install chromium`
- **Excluded from**: `vitest.config.mts` (`exclude: ["e2e/**", ...]`) and the base `tsconfig.json` (`exclude: [..., "e2e"]`) so unit-test infra and Next's build typecheck don't pick up Playwright specs
- **Still type-checked and linted**, just not by the base config: `tsconfig.e2e.json` (a thin `extends` of the base, scoped to `e2e/**`) type-checks the specs via `make typecheck`, and `lint` (`eslint .`) covers the whole repo, e2e specs included — so `make all` lints exactly the files the pre-commit hook (lint-staged) does, and never passes while the commit gate fails. Keeping a dedicated e2e tsconfig out of the base is the mthds-js `tsconfig.test.json` pattern — it gives the specs a type/lint safety net without making Next's build choke on Playwright globals.

## Scripts (via Make)

| Target              | Purpose                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `make dev`          | Start the Next.js dev server                                                                   |
| `make build`        | Production build                                                                               |
| `make lint`         | ESLint                                                                                         |
| `make format`       | Prettier write                                                                                 |
| `make format-check` | Prettier check (CI)                                                                            |
| `make typecheck`    | `tsc --noEmit` (app) + `tsc -p tsconfig.e2e.json` (e2e)                                        |
| `make test`         | Vitest single pass                                                                             |
| `make agent-test`   | Vitest, silent on success (preferred for AI agents)                                            |
| `make test-e2e`     | Optional Playwright e2e (live API, costs an LLM call; prompts first, auto-skips without a key) |
| `make check`        | lint + format-check + typecheck                                                                |
| `make all`          | check + test + build (does **not** include e2e)                                                |
| `make use-local`    | Pack and install sibling `../mthds-js` (alias: `ul`)                                           |
| `make use-npm`      | Restore the npm-published `mthds` package (alias: `un`)                                        |

## Local SDK development (`use-local`)

When working on this starter alongside the SDK, use `make use-local` to install `../mthds-js` (sibling) into `node_modules/mthds` instead of the npm package. The target builds `../mthds-js`, packs it with `npm pack`, then installs the resulting tarball.

We use a tarball install rather than a symlink (`ln -s`) because Next.js 16's Turbopack does not follow symlinked workspace packages — both `npm run dev` and `npm run build` fail with `Module not found: Can't resolve 'mthds'` against a symlinked entry. **Re-run `make use-local` after every SDK edit** to pick up changes. `make use-npm` restores the published version.

## Workflow Rules

**After any code change, run `make all`.** It runs `check` (lint + format-check + typecheck) + `test` + `build`, which catches the four failure classes that block CI: ESLint violations, Prettier formatting drift, TypeScript errors, and broken unit tests / production build. Do not declare a task done if `make all` doesn't pass cleanly.

If `make format-check` fails, run `make format` to auto-fix and re-run `make all`. Don't hand-edit files to satisfy Prettier — let the formatter do it.

Other targets that matter:

- **`make agent-test`** instead of `make test` when an AI agent runs the suite. It's silent on success; only failures hit the context.
- **`make test-e2e`** before shipping changes that touch the SDK call path (`src/actions/`, `src/lib/mthdsClient.ts`, `src/lib/loadBundle.ts`, `src/lib/errors.ts`, `src/lib/fileEncoding.ts`, `methods/`). Unit tests mock the SDK; only e2e exercises the real API and the rendered error UX. Not part of `make all` (costs an LLM call per run).
- **`make use-local`** after editing the sibling `../mthds-js` SDK, before re-running tests or the dev server. The tarball install only refreshes when the target re-runs.

## Git Workflow

- **PR target branch**: `main`.

## Anti-patterns to Avoid

- **No bundle TOML inlined in `.ts` files** — bundles live in `methods/<name>/main.mthds`.
- **No raw `fetch()` to the MTHDS API** — always go through `MthdsApiClient`. (If you find a missing capability in the SDK, fix it upstream in `mthds-js`, don't bypass it here.)
- **No `as ExtractedEntities` casts on SDK output** — write or extend a `parseXxx()` narrower instead.
- **No `try/catch` that swallows errors silently** in narrowers — throw a tagged subclass. The action's outer catch routes it through `classifyPipelineError`.
- **No `throw new Error(...)` from server actions for known failure modes** — return `{ ok: false, error: classifyPipelineError(err) }` so the structured error survives the server→client boundary in production.
- **No switch on an error's class or a server class name** — read the problem's `code`, `domain` and `next_step.kind`.
- **No relative imports** across folders — always `@/`.
- **No default exports** for components (only for App Router pages/layouts).
- **No `index.ts` barrel files**.
- **No inline styles** — use Tailwind classes.

## Gotchas

- **Husky `prepare` warning**: `npm install` prints `.git can't be found` if you install before `git init`. Harmless — just re-run `npm install` after `git init` to wire `.husky/_/`.
- **Renaming App Router directories**: delete `.next/` before running `make check` — stale type references in `.next/types/` will fail typecheck.
- **`next-env.d.ts` is generated** (gitignored). Next regenerates it on dev/build. Don't edit by hand.
- **Tailwind `content` globs** are scoped to `src/app/` and `src/components/`. If you add a new top-level dir with classes, extend `tailwind.config.ts`.
- **`next dev` manages the `BEGIN:nextjs-agent-rules` block at the bottom of this file.** When it detects an AI coding agent driving it (`node_modules/next/dist/server/lib/generate-agent-files.js`), it writes the block into `AGENTS.md` if one exists and into this file otherwise, and re-adds it on the next dev run if it is deleted, so the block is committed rather than removed each time. Treat it as generated: keep hand-written guidance above it and do not reword it. Next finds the block by searching for its opening marker, so **never write that marker verbatim in prose** (this bullet names it without its comment delimiters for that reason), or the next upsert will swallow everything between your sentence and the real block.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
