import type { StartStep } from "design-system";
import source from "../../../../docs/getting-started.json";
import type { Language } from "../language/messages.ts";
import type { AppState } from "./context.ts";
import { href, type Route } from "./routes.ts";

/**
 * Getting started on Today: the steps of docs/getting-started.json, each done
 * by the data. An application admin sees them until they are done or hidden;
 * the agent walks the person through the same steps after an adoption
 * (docs/adoption.md).
 */
type Words = { title: string; text: string; action?: string; prompt?: string };
type Entry = { id: string; page?: "projects"; cs: Words; en: Words };

export function doneSteps(app: Pick<AppState, "catalog" | "people">): Record<string, boolean> {
  return {
    projects: app.catalog.clients.length > 0 && app.catalog.projects.length > 0,
    first: app.people.length > 0,
    team: app.people.length > 1,
  };
}

export function startSteps(
  app: Pick<AppState, "catalog" | "people">,
  language: Language,
): StartStep[] {
  const done = doneSteps(app);
  return (source.steps as Entry[]).map((entry) => {
    const words = entry[language];
    const route: Route | null = entry.page ? { page: entry.page } : null;
    return {
      id: entry.id,
      title: words.title,
      text: words.text,
      done: done[entry.id] ?? false,
      ...(route && words.action ? { action: { label: words.action, href: href(route) } } : {}),
      ...(words.prompt ? { prompt: words.prompt } : {}),
    };
  });
}
