import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TaskForm } from "@/app/_components/task-form";
import { MESSAGES } from "@/lib/tasks/messages";
import { validateTitle } from "@/lib/tasks/rules";

function setup() {
  const createTask = vi.fn();
  const onCreated = vi.fn();
  render(<TaskForm createTask={createTask} onCreated={onCreated} />);
  return { createTask, onCreated };
}

function submit(title: string, due?: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Title" }), { target: { value: title } });
  if (due) fireEvent.change(screen.getByLabelText("Due date (optional)"), { target: { value: due } });
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("AC-001.4 client-side title validation", () => {
  it("AC-001.4 validateTitle maps the boundaries to the fixed messages", () => {
    expect(validateTitle("")).toBe("Title is required");
    expect(validateTitle("   \t\n")).toBe("Title is required");
    expect(validateTitle(undefined)).toBe("Title is required");
    expect(validateTitle("a")).toBeNull();
    expect(validateTitle("a".repeat(200))).toBeNull();
    expect(validateTitle("a".repeat(201))).toBe("Title must be at most 200 characters");
  });

  it.each([
    ["empty", ""],
    ["whitespace-only", "   "],
  ])("AC-001.4 shows 'Title is required' and sends nothing for an %s title", async (_n, title) => {
    const { createTask, onCreated } = setup();

    submit(title, "2027-01-15");

    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent(MESSAGES.titleRequired));
    expect(createTask).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(title);
    expect(screen.getByLabelText("Due date (optional)")).toHaveValue("2027-01-15");
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveAttribute("aria-invalid", "true");
  });

  it("AC-001.4 shows 'Title must be at most 200 characters' for 201 characters and sends nothing", async () => {
    const { createTask, onCreated } = setup();
    const long = "x".repeat(201);

    submit(long);

    await waitFor(() => expect(document.getElementById("title-error")).toHaveTextContent(MESSAGES.titleTooLong));
    expect(createTask).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(long);
  });

  it("AC-001.4 accepts exactly 200 characters and sends the request", async () => {
    const { createTask } = setup();
    createTask.mockResolvedValue({ ok: false, target: "form", message: MESSAGES.saveFailed });

    submit("y".repeat(200));

    await waitFor(() => expect(createTask).toHaveBeenCalledTimes(1));
  });
});
