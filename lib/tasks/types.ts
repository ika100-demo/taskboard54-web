export interface Task {
  id: number;
  title: string;
  due_date: string | null;
  created_at: string;
}

/** `due_date` is null when the picker is empty. */
export interface CreateInput {
  title: string;
  due_date: string | null;
}

export type ListResult = { ok: true; tasks: Task[] } | { ok: false };

export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; target: "title" | "form"; message: string };
