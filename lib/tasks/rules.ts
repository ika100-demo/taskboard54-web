import { MESSAGES } from "./messages";
import type { CreateResult, Task } from "./types";

const MAX_TITLE = 200;

export function validateTitle(title: unknown): string | null {
  if (typeof title !== "string" || title.trim() === "") return MESSAGES.titleRequired;
  if (title.length > MAX_TITLE) return MESSAGES.titleTooLong;
  return null;
}

export function validateCreate(body: Record<string, unknown>): Record<string, string> {
  const message = validateTitle(body.title);
  return message === null ? {} : { title: message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseTask(value: unknown): Task | null {
  if (!isRecord(value)) return null;
  const { id, title, due_date, created_at } = value;
  if (typeof id !== "number" || typeof title !== "string" || typeof created_at !== "string") {
    return null;
  }
  if (due_date !== null && typeof due_date !== "string") return null;
  return { id, title, due_date, created_at };
}

function fieldOf(item: Record<string, unknown>): string | undefined {
  const { loc } = item;
  if (Array.isArray(loc)) {
    const last: unknown = loc[loc.length - 1];
    return typeof last === "string" ? last : undefined;
  }
  if (typeof loc === "string") return loc.split(".").pop();
  return undefined;
}

const saveFailed: CreateResult = { ok: false, target: "form", message: MESSAGES.saveFailed };

export function mapCreateResponse(status: number, body: unknown): CreateResult {
  if (status === 201) {
    const task = parseTask(body);
    return task ? { ok: true, task } : saveFailed;
  }
  if (status === 409) {
    return { ok: false, target: "form", message: MESSAGES.limitReached };
  }
  if (status === 422 && isRecord(body) && Array.isArray(body.detail)) {
    const item = body.detail.find(
      (entry: unknown) => isRecord(entry) && fieldOf(entry) === "title",
    ) as Record<string, unknown> | undefined; // find() returned a record by the predicate above
    if (item) {
      if (item.type === "string_too_long") {
        return { ok: false, target: "title", message: MESSAGES.titleTooLong };
      }
      if (
        item.type === "missing" ||
        item.type === "string_too_short" ||
        item.type === "value_error"
      ) {
        return { ok: false, target: "title", message: MESSAGES.titleRequired };
      }
    }
  }
  return saveFailed;
}
