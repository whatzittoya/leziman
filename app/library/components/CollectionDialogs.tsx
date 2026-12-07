"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type CollectionDialogState =
  | { mode: "new"; parentId: string | null; parentName?: string }
  | { mode: "rename"; id: string; name: string }
  | { mode: "delete"; id: string; name: string; files: number }
  | null;

type Props = {
  state: CollectionDialogState;
  onClose: () => void;
  onSubmit: (value: string) => Promise<unknown>;
};

export function CollectionDialog(props: Props) {
  // Remount the form for each new dialog so its input starts from the right value.
  return <DialogForm key={props.state ? JSON.stringify(props.state) : "closed"} {...props} />;
}

function DialogForm({ state, onClose, onSubmit }: Props) {
  const [value, setValue] = useState(state?.mode === "rename" ? state.name : "");
  const [busy, setBusy] = useState(false);

  const title =
    state?.mode === "new"
      ? state.parentName
        ? `New folder inside “${state.parentName}”`
        : "New folder"
      : state?.mode === "rename"
        ? "Rename folder"
        : `Delete “${state?.mode === "delete" ? state.name : ""}”?`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state?.mode !== "delete" && !value.trim()) return;
    setBusy(true);
    await onSubmit(value.trim());
    setBusy(false);
    onClose();
  };

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {state?.mode === "delete" ? (
              <DialogDescription>
                The folder and any folders inside it are removed. The {state.files} file
                {state.files === 1 ? "" : "s"} in it stay in the library and in any other folders they are in.
              </DialogDescription>
            ) : (
              <DialogDescription>
                {state?.mode === "new"
                  ? "Folders group files for a purpose, such as “Evidence LKE 2025”. One file can be in several folders without being copied."
                  : "The files in it are not changed."}
              </DialogDescription>
            )}
          </DialogHeader>
          {state?.mode !== "delete" && (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Folder name"
              maxLength={120}
              className="mt-4 h-9 w-full rounded-md border border-input px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          )}
          <DialogFooter className="mt-4">
            <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm hover:bg-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || (state?.mode !== "delete" && !value.trim())}
              className={`rounded-md px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 ${
                state?.mode === "delete" ? "bg-destructive hover:bg-red-700" : "bg-primary hover:bg-blue-800"
              }`}
            >
              {state?.mode === "delete" ? "Delete folder" : state?.mode === "rename" ? "Rename" : "Create"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
