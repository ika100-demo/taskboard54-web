// Project-owned: wires the create form to the contract check (tests/contract.test.ts, spec 110).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import { TaskForm } from "@/app/_components/task-form";
import type { ContractAdapter } from "@/lib/contract/engine";
import { mapCreateResponse, validateCreate } from "@/lib/tasks/rules";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => validateCreate(body),
  showResponse: async (_endpoint, response) => {
    try {
      render(
        createElement(TaskForm, {
          createTask: async () => mapCreateResponse(response.status, response.body),
          onCreated: () => {},
        }),
      );
      fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
        target: { value: "Buy milk" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      const text = (id: string) => document.getElementById(id)?.textContent?.replace(/^!\s*/, "") ?? "";
      await waitFor(() => {
        if (!text("title-error") && !text("form-message")) throw new Error("nothing shown yet");
      });
      const title = text("title-error");
      const form = text("form-message");
      const fields: Record<string, string> = title ? { title } : {};
      return { fields, form: form || undefined };
    } finally {
      cleanup();
    }
  },
};
