# Verification — 001 Task list and create form on the start page

**Commit:** 7af3976 · **Base:** 8f113ac · **Trace:** 7/7 criteria named by tests (none missing)

Acceptance test files (`tests/tasks-page.test.tsx`, `tests/tasks-create.test.tsx`, `tests/tasks-validation.test.tsx`) are unchanged since the reviewed red commit `9f24768` (`git diff --stat 9f24768..HEAD -- tests` lists only non-acceptance files). The fixed texts the tests read from `MESSAGES` match the spec verbatim (`lib/tasks/messages.ts:1-9`), and several tests also assert the literal strings.

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/tasks-page.test.tsx::AC-001.1 shows every task with its title and due date or 'No due date', in the order returned`; `::AC-001.1 fetches GET API_URL/tasks uncached on every request` | `app/page.tsx:8-12`, `lib/tasks/api.ts:19-48`, `app/_components/task-list.tsx:19-33` | The fixture is in non-id order (7, 3, 9), so a sorted list would fail. Each item is checked for its title and for `YYYY-MM-DD` or "No due date". The date string is rendered as-is, never parsed. |
| AC-001.2 | met | `tests/tasks-page.test.tsx::AC-001.2 shows 'No tasks yet' when the API returns []` | `app/_components/task-list.tsx:16-18` | The test also checks that no list items are rendered. |
| AC-001.3 | met | `tests/tasks-create.test.tsx::AC-001.3 the server action POSTs the title untrimmed…`, `::…sends due_date null for an empty picker…`, `::…the board appends the created task without a reload and empties the form`, `::…keeps existing tasks and puts the new one after them`, `::…the form passes the entered values…`, `::…sends due_date null when no date is picked` | `app/actions.ts:13`, `lib/tasks/api.ts:55-80`, `app/_components/task-form.tsx:57-69`, `app/_components/task-board.tsx:18-21` | Checks URL `http://api.test/tasks`, `POST`, JSON content type, body `{title:"  Buy milk ", due_date:"2027-01-15"}` / `null`, a single fetch (no reload GET), the item appended last, and both fields emptied. |
| AC-001.4 | met | `tests/tasks-validation.test.tsx::AC-001.4 validateTitle maps the boundaries…`, `::shows 'Title is required' and sends nothing for an empty/whitespace-only title`, `::shows 'Title must be at most 200 characters' for 201 characters…`, `::accepts exactly 200 characters…` | `lib/tasks/rules.ts:6-10`, `app/_components/task-form.tsx:51-56`, `app/actions.ts:11-12` | Checks that `createTask` is not called, the message is in `#title-error`, title and date are kept, `aria-invalid`, and the 200/201 boundary. |
| AC-001.5 | met | `tests/tasks-create.test.tsx::AC-001.5 maps 409…`, `::maps a 422 on title with %s…` (4 types), `::maps a 422 whose loc is %s…`, `::maps a 422 on due_date to the save-failure message`, `::the action turns an API 409/422…`, `::the form shows the limit message…keeps the values`, `::the form shows a title message at the title field…`, `::the board adds no task when the API answers 409` | `lib/tasks/rules.ts:31-68`, `lib/tasks/api.ts:70-76`, `app/_components/task-form.tsx:70-76` | A 422 on `due_date` maps to the `form` target, which keeps values and adds nothing, the same path the 409 form and board tests exercise. The API's `msg` text is never shown. |
| AC-001.6 | met | `tests/tasks-page.test.tsx::AC-001.6 shows the load-failure message instead of the list on %s` (connection error, timeout, abort, 503, 500, 404, 201, 202, non-JSON), `::…when API_URL is unset`, `::…5 second timeout signal and does not retry`, `::…still renders the create form`; `tests/tasks-create.test.tsx::AC-001.6 the board keeps the load-failure message…` | `lib/tasks/api.ts:19-53`, `app/_components/task-list.tsx:9-15`, `app/page.tsx:7-15` | Status 200 is shown by `HomePage()` resolving to a rendered page (no throw, no `notFound`) in every failure case. Checks `AbortSignal.timeout(5000)` and a single fetch. |
| AC-001.7 | met | `tests/tasks-create.test.tsx::AC-001.7 the action answers the save-failure message on %s` (503, 500, 404, non-JSON, bad 201, connection error, timeout), `::does not retry the POST and sets a timeout signal`, `::…when API_URL is unset, without a request`, `::mapCreateResponse treats unlisted statuses…`, `::the board shows the save-failure message, keeps the values and adds nothing`, `::the form shows the save-failure message when createTask rejects` | `lib/tasks/api.ts:55-85`, `lib/tasks/rules.ts:41,68`, `app/actions.ts:14-17`, `app/_components/task-form.tsx:59-63,73-76` | |

## Non-goals

The spec lists no non-goals. Template-owned layout (`app/layout.tsx`, header, footer, navigation) is untouched. `app/globals.css` only appends task-board styles (lines 482-603) and leaves the existing rules unchanged. The landing content on `/` is replaced, as the spec's notes require. ✔

## Deviations from the plan

- `app/_components/feature-card.tsx` and `app/_components/icons.tsx` were deleted (commit `7af3976`). They are in no task's `files`, and t3 says to leave them in place, while ux.md leaves removal to the coder. Acceptable: nothing imports them and typecheck is green.
- `tests/task-board.test.tsx` appears in t3's `files` but was not created. Acceptable: `tests/tasks-create.test.tsx` covers the board's behaviour (append, failed load kept, 409 and save failure).
- `contract/001-persistent-tasks-in-postgres-and-task.json`, the acceptance test files `tests/tasks-{page,create,validation}.test.tsx`, `docs/backlog.md` and the spec documents are outside every task's `files`. Acceptable: the spec, test and index steps produced them, not the coders.
- t2 was merged into t3, as recorded in plan.md. Both remaining tasks are `done: true`.
- `postTask` also sends `cache: "no-store"` (`lib/tasks/api.ts:67`), which the design does not require. Harmless.

## Contract

The exported signatures match design.md "Internal TypeScript contract" (`lib/tasks/types.ts`, `rules.ts`, `api.ts`, `app/actions.ts`, the components). The DOM contract is in place: `#title-error` / `#form-message` with `role="alert"`, a polite status "Task added.", "Adding…" with `disabled`, `<ol>` with `<time dateTime>`, and the load failure as `role="status"`. Every ux.md S1 state (idle, submitting, success, each error) is present. ✔

## Smoke

`e2e/smoke.spec.ts` "the task board loads the list from the API @smoke" is read-only. It needs `h1` "Task board" and region "Tasks", both of which only this feature renders, so it cannot pass without the feature. No finding.

**Result:** pass

NOT MET: none

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
