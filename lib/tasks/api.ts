import { logger } from "@/lib/logger";

import { MESSAGES } from "./messages";
import { mapCreateResponse, parseTask } from "./rules";
import type { CreateInput, CreateResult, ListResult, Task } from "./types";

const TIMEOUT_MS = 5000;

function tasksUrl(): string | null {
  const base = process.env.API_URL;
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/tasks`;
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.name : "error";
}

export async function listTasks(): Promise<ListResult> {
  const url = tasksUrl();
  if (!url) {
    logger.warn("task list failed", { reason: "api_url_unset" });
    return { ok: false };
  }
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) {
      logger.warn("task list failed", { reason: "status", status: response.status });
      return { ok: false };
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) {
      logger.warn("task list failed", { reason: "bad_body" });
      return { ok: false };
    }
    const tasks: Task[] = [];
    for (const item of body) {
      const task = parseTask(item);
      if (!task) {
        logger.warn("task list failed", { reason: "bad_body" });
        return { ok: false };
      }
      tasks.push(task);
    }
    return { ok: true, tasks };
  } catch (error) {
    logger.warn("task list failed", { reason: reasonOf(error) });
    return { ok: false };
  }
}

export async function postTask(input: CreateInput): Promise<CreateResult> {
  const failure: CreateResult = { ok: false, target: "form", message: MESSAGES.saveFailed };
  const url = tasksUrl();
  if (!url) {
    logger.warn("task create failed", { reason: "api_url_unset" });
    return failure;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: input.title, due_date: input.due_date }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const result = mapCreateResponse(response.status, body);
    if (!result.ok && result.target === "form" && response.status !== 409) {
      logger.warn("task create failed", { reason: "status", status: response.status });
    }
    return result;
  } catch (error) {
    logger.warn("task create failed", { reason: reasonOf(error) });
    return failure;
  }
}
