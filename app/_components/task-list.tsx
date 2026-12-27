import { MESSAGES } from "@/lib/tasks/messages";
import type { ListResult } from "@/lib/tasks/types";

export interface TaskListProps {
  result: ListResult;
}

export function TaskList({ result }: TaskListProps) {
  if (!result.ok) {
    return (
      <p role="status" className="list-note list-note-error">
        <span aria-hidden="true">!</span> {MESSAGES.loadFailed}
      </p>
    );
  }
  if (result.tasks.length === 0) {
    return <p className="list-empty">{MESSAGES.empty}</p>;
  }
  return (
    <ol className="task-list" aria-labelledby="tasks-title">
      {result.tasks.map((task) => (
        <li key={task.id} className="task-row">
          <span className="task-title">{task.title}</span>
          {task.due_date ? (
            <time className="task-due" dateTime={task.due_date}>
              {task.due_date}
            </time>
          ) : (
            <span className="task-due task-due-none">{MESSAGES.noDueDate}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
