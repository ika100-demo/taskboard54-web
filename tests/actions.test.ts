import { afterEach, describe, expect, it, vi } from "vitest";

import { createTaskAction } from "@/app/actions";
import { MESSAGES } from "@/lib/tasks/messages";

const postTask = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tasks/api", () => ({ postTask }));

afterEach(() => {
  postTask.mockReset();
});

describe("createTaskAction", () => {
  it("re-validates the title and sends nothing", async () => {
    expect(await createTaskAction({ title: "   ", due_date: null })).toEqual({
      ok: false,
      target: "title",
      message: MESSAGES.titleRequired,
    });
    expect(await createTaskAction({ title: "x".repeat(201), due_date: null })).toMatchObject({
      target: "title",
      message: MESSAGES.titleTooLong,
    });
    expect(postTask).not.toHaveBeenCalled();
  });

  it("passes the title untrimmed and normalises an empty due date to null", async () => {
    postTask.mockResolvedValue({ ok: false, target: "form", message: "m" });
    await createTaskAction({ title: " a ", due_date: "" });
    expect(postTask).toHaveBeenCalledWith({ title: " a ", due_date: null });
  });

  it("never throws on an unexpected error", async () => {
    postTask.mockRejectedValue(new Error("boom"));
    expect(await createTaskAction({ title: "a", due_date: null })).toEqual({
      ok: false,
      target: "form",
      message: MESSAGES.saveFailed,
    });
  });
});
