/** Client-side types for data returned by the server actions (replaces convex/_generated/dataModel). */
import type { listAreas } from "./actions/hierarchy";
import type { listForms, listColumns } from "./actions/forms";
import type { listUsers } from "./actions/users";

export type Id<_T extends string = string> = string;

type Row<F extends (...a: never[]) => Promise<unknown[]>> = Awaited<ReturnType<F>>[number];

type Docs = {
  areas: Row<typeof listAreas>;
  forms: Row<typeof listForms>;
  form_columns: Row<typeof listColumns>;
  users: Row<typeof listUsers>;
};

export type Doc<T extends keyof Docs> = Docs[T];
