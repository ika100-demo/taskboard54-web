---
spec_id: 001-task-list-and-create-form-on-the-start
shape: web-nextjs
spec_hash: f49ce7a8be3c
summary: Start page lists tasks from the task API and adds new ones through a server action
tasks:
- id: t1
  title: Task types, fixed messages, rules and server-side API client
  files: [lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/rules.ts, lib/tasks/api.ts, tests/tasks-rules.test.ts, tests/tasks-api.test.ts,
    docs/env-vars.md]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
  parallel_safe: true
  depends_on: []
  done: true
- id: t3
  title: TaskList, TaskBoard and the new start page
  files: [app/_components/task-list.tsx, app/_components/task-board.tsx, app/page.tsx, app/globals.css, tests/page.test.tsx,
    tests/task-board.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/actions.ts, app/_components/task-form.tsx, tests/contract/adapter.ts,
    tests/task-form.test.tsx, tests/actions.test.ts]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7]
  parallel_safe: true
  depends_on: [t1]
  done: true
---

# Plan — 001 Task list and create form on the start page

Design: [design.md](design.md). UX: [ux.md](ux.md). No gitops task: `API_URL` is wired by the system plan's gitops part (spec "Provided by the system").

## t1 — Task types, fixed messages, rules and server-side API client

**Files:** lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/rules.ts, lib/tasks/api.ts, tests/tasks-rules.test.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** the pure contract layer every UI part builds on: the types, the seven fixed texts, title validation, the response-to-result mapping, and the server-only client for `GET`/`POST /tasks` with a 5 s timeout and no retry.

**Implementation notes:**
- Signatures exactly as in design.md "Internal TypeScript contract"; `MESSAGES` texts verbatim from the spec.
- `rules.ts` imports nothing server-only (it is used by the client form and the contract adapter).
- `mapCreateResponse`: read the field of a `detail` item from `loc` as array (last element) or string (last dotted part); only `title` with `missing`/`string_too_short`/`value_error`/`string_too_long` gets a title message; everything else is `saveFailed` on `form`.
- `api.ts`: `process.env.API_URL` read inside each function, trailing `/` stripped; `fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) })`; POST with `Content-Type: application/json` and body `{ title, due_date }`; JSON parse failures count as a failure; log through `@/lib/logger` (`warn`, with `status` or `reason`, never the title).
- `listTasks` validates the body is an array and every item passes `parseTask`; otherwise `{ ok: false }`.
- `docs/env-vars.md`: new "Upstream services" table with `API_URL` (no default, server-only, example `http://taskboard54-api`).
- Unit tests cover each branch of `validateTitle` (200 vs 201 chars, whitespace only, missing), `mapCreateResponse` (201 good/bad body, 409, each 422 type, 422 on `due_date`, 503, non-JSON), and `listTasks`/`postTask` with `fetch` stubbed (timeout, connection error, unset `API_URL`).

**Done when:** the unit tests pass and `devbox run typecheck` is clean; acceptance tests that call `lib/tasks/*` directly pass.

## t3 — TaskList, TaskBoard and the new start page

**Files:** app/_components/task-list.tsx, app/_components/task-board.tsx, app/page.tsx, app/globals.css, tests/page.test.tsx, tests/task-board.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/actions.ts, app/_components/task-form.tsx, tests/contract/adapter.ts, tests/task-form.test.tsx, tests/actions.test.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6, AC-001.4, AC-001.5, AC-001.7
**Goal:** replace the template landing with the task board: server-rendered list (or empty / load-failure state) and the form, with a created task appended without reload.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; async `HomePage` awaits `listTasks()` and renders `<main id="main-content">`, `h1` "Task board" (`.section-title` sizing), `<TaskBoard initial={result} />`. Always status 200 (no throw, no `notFound`).
- `TaskBoard` (`"use client"`): `useState(initial)`; passes `createTaskAction` to `TaskForm`; `onCreated` appends to `tasks` when `ok`, leaves a failed load as it is (design decision). Renders section "Add a task" then section "Tasks", each `aria-labelledby` its `h2`.
- `TaskList`: `<ol>` of rows (title, then `<time dateTime={d}>{d}</time>` or muted "No due date"), "No tasks yet" when empty, `role="status"` bordered note with "!" and the load-failure text on `{ ok: false }`. Keep the API order; never parse `due_date` into a `Date`.
- `globals.css`: form field layout, input styles (visible border, both themes), list rows with `overflow-wrap: anywhere` and a narrow-screen stack, message styles (4.5:1 error colour in both themes), `.visually-hidden`. Reuse the existing tokens and `.section`, `.card`, `.btn`; no animation.
- Leave `feature-card.tsx` and `icons.tsx` in place (no longer imported by `/`).
- `tests/page.test.tsx`: rewrite for the new page (stub `API_URL` and `fetch`, `render(await HomePage())`): main landmark id, single `h1` "Task board", the two `h2`s in order.
- `e2e/home.spec.ts`: `h1` "Task board" instead of "taskboard54-web"; replace the "Check health" link test with a direct `/api/health` request; keep the 404 and no-horizontal-scroll tests (the e2e app runs without `API_URL`, so the load-failure note shows).
- `e2e/smoke.spec.ts`: add a read-only `@smoke` test: `/` shows `h1` "Task board" and region "Tasks", and not the load-failure text (proves the deployed web reaches the API). No `@writes` test: each run would add a task toward the 1000 limit.

**Done when:** acceptance tests for AC-001.1, AC-001.2, AC-001.6 and the "appears without reload, form emptied" half of AC-001.3 pass; `devbox run ci` is green including the 80 % coverage gate on `app/**`; `devbox run e2e` passes.

**Merged from t2 — Create server action, TaskForm and contract adapter** (t2's typecheck gate fails only on tests/tasks-create.test.tsx importing app/_components/task-board (t3); t2 cannot be green alone):

**Files:** app/actions.ts, app/_components/task-form.tsx, tests/contract/adapter.ts, tests/task-form.test.tsx, tests/actions.test.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the create path: a `"use server"` action that re-checks the title and calls `postTask`, and the client form that validates first, shows the fixed messages, keeps values on every error and empties on success.

**Implementation notes:**
- `createTaskAction(input)`: `validateTitle` first (no request on failure), then `postTask({ title: input.title, due_date: input.due_date || null })`; never throws (unexpected errors become `saveFailed`).
- `TaskForm`: controlled `title` and `dueDate` state, `onSubmit` with `preventDefault`, **not** `<form action>` (React would reset the fields). `noValidate`, no `maxLength`, no `required`.
- On submit: clear both messages and the status; run `validateTitle` (on failure show at `#title-error`, focus Title, do not call `createTask`); else set pending ("Adding…", disabled), `await createTask({ title, due_date: dueDate || null })`.
- On `ok`: `onCreated(task)`, empty both fields, status "Task added.", focus Title. On `target: "title"`: title message + focus Title. On `target: "form"`: `#form-message` text, focus "Add task" after re-enable (use an effect, not a synchronous focus).
- DOM and ARIA exactly as design.md "DOM contract" / ux.md (`aria-invalid`, `aria-describedby`, `role="alert"` slots, polite status region, leading `aria-hidden` "!" glyph).
- `tests/contract/adapter.ts`: `base` returns `{ title: "Buy milk", due_date: null }`; `validate` returns `validateCreate(body)`; `showResponse` renders `<TaskForm createTask={async () => mapCreateResponse(response.status, response.body)} onCreated={() => {}} />`, types a valid title, submits, waits, and returns `{ fields: title message ? { title } : {}, form: form message text or undefined }`; unmount after each call.
- `tests/contract.test.ts` must pass (it is platform-owned; do not edit it).

**Done when:** `tests/contract.test.ts` passes, the acceptance tests for AC-001.4, AC-001.5, AC-001.7 and the request half of AC-001.3 pass, plus the unit tests.

