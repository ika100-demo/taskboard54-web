---
spec_id: 001-task-list-and-create-form-on-the-start
title: Task list and create form on the start page
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard54-gitops:001-persistent-tasks-in-postgres-and-task
---

# 001 — Task list and create form on the start page

## Problem

The task API keeps tasks in its process memory: every restart, redeploy or crash loses all tasks, and a second running instance would show a different list. The web UI is still the template's landing page, so the only way to see or record a task is to call the API by hand. People using the task board need their tasks to survive deploys and need a page where they can see and add tasks without tooling. Both are needed now because the system is being deployed regularly, and each deploy currently wipes the board.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-and-task` in `ika100-demo/taskboard54-gitops` for `taskboard54-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks exist, when a visitor opens the web UI's start page `/`, then the page lists every task returned by the API, oldest first, each showing its title and its due date as `YYYY-MM-DD` or the text "No due date"; given no tasks exist, the page shows "No tasks yet".
- **AC-001.5** Given the start page is open, when the visitor enters a title and optionally picks a due date in the create form and submits it, then the new task appears in the list without a manual page reload, the form is emptied, and `GET /tasks` on the API contains the task with that `title` and `due_date`.
- **AC-001.6** Given the start page is open, when the visitor submits the form with an empty or whitespace-only title or a title longer than 200 characters, or the API refuses the task because the limit of 1000 tasks is reached, then the page shows an error message next to the form ("Title is required", "Title must be at most 200 characters" or "Task limit of 1000 reached"), keeps the entered values, and no task is added.
- **AC-001.7** Given the task API is unreachable or answers with an error from the web UI, when a visitor opens the start page, then the page still loads and shows "Tasks could not be loaded. Please try again later." instead of the list; when a visitor submits the form in that state, the page shows "The task could not be saved. Please try again." and keeps the entered values.

### Contract

Provider: `taskboard54-api`. Consumer: `taskboard54-web` (server side only). Both endpoints are at the API's root, unauthenticated (A8), JSON in and out. In-cluster base URL: the value of `API_URL` (`http://taskboard54-api`).

**`POST /tasks`**

Request body (JSON object; unknown fields are ignored):

| Field | Type | Rule |
|---|---|---|
| `title` | string | required; 1 to 200 characters; at least one non-whitespace character; stored exactly as sent |
| `due_date` | string `YYYY-MM-DD` or `null` | optional, default `null`; a real calendar date; past dates allowed |

Responses:

- `201` — the created task:
  ```json
  {"id": 42, "title": "Buy milk", "due_date": "2027-01-15", "created_at": "2026-12-27T10:15:30.123456Z"}
  ```
  `id` is a positive integer higher than every existing task's `id`; gaps are allowed (A3). `created_at` is ISO 8601 UTC ending in `Z`, set by the server. `due_date` is `null` when omitted or sent as `null`.
- `422` — FastAPI's native validation body; nothing is stored:
  ```json
  {"detail": [{"type": "string_too_long", "loc": ["body", "title"], "msg": "<text>", "input": "<value>"}]}
  ```
  The field is the last element of `loc` (`title` or `due_date`). `type` per case: missing title `missing`; non-string title `string_type`; empty title `string_too_short`; longer than 200 `string_too_long`; whitespace only `value_error`; bad `due_date` `value_error`. Body validation runs before the limit and storage checks.
- `409` — 1000 tasks are already stored in the database; nothing is stored:
  ```json
  {"detail": "Task limit of 1000 reached"}
  ```
- `503` — the database is unreachable or did not answer in time; nothing is stored:
  ```json
  {"detail": "Task storage is unavailable"}
  ```

**`GET /tasks`**

- `200` — JSON array of every stored task, ordered by creation (`created_at`, then `id`), oldest first, each in the `201` shape with the values returned at creation; `[]` when there are none. No query parameters, no pagination.
- `503` — `{"detail": "Task storage is unavailable"}` as above.

**`GET /ready`** — `200` `{"status": "ready"}` when a database round trip succeeds, `503` otherwise. **`GET /health`** stays `200` regardless of the database.

**Web UI messages** (fixed English text, shown next to the form or in place of the list):

| Situation | Text |
|---|---|
| list empty | `No tasks yet` |
| task without due date | `No due date` |
| title empty or whitespace only (client check, or API `422` on `title` with `missing`/`string_too_short`/`value_error`) | `Title is required` |
| title longer than 200 (client check, or API `422` on `title` with `string_too_long`) | `Title must be at most 200 characters` |
| API `409` | `Task limit of 1000 reached` |
| list could not be fetched | `Tasks could not be loaded. Please try again later.` |
| create failed for any other reason | `The task could not be saved. Please try again.` |

No events.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard54-api
    consumers: [taskboard54-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard54-api
    consumers: [taskboard54-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard54-api
    consumers: [taskboard54-web]
```

Prose rules no tool checks: a title of only whitespace is refused (`value_error`); the web UI applies the same check (`title.trim() === ""`) but sends the title untrimmed. `due_date` must be a real calendar date in `YYYY-MM-DD`; the web UI's date picker (`<input type="date">`) only produces that form, and an empty picker is sent as `null`. At most 1000 tasks are stored; only the API checks this (`409`).

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "The task could not be saved. Please try again."}
  shown: {taskboard54-web: fixed}
```

The web UI never shows the API's `msg` or `detail` text; it maps the listed cases to the fixed messages above. Any response the contract does not list (`503`, other `5xx`, other `4xx`, a `422` on `due_date`, a body that is not the documented JSON) is treated as a failure: on `GET /tasks` the page shows `Tasks could not be loaded. Please try again later.`, on `POST /tasks` it shows `The task could not be saved. Please try again.`, keeps the entered values and adds nothing to the list. The web UI never retries a `POST` automatically, so a task is never created twice.

### Timeouts

- `taskboard54-web` → `GET /tasks`: 5 seconds total; on timeout or connection error the page renders with status `200` and the load-failure message. No retry within the request.
- `taskboard54-web` → `POST /tasks`: 5 seconds total; on timeout or connection error the save-failure message, entered values kept. No retry.
- `taskboard54-api` → Postgres: connect timeout 3 seconds and statement timeout 5 seconds; on either, or a refused connection, `POST`/`GET /tasks` answer `503` and `/ready` answers `503`. The connection pool reconnects on the next request, so the endpoints recover without a restart once the database is back.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-and-task.json`, from plan `001-persistent-tasks-in-postgres-and-task` at `ika100-demo/taskboard54-gitops@5af2d9b`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "The task could not be saved. Please try again.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard54-api`

### Notes for this repo

The browser never calls the API: the list is fetched on the web server (server component, no caching)
and the create goes through a server action or route handler that calls API_URL. API_URL is read from
the environment at request time, not baked into the build. Replaces the template's landing content on /.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given GET /tasks on the API returns tasks, when a visitor opens /, then the page lists every task in the order the API returns them, each with its title and its due_date as YYYY-MM-DD or the text "No due date" (system AC-001.4)
- **AC-001.2** Given GET /tasks on the API returns [], when a visitor opens /, then the page shows "No tasks yet" (system AC-001.4)
- **AC-001.3** Given / is open, when the visitor enters a title, optionally picks a due date in the date picker and submits, then the web server sends POST /tasks to API_URL with the title as entered and due_date as YYYY-MM-DD or null, and on 201 the new task appears in the list without a manual reload and the form is emptied (system AC-001.5)
- **AC-001.4** Given / is open, when the visitor submits an empty or whitespace-only title, then "Title is required" is shown next to the form, or for a title longer than 200 characters "Title must be at most 200 characters"; no request is sent, the entered values stay and no task is added (system AC-001.6)
- **AC-001.5** Given / is open, when the API answers POST /tasks with 409, then "Task limit of 1000 reached" is shown next to the form, or with 422 naming title the matching title message, or with 422 naming due_date "The task could not be saved. Please try again."; the entered values stay and no task is added (system AC-001.6)
- **AC-001.6** Given the API is unreachable, does not answer GET /tasks within 5 seconds, or answers with any status other than 200, when a visitor opens /, then the page still loads with status 200 and shows "Tasks could not be loaded. Please try again later." instead of the list (system AC-001.7)
- **AC-001.7** Given the API is unreachable, does not answer POST /tasks within 5 seconds, or answers with a status the contract does not list (including 503), when the visitor submits the form, then the page shows "The task could not be saved. Please try again." and keeps the entered values (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-27 created from the system plan, with its criteria (spec 147)
- 2026-12-27 approved
- 2026-12-27 building
- 2026-12-27 done
