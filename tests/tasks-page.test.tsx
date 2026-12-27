import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";
import { listTasks } from "@/lib/tasks/api";
import { MESSAGES } from "@/lib/tasks/messages";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.stubEnv("API_URL", "http://api.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("AC-001.1 the start page lists the tasks in API order", () => {
  it("AC-001.1 shows every task with its title and due date or 'No due date', in the order returned", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, [
        { id: 7, title: "Second by id but first returned", due_date: "2027-01-15", created_at: "2026-12-27T10:00:00.000000Z" },
        { id: 3, title: "No date here", due_date: null, created_at: "2026-12-27T11:00:00.000000Z" },
        { id: 9, title: "Leap day", due_date: "2028-02-29", created_at: "2026-12-27T12:00:00.000000Z" },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(await HomePage());

    const region = screen.getByRole("region", { name: "Tasks" });
    const items = within(region).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Second by id but first returned");
    expect(items[0]).toHaveTextContent("2027-01-15");
    expect(items[1]).toHaveTextContent("No date here");
    expect(items[1]).toHaveTextContent(MESSAGES.noDueDate);
    expect(items[2]).toHaveTextContent("Leap day");
    expect(items[2]).toHaveTextContent("2028-02-29");
    expect(within(region).queryByText(MESSAGES.empty)).not.toBeInTheDocument();
  });

  it("AC-001.1 fetches GET API_URL/tasks uncached on every request", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, []));
    vi.stubGlobal("fetch", fetchMock);

    await listTasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit | undefined];
    expect(String(url)).toBe("http://api.test/tasks");
    expect(init?.method ?? "GET").toBe("GET");
    expect(init?.cache).toBe("no-store");
  });
});

describe("AC-001.2 the start page shows an empty list", () => {
  it("AC-001.2 shows 'No tasks yet' when the API returns []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));

    render(await HomePage());

    const region = screen.getByRole("region", { name: "Tasks" });
    expect(within(region).getByText("No tasks yet")).toBeInTheDocument();
    expect(within(region).queryAllByRole("listitem")).toHaveLength(0);
  });
});

describe("AC-001.6 the start page survives a failing API", () => {
  const failure = "Tasks could not be loaded. Please try again later.";

  it.each([
    ["a connection error", () => vi.fn().mockRejectedValue(new TypeError("fetch failed"))],
    ["a timeout", () => vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
    ["an abort", () => vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"))],
    ["status 503", () => vi.fn().mockResolvedValue(json(503, { detail: "Task storage is unavailable" }))],
    ["status 500", () => vi.fn().mockResolvedValue(json(500, { detail: "boom" }))],
    ["status 404", () => vi.fn().mockResolvedValue(json(404, { detail: "nope" }))],
    ["status 201 with a valid array body", () => vi.fn().mockResolvedValue(json(201, []))],
    ["status 202 with a valid array body", () => vi.fn().mockResolvedValue(json(202, []))],
    ["a body that is not JSON", () => vi.fn().mockResolvedValue(new Response("<html>", { status: 200 }))],
  ])("AC-001.6 shows the load-failure message instead of the list on %s", async (_name, makeFetch) => {
    vi.stubGlobal("fetch", makeFetch());

    render(await HomePage());

    const region = screen.getByRole("region", { name: "Tasks" });
    expect(within(region).getByRole("status")).toHaveTextContent(failure);
    expect(within(region).queryByRole("list")).not.toBeInTheDocument();
    expect(within(region).queryByText(MESSAGES.empty)).not.toBeInTheDocument();
  });

  it("AC-001.6 shows the load-failure message when API_URL is unset", async () => {
    vi.stubEnv("API_URL", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));

    render(await HomePage());

    expect(screen.getByText(failure)).toBeInTheDocument();
  });

  it("AC-001.6 gives the list request a 5 second timeout signal and does not retry", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    const result = await listTasks();

    expect(result).toEqual({ ok: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit | undefined;
    expect(init?.signal).toBeDefined();
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    timeoutSpy.mockRestore();
  });

  it("AC-001.6 still renders the create form when the list failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));

    render(await HomePage());

    expect(screen.getByRole("heading", { level: 1, name: "Task board" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toBeInTheDocument();
  });
});
