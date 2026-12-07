"use client";

import { useMemo } from "react";
import { useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/use-toast";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Library edit actions with toast feedback. Every call refreshes all mounted queries. */
export function useLibraryEdit() {
  const addTag = useMutation(api.libraryEdit.addTag);
  const removeTag = useMutation(api.libraryEdit.removeTag);
  const createCollection = useMutation(api.libraryEdit.createCollection);
  const renameCollection = useMutation(api.libraryEdit.renameCollection);
  const deleteCollection = useMutation(api.libraryEdit.deleteCollection);
  const addToCollection = useMutation(api.libraryEdit.addToCollection);
  const removeFromCollection = useMutation(api.libraryEdit.removeFromCollection);
  const updateSummary = useMutation(api.libraryEdit.updateSummary);

  return useMemo(() => {
    async function go<T>(p: Promise<T | { error: string }>, ok: (r: T) => string): Promise<T | null> {
      try {
        const r = await p;
        if (r && typeof r === "object" && "error" in r) {
          toast({ title: r.error, variant: "destructive" });
          return null;
        }
        toast({ title: ok(r as T) });
        return r as T;
      } catch {
        toast({ title: "Something went wrong. Please try again.", variant: "destructive" });
        return null;
      }
    }
    return {
      addTag: (fileIds: string[], name: string) =>
        go(addTag({ fileIds, name }), (r) => `Tagged ${plural(r.count, "file")} “${r.name}”`),
      removeTag: (fileIds: string[], slug: string, name: string) =>
        go(removeTag({ fileIds, slug }), () => `Removed “${name}” from ${plural(fileIds.length, "file")}`),
      addToCollection: (fileIds: string[], collectionId: string) =>
        go(addToCollection({ collectionId, fileIds }), (r) => `Added ${plural(r.count, "file")} to “${r.name}”`),
      createAndAdd: async (fileIds: string[], name: string) => {
        const c = await go(createCollection({ name }), (r) => `Created folder “${r.name}”`);
        if (c) await go(addToCollection({ collectionId: c.id, fileIds }), (r) => `Added ${plural(r.count, "file")} to “${r.name}”`);
        return c;
      },
      removeFromCollection: (fileIds: string[], collectionId: string, name: string) =>
        go(removeFromCollection({ collectionId, fileIds }), () => `Removed ${plural(fileIds.length, "file")} from “${name}”`),
      updateSummary: (id: string, summary: string) =>
        go(updateSummary({ id, summary }), () => (summary.trim() ? "Description saved" : "Description removed")),
      createCollection: (name: string, parentId?: string | null) =>
        go(createCollection({ name, parentId }), (r) => `Created folder “${r.name}”`),
      renameCollection: (id: string, name: string) => go(renameCollection({ id, name }), (r) => `Renamed to “${r.name}”`),
      deleteCollection: (id: string, name: string) =>
        go(deleteCollection({ id }), () => `Deleted folder “${name}” (the files are still in the library)`),
    };
  }, [addTag, removeTag, createCollection, renameCollection, deleteCollection, addToCollection, removeFromCollection, updateSummary]);
}

/** Downloads library files as one zip (form POST so long selections fit). */
export function downloadZip(ids: string[]) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/library/zip";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "ids";
  input.value = ids.join(",");
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}
