import { describe, expect, it } from "vitest";

import { MESSAGES } from "@/lib/tasks/messages";
import { mapCreateResponse, parseTask, validateCreate, validateTitle } from "@/lib/tasks/rules";

const task = { id: 1, title: "a", due_date: null, created_at: "2026-01-01T00:00:00Z" };
const form = { ok: false, target: "form", message: MESSAGES.saveFailed };

describe("validateTitle", () => {
  it("accepts 200 characters and rejects 201", () => {
    expect(validateTitle("a".repeat(200))).toBeNull();
    expect(validateTitle("a".repeat(201))).toBe(MESSAGES.titleTooLong);
  });
  it("rejects whitespace, empty and non-strings", () => {
    expect(validateTitle("   ")).toBe(MESSAGES.titleRequired);
    expect(validateTitle("")).toBe(MESSAGES.titleRequired);
    expect(validateTitle(undefined)).toBe(MESSAGES.titleRequired);
  });
});

describe("validateCreate", () => {
  it("returns {} when valid and a title message otherwise", () => {
    expect(validateCreate({ title: "x" })).toEqual({});
    expect(validateCreate({})).toEqual({ title: MESSAGES.titleRequired });
  });
});

describe("parseTask", () => {
  it("parses a valid task and rejects bad shapes", () => {
    expect(parseTask(task)).toEqual(task);
    expect(parseTask({ ...task, due_date: "2026-02-03" })).not.toBeNull();
    expect(parseTask(null)).toBeNull();
    expect(parseTask([])).toBeNull();
    expect(parseTask({ ...task, id: "1" })).toBeNull();
    expect(parseTask({ ...task, title: 3 })).toBeNull();
    expect(parseTask({ ...task, created_at: 3 })).toBeNull();
    expect(parseTask({ ...task, due_date: 3 })).toBeNull();
  });
});

describe("mapCreateResponse", () => {
  it("maps 201", () => {
    expect(mapCreateResponse(201, task)).toEqual({ ok: true, task });
    expect(mapCreateResponse(201, { nope: 1 })).toEqual(form);
  });
  it("maps 409", () => {
    expect(mapCreateResponse(409, null)).toEqual({
      ok: false,
      target: "form",
      message: MESSAGES.limitReached,
    });
  });
  it.each(["missing", "string_too_short", "value_error"])("maps 422 %s", (type) => {
    expect(mapCreateResponse(422, { detail: [{ loc: ["body", "title"], type }] })).toEqual({
      ok: false,
      target: "title",
      message: MESSAGES.titleRequired,
    });
  });
  it("maps 422 string_too_long, with array and string loc", () => {
    const expected = { ok: false, target: "title", message: MESSAGES.titleTooLong };
    expect(
      mapCreateResponse(422, { detail: [{ loc: ["body", "title"], type: "string_too_long" }] }),
    ).toEqual(expected);
    expect(mapCreateResponse(422, { detail: [{ loc: "title", type: "string_too_long" }] })).toEqual(
      expected,
    );
    expect(
      mapCreateResponse(422, { detail: [{ loc: "body.title", type: "string_too_long" }] }),
    ).toEqual(expected);
  });
  it("maps everything else to the save failure", () => {
    expect(
      mapCreateResponse(422, { detail: [{ loc: ["body", "due_date"], type: "missing" }] }),
    ).toEqual(form);
    expect(
      mapCreateResponse(422, { detail: [{ loc: ["body", "title"], type: "other" }] }),
    ).toEqual(form);
    expect(mapCreateResponse(422, { detail: [{ type: "missing" }, 5] })).toEqual(form);
    expect(mapCreateResponse(422, { detail: "x" })).toEqual(form);
    expect(mapCreateResponse(503, null)).toEqual(form);
    expect(mapCreateResponse(400, "not json")).toEqual(form);
  });
});
