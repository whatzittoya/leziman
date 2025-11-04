/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as areas from "../areas.js";
import type * as auth from "../auth.js";
import type * as csvImport from "../csvImport.js";
import type * as driveImport from "../driveImport.js";
import type * as jawabanImport from "../jawabanImport.js";
import type * as lke from "../lke.js";
import type * as migrations from "../migrations.js";
import type * as mutations from "../mutations.js";
import type * as queries from "../queries.js";
import type * as questions from "../questions.js";
import type * as sections from "../sections.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  areas: typeof areas;
  auth: typeof auth;
  csvImport: typeof csvImport;
  driveImport: typeof driveImport;
  jawabanImport: typeof jawabanImport;
  lke: typeof lke;
  migrations: typeof migrations;
  mutations: typeof mutations;
  queries: typeof queries;
  questions: typeof questions;
  sections: typeof sections;
  users: typeof users;
}>;
declare const fullApiWithMounts: typeof fullApi;

export declare const api: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "internal">
>;

export declare const components: {};
