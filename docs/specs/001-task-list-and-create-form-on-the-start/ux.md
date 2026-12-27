---
spec_id: 001-task-list-and-create-form-on-the-start
spec_hash: f49ce7a8be3c
---

# UX — 001 Task list and create form on the start page

One screen: the start page `/` replaces the template's landing content (hero, feature grid, "Get started") with a task board: a create form on top, the task list below. The site header, footer, skip link and hydration marker from `app/layout.tsx` stay as they are. The spec has no stories, so the flows below follow the criteria; every message text is the fixed contract text, never the API's `msg` or `detail`.

## Flows

### F1 — See the tasks

1. The visitor opens `/` (direct, or via the header brand link). The web server fetches `GET /tasks` before the page is sent; the visitor never sees a client-side loading phase. (AC-001.1, AC-001.2, AC-001.6)
2. The API returns tasks: the "Tasks" section lists each one in the order received, oldest first, showing its title and its due date as `YYYY-MM-DD` or "No due date". (AC-001.1)
3. The API returns `[]`: the section shows "No tasks yet" in place of the list. (AC-001.2)
4. The API is unreachable, slower than 5 seconds, or answers anything but `200`: the page still loads normally and the section shows "Tasks could not be loaded. Please try again later." in place of the list. The form above stays usable. (AC-001.6)

### F2 — Add a task

1. The visitor tabs or clicks into "Title" and types a title. (AC-001.3)
2. Optionally the visitor picks a date in "Due date (optional)" (native date picker). (AC-001.3)
3. The visitor presses Enter or activates "Add task". The button shows "Adding…" and is disabled until the answer arrives, so the task is never sent twice. (AC-001.3)
4. The API answers `201`: the new task appears at the end of the list without a manual reload ("No tasks yet" is replaced by the list when it was the first task), both fields are emptied, any earlier message disappears, and focus returns to "Title" for the next task. A polite status "Task added." is announced to screen readers. (AC-001.3)

### F3 — Fix an invalid title (checked before sending)

1. The visitor submits with an empty or whitespace-only title: "Title is required" appears directly below the Title field; nothing is sent. (AC-001.4)
2. The visitor submits a title longer than 200 characters: "Title must be at most 200 characters" appears below the Title field; nothing is sent. (AC-001.4)
3. In both cases the typed title and the picked date stay, focus moves to "Title", and the list is unchanged. (AC-001.4)
4. The visitor corrects the title and submits again: F2 step 3 onward; the message is cleared on the next submit. (AC-001.4, AC-001.3)

### F4 — The API refuses the task

1. The API answers `409`: "Task limit of 1000 reached" appears in the form message area below the button. (AC-001.5)
2. The API answers `422` on `title`: the matching title message ("Title is required" or "Title must be at most 200 characters") appears below the Title field, as in F3. (AC-001.5)
3. The API answers `422` on `due_date`: "The task could not be saved. Please try again." appears in the form message area. (AC-001.5)
4. In every case the entered title and date stay and no task is added to the list. (AC-001.5)

### F5 — The API fails on save

1. The visitor submits a valid title; the API is unreachable, slower than 5 seconds, or answers a status the contract does not list (including `503`). (AC-001.7)
2. "The task could not be saved. Please try again." appears in the form message area; the title and date stay; the list is unchanged; nothing is retried automatically. The visitor may press "Add task" again. (AC-001.7)

## Screens

### S1 — Start page (task board)

- **Route:** `/` (`app/page.tsx`, a Server Component that fetches the list; the form is a small client component posting to a server action or route handler on the web server — the browser never calls the API).
- **Purpose:** see every task and add a new one.
- **Page title:** the layout default `taskboard54-web`.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7

Elements, in reading and tab order inside `<main id="main-content">`:

1. `h1` "Task board" (uses `.section-title` sizing, not the hero gradient).
2. Section "Add a task" (`h2`, `.section` / `.section-head`), a card-styled form (`.card` surface, without the hover lift):
   1. Label "Title", text input `name="title"`, full width. No `maxLength` and no native `required`: the form has `noValidate`, so the visitor gets the contract messages, not browser bubbles, and can reach the 200-character message.
   2. Field message slot below the input (title errors only).
   3. Label "Due date (optional)", `<input type="date" name="due_date">`. Empty is sent as `null`.
   4. Button "Add task" (`.btn .btn-primary`, `type="submit"`).
   5. Form message slot below the button (409, 422 on due_date, save failure).
   6. Visually hidden polite status region ("Task added.").
3. Section "Tasks" (`h2`), one of:
   - an ordered list `<ol>` of tasks, each `<li>` a row: the title (wraps, `overflow-wrap: anywhere` for long titles), then on the right (below on narrow screens) the due date in a `<time dateTime="YYYY-MM-DD">` showing `YYYY-MM-DD`, or the muted text "No due date";
   - the empty message "No tasks yet";
   - the load-failure message.

```
+--------------------------------------------------------------+
| [T] taskboard54-web                 Health  Ready  Metrics   |  <- SiteHeader (unchanged)
+--------------------------------------------------------------+
  Task board                                                      h1

  Add a task                                                      h2
  +----------------------------------------------------------+
  | Title                                                    |
  | [______________________________________________]         |
  |   ! Title is required            <- field message slot   |
  | Due date (optional)                                      |
  | [ yyyy-mm-dd  v ]                                        |
  | [ Add task ]                                             |
  |   ! Task limit of 1000 reached   <- form message slot    |
  +----------------------------------------------------------+

  Tasks                                                           h2
  +----------------------------------------------------------+
  | Buy milk                                      2027-01-15 |
  |----------------------------------------------------------|
  | Call the plumber                             No due date |
  +----------------------------------------------------------+
+--------------------------------------------------------------+
| SiteFooter (unchanged)                                       |
+--------------------------------------------------------------+
```

Reuses: `SiteHeader`, `SiteFooter`, `HydrationMarker`, skip link (layout, unchanged); CSS tokens and `.section`, `.section-head`, `.section-title`, `.card`, `.btn .btn-primary`, `.container`. New styles needed: form field layout, task list rows, message text, a visually-hidden utility. `FeatureCard`, `icons.tsx` and the hero styles are no longer used by `/` (left in place; removing them is the coder's call).

The header navigation (Health, Ready, Metrics) is not changed; no criterion asks for it.

## States

### S1 — Task list area

| State | What the visitor sees |
|---|---|
| Loading | None visible: the list is rendered on the server before the page arrives (at most 5 s wait on a slow API, then the error state). |
| Success | The ordered list of tasks, each with its title and `YYYY-MM-DD` or "No due date". (AC-001.1) |
| Empty | "No tasks yet" in muted text, in the list's place. (AC-001.2) |
| Error | "Tasks could not be loaded. Please try again later." in the list's place, inside a bordered note with a leading "!" mark; page status 200; the form stays. (AC-001.6) |

### S1 — Create form

| State | What the visitor sees |
|---|---|
| Empty (idle) | Empty "Title", empty "Due date (optional)", enabled "Add task", no message. |
| Loading (submitting) | Button reads "Adding…" and is disabled; fields keep their values. |
| Success | New task at the end of the list, both fields emptied, no message, status "Task added." (screen readers only). (AC-001.3) |
| Error — title empty/whitespace (client or API 422) | "Title is required" below Title; values kept. (AC-001.4, AC-001.5) |
| Error — title over 200 (client or API 422) | "Title must be at most 200 characters" below Title; values kept. (AC-001.4, AC-001.5) |
| Error — API 409 | "Task limit of 1000 reached" below the button; values kept. (AC-001.5) |
| Error — API 422 on due_date | "The task could not be saved. Please try again." below the button; values kept. (AC-001.5) |
| Error — unreachable, timeout, 503 or any unlisted answer | "The task could not be saved. Please try again." below the button; values kept; no automatic retry. (AC-001.7) |

Only one message is shown at a time; each new submit clears the previous one. Typing does not clear a message (it stays until the next submit), so the visitor can still read it while correcting.

## Accessibility

- **Headings:** one `h1` "Task board"; `h2` "Add a task" and `h2` "Tasks"; each section has `aria-labelledby` its heading (as the template's sections do).
- **Keyboard order:** skip link → header brand → Health → Ready → Metrics → Title → Due date → Add task → (task list has no interactive elements) → footer. Enter in either field submits the form.
- **Labels:** every input has a visible `<label for>`: "Title", "Due date (optional)". The button text "Add task" is its name. The list is an `<ol aria-labelledby>` the "Tasks" heading.
- **Field errors:** the Title input gets `aria-invalid="true"` and `aria-describedby` pointing at the field message while a title message is shown; the message element has `role="alert"` so it is announced.
- **Form errors:** the form message slot is a `role="alert"` region, rendered empty and filled on error, so the 409 / save-failure text is announced.
- **Load failure:** the list-area message uses `role="status"` (it is present on first render; no interruption needed).
- **Focus after each action:**
  - success → focus to "Title" (fields emptied, ready for the next task); "Task added." announced through an `aria-live="polite"` visually hidden region;
  - title error (client or API) → focus to "Title";
  - 409, due_date 422 or save failure → focus moves back to "Add task" once it is re-enabled; the alert is announced;
  - page load → no forced focus; the skip link reaches `main`.
- **Colour-independent messages:** every error is full text with a leading "!" glyph (`aria-hidden`) and a border, not colour alone; error colour must meet 4.5:1 contrast in light and dark themes. "No due date" uses muted colour but is plain text. Disabled "Adding…" changes its text, not only its opacity.
- **Focus styles:** the global `:focus-visible` ring applies to inputs and the button; inputs keep a visible border in both themes.
- **Motion:** no new animation; the list update is instant, respecting `prefers-reduced-motion`.
