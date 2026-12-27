"use client";

import { useState } from "react";

import { createTaskAction } from "@/app/actions";
import type { ListResult, Task } from "@/lib/tasks/types";

import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

export interface TaskBoardProps {
  initial: ListResult;
}

export function TaskBoard({ initial }: TaskBoardProps) {
  const [result, setResult] = useState<ListResult>(initial);

  function onCreated(task: Task) {
    // A failed first load stays as it is: one created task is not "every task".
    setResult((current) => (current.ok ? { ok: true, tasks: [...current.tasks, task] } : current));
  }

  return (
    <>
      <section className="section" aria-labelledby="add-title">
        <div className="section-head">
          <h2 id="add-title" className="section-title">
            Add a task
          </h2>
        </div>
        <TaskForm createTask={createTaskAction} onCreated={onCreated} />
      </section>
      <section className="section" aria-labelledby="tasks-title">
        <div className="section-head">
          <h2 id="tasks-title" className="section-title">
            Tasks
          </h2>
        </div>
        <TaskList result={result} />
      </section>
    </>
  );
}
