"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { MESSAGES } from "@/lib/tasks/messages";
import { validateTitle } from "@/lib/tasks/rules";
import type { CreateInput, CreateResult, Task } from "@/lib/tasks/types";

export interface TaskFormProps {
  createTask: (input: CreateInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
}

function Message({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} role="alert" className={id === "title-error" ? "field-message" : "form-message"}>
      {text ? (
        <>
          <span aria-hidden="true">!</span> {text}
        </>
      ) : null}
    </p>
  );
}

export function TaskForm({ createTask, onCreated }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState("");
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const focusButton = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusButton.current && !pending) {
      focusButton.current = false;
      buttonRef.current?.focus();
    }
  }, [pending]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setTitleError("");
    setFormError("");
    setStatus("");
    const invalid = validateTitle(title);
    if (invalid !== null) {
      setTitleError(invalid);
      titleRef.current?.focus();
      return;
    }
    setPending(true);
    let result: CreateResult;
    try {
      result = await createTask({ title, due_date: dueDate || null });
    } catch {
      result = { ok: false, target: "form", message: MESSAGES.saveFailed };
    }
    if (result.ok) {
      onCreated(result.task);
      setTitle("");
      setDueDate("");
      setStatus("Task added.");
      titleRef.current?.focus();
    } else if (result.target === "title") {
      setTitleError(result.message);
      titleRef.current?.focus();
    } else {
      setFormError(result.message);
      focusButton.current = true;
    }
    setPending(false);
  }

  return (
    <form className="task-form card" noValidate onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          ref={titleRef}
          id="title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleError ? "true" : undefined}
          aria-describedby={titleError ? "title-error" : undefined}
        />
        <Message id="title-error" text={titleError} />
      </div>
      <div className="field">
        <label htmlFor="due-date">Due date (optional)</label>
        <input
          id="due-date"
          name="due_date"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>
      <button ref={buttonRef} type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </button>
      <Message id="form-message" text={formError} />
      <p role="status" aria-live="polite" className="visually-hidden">
        {status}
      </p>
    </form>
  );
}
