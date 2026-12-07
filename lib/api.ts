/**
 * Client-importable map of server actions, shaped like the old Convex `api`
 * object so pages can keep `useQuery(api.forms.listForms)`.
 */
import * as forms from "./actions/forms";
import * as hierarchy from "./actions/hierarchy";
import * as imports from "./actions/imports";
import * as library from "./actions/library";
import * as libraryEdit from "./actions/libraryEdit";
import * as lke from "./actions/lke";
import * as search from "./actions/search";
import * as seed from "./actions/seed";
import * as users from "./actions/users";

export const api = {
  forms,
  lke,
  library,
  libraryEdit,
  seed,
  users,
  auth: { listUsers: users.listUsers },
  areas: hierarchy,
  sections: hierarchy,
  questions: hierarchy,
  queries: search,
  csvImport: imports,
  jawabanImport: imports,
};
