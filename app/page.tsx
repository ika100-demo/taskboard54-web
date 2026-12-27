import { listTasks } from "@/lib/tasks/api";

import { TaskBoard } from "./_components/task-board";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const result = await listTasks();
  return (
    <main id="main-content">
      <h1 className="section-title page-title">Task board</h1>
      <TaskBoard initial={result} />
    </main>
  );
}
