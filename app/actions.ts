"use server";

import { logger } from "@/lib/logger";
import { MESSAGES } from "@/lib/tasks/messages";
import { postTask } from "@/lib/tasks/api";
import { validateTitle } from "@/lib/tasks/rules";
import type { CreateInput, CreateResult } from "@/lib/tasks/types";

export async function createTaskAction(input: CreateInput): Promise<CreateResult> {
  try {
    const message = validateTitle(input?.title);
    if (message !== null) return { ok: false, target: "title", message };
    return await postTask({ title: input.title, due_date: input.due_date || null });
  } catch (error) {
    logger.warn("task create failed", { reason: error instanceof Error ? error.name : "error" });
    return { ok: false, target: "form", message: MESSAGES.saveFailed };
  }
}
