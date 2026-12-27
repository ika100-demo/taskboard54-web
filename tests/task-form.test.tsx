import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TaskForm } from "@/app/_components/task-form";
import { MESSAGES } from "@/lib/tasks/messages";
import type { CreateResult, Task } from "@/lib/tasks/types";

const task: Task = { id: 1, title: "A", due_date: null, created_at: "2026-12-27T10:00:00Z" };

function setup(createTask: () => Promise<CreateResult>) {
  const onCreated = vi.fn();
  render(<TaskForm createTask={createTask} onCreated={onCreated} />);
  return { onCreated };
}

const titleInput = () => screen.getByRole("textbox", { name: "Title" });
const addButton = () => screen.getByRole("button", { name: /Add task|Adding/ });
function submit(title = "A") {
  fireEvent.change(titleInput(), { target: { value: title } });
  fireEvent.click(addButton());
}

describe("TaskForm", () => {
  it("shows a disabled Adding… button while pending", async () => {
    let resolve!: (r: CreateResult) => void;
    setup(() => new Promise<CreateResult>((r) => (resolve = r)));
    submit();
    const busy = await screen.findByRole("button", { name: "Adding…" });
    expect(busy).toBeDisabled();
    resolve({ ok: true, task });
    expect(await screen.findByRole("button", { name: "Add task" })).toBeEnabled();
  });

  it("empties fields, announces and focuses Title after success", async () => {
    const { onCreated } = setup(async () => ({ ok: true, task }));
    fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: "2027-01-15" } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(task));
    expect(await screen.findByRole("status")).toHaveTextContent("Task added.");
    expect(titleInput()).toHaveValue("");
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("");
    await waitFor(() => expect(titleInput()).toHaveFocus());
  });

  it("focuses Title on a title error and shows only that message", async () => {
    setup(async () => ({ ok: false, target: "title", message: MESSAGES.titleRequired }));
    submit();
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent(MESSAGES.titleRequired));
    expect(document.getElementById("form-message")).toBeEmptyDOMElement();
    expect(titleInput()).toHaveAttribute("aria-describedby", "title-error");
    await waitFor(() => expect(titleInput()).toHaveFocus());
  });

  it("focuses the button on a form error and keeps values", async () => {
    setup(async () => ({ ok: false, target: "form", message: MESSAGES.limitReached }));
    submit("keep");
    await waitFor(() => expect(document.getElementById("form-message")).toHaveTextContent(MESSAGES.limitReached));
    expect(document.getElementById("title-error")).toBeEmptyDOMElement();
    expect(titleInput()).toHaveValue("keep");
    await waitFor(() => expect(addButton()).toHaveFocus());
  });

  it("treats a rejected createTask as a save failure", async () => {
    setup(async () => {
      throw new Error("x");
    });
    submit();
    await waitFor(() => expect(document.getElementById("form-message")).toHaveTextContent(MESSAGES.saveFailed));
  });

  it("clears earlier messages on the next submit", async () => {
    setup(async () => ({ ok: false, target: "form", message: MESSAGES.saveFailed }));
    submit();
    await waitFor(() => expect(document.getElementById("form-message")).toHaveTextContent(MESSAGES.saveFailed));
    fireEvent.change(titleInput(), { target: { value: "" } });
    fireEvent.click(addButton());
    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent(MESSAGES.titleRequired));
    expect(document.getElementById("form-message")).toBeEmptyDOMElement();
  });
});
