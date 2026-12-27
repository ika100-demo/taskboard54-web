# Design — 001 Task list and create form on the start page

## Decisions

- **The API is called only from the web server.** The list comes from `app/page.tsx`, an async Server Component (`dynamic = "force-dynamic"`, `fetch` with `cache: "no-store"`). The create goes through a **server action** (`app/actions.ts`), not a route handler: there is no public JSON endpoint to secure or version, and the form gets a typed result back. `API_URL` is read from `process.env` inside each call, so it is never baked into the build. (Notes for this repo; AC-001.1, AC-001.3)
- **The list lives in client state after the first render.** `TaskBoard` (client) takes the server-fetched list as its initial state and appends the task the `201` returns. No `router.refresh()` and no second `GET /tasks`: one round trip, and the "appears without reload" behaviour is testable in Vitest. (AC-001.3)
- **If the first load failed, a later successful create does not replace the load-failure message.** The page cannot show "every task" from one created task, so it keeps "Tasks could not be loaded. Please try again later." until the next page load. (AC-001.6, AC-001.3)
- **The form uses controlled inputs and `onSubmit` (`preventDefault`), not `<form action={...}>`.** React 19 resets a form after a form action finishes, which would wipe the entered values on an error (AC-001.4, AC-001.5, AC-001.7 require them kept). The form calls an injected `createTask` prop; `TaskBoard` passes the server action. The contract adapter injects a fake, so the form is tested without a network.
- **All response mapping is one pure function, `mapCreateResponse`, shared by the server action and the contract adapter.** The rule ("only listed cases get their own text, everything else is the save failure") then exists once. The API's `msg`/`detail` text is never shown.
- **The title check runs on the client before sending and again in the server action**, both through `validateTitle`. The server check is a safety net; the client never calls the action with an invalid title (AC-001.4: no request is sent). The title is sent untrimmed.
- **Due dates are shown as the API string, never through `Date`.** `due_date` already is `YYYY-MM-DD`; parsing it would shift it by the server's time zone.
- **`/api/ready` does not check the task API.** The page must still load while the API is down (AC-001.6); a failing readiness probe would take the web UI out of service instead.
- **No retries, 5 s timeout** on both calls via `AbortSignal.timeout(5000)`, per the contract's timeouts.
- **No new package.** `fetch`, `AbortSignal.timeout` and React 19 cover it.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `CreateInput`, `ListResult`, `CreateResult` | new |
| `lib/tasks/messages.ts` | the seven fixed UI texts (constants) | new |
| `lib/tasks/rules.ts` | `validateTitle`, `validateCreate`, `parseTask`, `mapCreateResponse` (pure, client-safe) | new |
| `lib/tasks/api.ts` | server-only API client: `listTasks()`, `postTask(input)`; reads `API_URL`, timeout, logging | new |
| `app/actions.ts` | `"use server"` `createTaskAction(input)` | new |
| `app/_components/task-form.tsx` | `"use client"` create form: fields, pending state, messages, focus | new |
| `app/_components/task-list.tsx` | list / empty / load-failure rendering (no hooks) | new |
| `app/_components/task-board.tsx` | `"use client"` holds the list state, composes form + list | new |
| `app/page.tsx` | async Server Component: `listTasks()` then `<TaskBoard initial=…/>` | changed (landing content replaced) |
| `app/globals.css` | form field, list row, message, `.visually-hidden` styles | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateCreate` and `TaskForm` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Upstream (binding, from the system plan)

`GET ${API_URL}/tasks` and `POST ${API_URL}/tasks` exactly as in the spec's "Contract" section. Request body sent by the web server: `{"title": <string as entered>, "due_date": "<YYYY-MM-DD>" | null}`, header `Content-Type: application/json`.

### Internal TypeScript contract (testers write against this)

```ts
// lib/tasks/types.ts
export interface Task { id: number; title: string; due_date: string | null; created_at: string }
export interface CreateInput { title: string; due_date: string | null }   // "" from the picker becomes null
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; target: "title" | "form"; message: string };

// lib/tasks/messages.ts
export const MESSAGES = {
  empty: "No tasks yet",
  noDueDate: "No due date",
  titleRequired: "Title is required",
  titleTooLong: "Title must be at most 200 characters",
  limitReached: "Task limit of 1000 reached",
  loadFailed: "Tasks could not be loaded. Please try again later.",
  saveFailed: "The task could not be saved. Please try again.",
} as const;

// lib/tasks/rules.ts
export function validateTitle(title: unknown): string | null;
//   not a string, or title.trim() === ""  -> MESSAGES.titleRequired
//   title.length > 200                     -> MESSAGES.titleTooLong
//   else null
export function validateCreate(body: Record<string, unknown>): Record<string, string>;
//   {} when valid, else { title: <message> }
export function parseTask(value: unknown): Task | null;   // shape check of one task object
export function mapCreateResponse(status: number, body: unknown): CreateResult;
//   201 and parseTask(body) ok             -> { ok: true, task }
//   409                                     -> { ok: false, target: "form",  message: limitReached }
//   422, body.detail is an array, first item whose field is "title":
//        type "string_too_long"             -> { target: "title", message: titleTooLong }
//        type "missing" | "string_too_short" | "value_error" -> { target: "title", message: titleRequired }
//   anything else (422 on due_date, other types, 201 with a bad body, 5xx, other 4xx, non-JSON)
//                                           -> { ok: false, target: "form",  message: saveFailed }
//   field of a detail item: `loc` as an array -> its last element; as a string -> its last dotted part
//   (the contract check feeds a plain string "title").

// lib/tasks/api.ts  (imported only by server code)
export async function listTasks(): Promise<ListResult>;
//   API_URL unset/empty, network error, timeout (5 s), status != 200, body not an array of tasks -> { ok: false }
//   logs logger.warn("task list failed", { reason, status? })
export async function postTask(input: CreateInput): Promise<CreateResult>;
//   fetch POST, 5 s timeout, no retry; response -> mapCreateResponse(status, parsed JSON or null)
//   network error / timeout / API_URL unset -> saveFailed (form); logs logger.warn("task create failed", …)
//   URL: `${API_URL without trailing "/"}/tasks`

// app/actions.ts
"use server";
export async function createTaskAction(input: CreateInput): Promise<CreateResult>;
//   validateTitle(input.title) fails -> { ok: false, target: "title", message } without a request
//   else postTask({ title: input.title, due_date: input.due_date || null })

// app/_components/task-form.tsx
export function TaskForm(props: {
  createTask: (input: CreateInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
}): JSX.Element;

// app/_components/task-list.tsx
export function TaskList(props: { result: ListResult }): JSX.Element;

// app/_components/task-board.tsx
export function TaskBoard(props: { initial: ListResult }): JSX.Element;

// app/page.tsx
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>;
```

### DOM contract (selectors the acceptance tests use)

Follows `ux.md` S1. Names a test can rely on:

| Element | Accessible query |
|---|---|
| page heading | `heading` level 1 "Task board" |
| form section / list section | `region` "Add a task" / `region` "Tasks" (`aria-labelledby` their `h2`) |
| title input | `textbox` "Title" (`name="title"`, no `maxLength`, no `required`; form `noValidate`) |
| due date input | label "Due date (optional)", `input[type=date][name=due_date]` |
| submit | `button` "Add task"; while pending "Adding…" and `disabled` |
| title message | `id="title-error"`, `role="alert"`, referenced by the input's `aria-describedby`, input `aria-invalid="true"` while shown |
| form message | `id="form-message"`, `role="alert"`, always rendered, empty when no message |
| success status | `role="status"` `aria-live="polite"` visually hidden, text "Task added." after a `201` |
| task list | `list` (an `<ol>`) inside region "Tasks"; each `listitem` has the title and either `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or "No due date" |
| empty / load failure | text "No tasks yet" / `role="status"` with "Tasks could not be loaded. Please try again later." in place of the list |

Only one of title message / form message holds text at a time; each submit clears both first. Focus: success and title errors -> Title input; form errors -> "Add task" after it is re-enabled.

### How acceptance tests reach the code

- **Page (AC-001.1, .2, .6):** `vi.stubEnv("API_URL", "http://api.test")`, `vi.stubGlobal("fetch", …)`, then `render(await HomePage())`. A fetch that rejects with an `AbortError`/`TimeoutError` stands for the 5 s timeout. `listTasks()` can be asserted directly for the timeout signal (`init.signal` present) and `cache: "no-store"`.
- **Create (AC-001.3, .5, .7):** either `createTaskAction(input)` with `fetch` stubbed (asserts URL `http://api.test/tasks`, method `POST`, JSON body with untrimmed title and `due_date` string or `null`), or `render(<TaskForm createTask={fake} onCreated={spy} />)` / `render(<TaskBoard initial={{ ok: true, tasks: [] }} />)` with `vi.mock("@/app/actions")`.
- **Client validation (AC-001.4):** `render(<TaskForm createTask={spy} … />)`, submit invalid titles, assert `spy` not called and the message shown.
- `e2e/` runs without `API_URL`, so Playwright sees the load-failure state; acceptance of the API interaction is at the Vitest level.

## Data

None in this repo. No storage; the list is fetched per request.

## Configuration

`API_URL` (no default): base URL of `taskboard54-api`, e.g. `http://taskboard54-api`. Server-side only, never `NEXT_PUBLIC_`. Unset means every list load shows the load-failure message and every create the save-failure message. Already provided in the deployed environments by the system plan's gitops part.
