import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import { TaskForm } from "@/app/_components/task-form";
import { MESSAGES } from "@/lib/tasks/messages";
import { mapCreateResponse } from "@/lib/tasks/rules";
import type { CreateResult, Task } from "@/lib/tasks/types";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const created: Task = { id: 42, title: "Buy milk", due_date: "2027-01-15", created_at: "2026-12-27T10:15:30.123456Z" };

beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function fill(title: string, due?: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: title } });
  if (due !== undefined) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: due } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

function renderForm(result: CreateResult | Promise<CreateResult>) {
  const createTask = vi.fn().mockReturnValue(Promise.resolve(result));
  const onCreated = vi.fn();
  render(<TaskForm createTask={createTask} onCreated={onCreated} />);
  return { createTask, onCreated };
}

describe("AC-001.3 creating a task", () => {
  it("AC-001.3 the server action POSTs the title untrimmed and due_date as YYYY-MM-DD to API_URL/tasks", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, created));
    vi.stubGlobal("fetch", fetchMock);

    const result = await createTaskAction({ title: "  Buy milk ", due_date: "2027-01-15" });

    expect(result).toEqual({ ok: true, task: created });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ title: "  Buy milk ", due_date: "2027-01-15" });
  });

  it("AC-001.3 sends due_date null for an empty picker and tolerates a trailing slash in API_URL", async () => {
    vi.stubEnv("API_URL", "http://api.test/");
    const fetchMock = vi.fn().mockResolvedValue(json(201, { ...created, due_date: null }));
    vi.stubGlobal("fetch", fetchMock);

    await createTaskAction({ title: "Buy milk", due_date: "" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
  });

  it("AC-001.3 mapCreateResponse turns a 201 task into ok", () => {
    expect(mapCreateResponse(201, created)).toEqual({ ok: true, task: created });
  });

  it("AC-001.3 the board appends the created task without a reload and empties the form", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, created));
    vi.stubGlobal("fetch", fetchMock);
    render(<TaskBoard initial={{ ok: true, tasks: [] }} />);
    const list = screen.getByRole("region", { name: "Tasks" });
    expect(within(list).getByText("No tasks yet")).toBeInTheDocument();

    fill("Buy milk", "2027-01-15");
    submit();

    const item = await within(list).findByRole("listitem");
    expect(item).toHaveTextContent("Buy milk");
    expect(item).toHaveTextContent("2027-01-15");
    expect(within(list).queryByText("No tasks yet")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(""));
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
    expect(await screen.findByText("Task added.")).toBeInTheDocument();
    // one round trip only: the POST, no second GET /tasks
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("AC-001.3 the board keeps existing tasks and puts the new one after them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(201, created)));
    const existing: Task = { id: 1, title: "Old one", due_date: null, created_at: "2026-12-26T10:00:00.000000Z" };
    render(<TaskBoard initial={{ ok: true, tasks: [existing] }} />);

    fill("Buy milk");
    submit();

    const list = screen.getByRole("region", { name: "Tasks" });
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Old one");
    expect(items[0]).toHaveTextContent("No due date");
    expect(items[1]).toHaveTextContent("Buy milk");
  });

  it("AC-001.3 the form passes the entered values to createTask and reports the created task", async () => {
    const { createTask, onCreated } = renderForm({ ok: true, task: created });

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2027-01-15" });
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("");
  });

  it("AC-001.3 the form sends due_date null when no date is picked", async () => {
    const { createTask } = renderForm({ ok: true, task: { ...created, due_date: null } });

    fill("Buy milk");
    submit();

    await waitFor(() => expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: null }));
  });
});

describe("AC-001.5 the API refuses the task", () => {
  const detail = (type: string, field: string | string[]) => ({
    detail: [{ type, loc: Array.isArray(field) ? field : ["body", field], msg: "provider text", input: "x" }],
  });

  it("AC-001.5 maps 409 to the limit message", () => {
    expect(mapCreateResponse(409, { detail: "Task limit of 1000 reached" })).toEqual({
      ok: false,
      target: "form",
      message: MESSAGES.limitReached,
    });
  });

  it.each([
    ["missing", MESSAGES.titleRequired],
    ["string_too_short", MESSAGES.titleRequired],
    ["value_error", MESSAGES.titleRequired],
    ["string_too_long", MESSAGES.titleTooLong],
  ])("AC-001.5 maps a 422 on title with %s to the matching title message", (type, message) => {
    expect(mapCreateResponse(422, detail(type, "title"))).toEqual({ ok: false, target: "title", message });
  });

  it.each([
    ["the plain string title", "title"],
    ["the dotted string body.title", "body.title"],
  ])("AC-001.5 maps a 422 whose loc is %s to the title message", (_n, loc) => {
    expect(
      mapCreateResponse(422, { detail: [{ type: "missing", loc, msg: "provider text", input: "x" }] }),
    ).toEqual({ ok: false, target: "title", message: MESSAGES.titleRequired });
  });

  it("AC-001.5 maps a 422 on due_date to the save-failure message (form target)", () => {
    expect(mapCreateResponse(422, detail("value_error", "due_date"))).toEqual({
      ok: false,
      target: "form",
      message: MESSAGES.saveFailed,
    });
  });

  it("AC-001.5 the action turns an API 409 into the limit message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, { detail: "Task limit of 1000 reached" })));

    expect(await createTaskAction({ title: "Buy milk", due_date: null })).toEqual({
      ok: false,
      target: "form",
      message: "Task limit of 1000 reached",
    });
  });

  it("AC-001.5 the action turns an API 422 on title into the title message and never the API text", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, detail("string_too_long", "title"))));

    const result = await createTaskAction({ title: "Buy milk", due_date: null });

    expect(result).toEqual({ ok: false, target: "title", message: "Title must be at most 200 characters" });
  });

  it("AC-001.5 the form shows the limit message next to the form, keeps the values and adds nothing", async () => {
    const { onCreated } = renderForm({ ok: false, target: "form", message: MESSAGES.limitReached });

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() => expect(document.getElementById("form-message")).toHaveTextContent(MESSAGES.limitReached));
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-01-15");
  });

  it("AC-001.5 the form shows a title message at the title field, keeps the values and adds nothing", async () => {
    const { onCreated } = renderForm({ ok: false, target: "title", message: MESSAGES.titleTooLong });

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent(MESSAGES.titleTooLong));
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Buy milk");
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveAttribute("aria-invalid", "true");
  });

  it("AC-001.5 the board adds no task when the API answers 409", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, { detail: "Task limit of 1000 reached" })));
    render(<TaskBoard initial={{ ok: true, tasks: [] }} />);

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() => expect(document.getElementById("form-message")).toHaveTextContent("Task limit of 1000 reached"));
    const list = screen.getByRole("region", { name: "Tasks" });
    expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
    expect(within(list).getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Buy milk");
  });
});

describe("AC-001.7 the API fails while creating", () => {
  it.each([
    ["503", () => vi.fn().mockResolvedValue(json(503, { detail: "Task storage is unavailable" }))],
    ["500", () => vi.fn().mockResolvedValue(json(500, { detail: "boom" }))],
    ["404", () => vi.fn().mockResolvedValue(json(404, { detail: "nope" }))],
    ["a non-JSON body", () => vi.fn().mockResolvedValue(new Response("<html>", { status: 502 }))],
    ["a 201 with a malformed task", () => vi.fn().mockResolvedValue(json(201, { nope: true }))],
    ["a connection error", () => vi.fn().mockRejectedValue(new TypeError("fetch failed"))],
    ["a timeout", () => vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
  ])("AC-001.7 the action answers the save-failure message on %s", async (_n, makeFetch) => {
    vi.stubGlobal("fetch", makeFetch());

    expect(await createTaskAction({ title: "Buy milk", due_date: null })).toEqual({
      ok: false,
      target: "form",
      message: "The task could not be saved. Please try again.",
    });
  });

  it("AC-001.7 the action does not retry the POST and sets a timeout signal", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    await createTaskAction({ title: "Buy milk", due_date: null });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeDefined();
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    timeoutSpy.mockRestore();
  });

  it("AC-001.7 the action answers the save-failure message when API_URL is unset, without a request", async () => {
    vi.stubEnv("API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await createTaskAction({ title: "Buy milk", due_date: null })).toMatchObject({
      ok: false,
      message: "The task could not be saved. Please try again.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.7 mapCreateResponse treats unlisted statuses as the save failure", () => {
    for (const status of [400, 401, 404, 500, 502, 503]) {
      expect(mapCreateResponse(status, { detail: "x" })).toEqual({
        ok: false,
        target: "form",
        message: MESSAGES.saveFailed,
      });
    }
    expect(mapCreateResponse(503, null)).toMatchObject({ ok: false, message: MESSAGES.saveFailed });
  });

  it("AC-001.7 the board shows the save-failure message, keeps the values and adds nothing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    render(<TaskBoard initial={{ ok: true, tasks: [] }} />);

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() =>
      expect(document.getElementById("form-message")).toHaveTextContent("The task could not be saved. Please try again."),
    );
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Buy milk");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-01-15");
    const list = screen.getByRole("region", { name: "Tasks" });
    expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("AC-001.7 the form shows the save-failure message when createTask rejects", async () => {
    const createTask = vi.fn().mockRejectedValue(new Error("network"));
    const onCreated = vi.fn();
    render(<TaskForm createTask={createTask} onCreated={onCreated} />);

    fill("Buy milk", "2027-01-15");
    submit();

    await waitFor(() =>
      expect(document.getElementById("form-message")).toHaveTextContent("The task could not be saved. Please try again."),
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Buy milk");
  });

  it("AC-001.6 the board keeps the load-failure message when a create succeeds after a failed load", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(201, created)));
    render(<TaskBoard initial={{ ok: false }} />);
    const list = screen.getByRole("region", { name: "Tasks" });

    fill("Buy milk");
    submit();

    await screen.findByText("Task added.");
    expect(within(list).getByRole("status")).toHaveTextContent(MESSAGES.loadFailed);
  });
});
