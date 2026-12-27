import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listTasks, postTask } from "@/lib/tasks/api";
import { MESSAGES } from "@/lib/tasks/messages";

const task = { id: 1, title: "a", due_date: null, created_at: "2026-01-01T00:00:00Z" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test/");
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("listTasks", () => {
  it("fetches /tasks with no-store and a timeout signal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, [task]));
    vi.stubGlobal("fetch", fetchMock);
    await expect(listTasks()).resolves.toEqual({ ok: true, tasks: [task] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/tasks");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("fails when API_URL is unset", async () => {
    vi.stubEnv("API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(listTasks()).resolves.toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("fails on network error and timeout", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")),
    );
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue("weird"));
    await expect(listTasks()).resolves.toEqual({ ok: false });
  });
  it("fails on non-200, non-array and invalid items", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(500, [])));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { a: 1 })));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [task, { id: "x" }])));
    await expect(listTasks()).resolves.toEqual({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 200 })));
    await expect(listTasks()).resolves.toEqual({ ok: false });
  });
});

describe("postTask", () => {
  it("posts the untrimmed title as JSON and maps 201", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, task));
    vi.stubGlobal("fetch", fetchMock);
    const result = await postTask({ title: " a ", due_date: "2026-02-03" });
    expect(result).toEqual({ ok: true, task });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/tasks");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({ title: " a ", due_date: "2026-02-03" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it("maps 409 and 422 through mapCreateResponse", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, {})));
    await expect(postTask({ title: "a", due_date: null })).resolves.toMatchObject({
      message: MESSAGES.limitReached,
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          json(422, { detail: [{ loc: ["body", "title"], type: "string_too_long" }] }),
        ),
    );
    await expect(postTask({ title: "a", due_date: null })).resolves.toMatchObject({
      target: "title",
    });
  });
  it("treats a non-JSON response as failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 201 })));
    await expect(postTask({ title: "a", due_date: null })).resolves.toEqual({
      ok: false,
      target: "form",
      message: MESSAGES.saveFailed,
    });
  });
  it("returns the save failure on 503, network error, timeout and unset API_URL", async () => {
    const failure = { ok: false, target: "form", message: MESSAGES.saveFailed };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(503, {})));
    await expect(postTask({ title: "a", due_date: null })).resolves.toEqual(failure);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")),
    );
    await expect(postTask({ title: "a", due_date: null })).resolves.toEqual(failure);
    vi.stubEnv("API_URL", "");
    await expect(postTask({ title: "a", due_date: null })).resolves.toEqual(failure);
  });
});
