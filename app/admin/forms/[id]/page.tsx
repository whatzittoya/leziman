"use client";

import { useState, useMemo } from "react";
import { useParams } from "next/navigation";
import { useQuery, useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { Plus, Trash2, ArrowUp, ArrowDown, Pencil } from "lucide-react";
import { Breadcrumb } from "../../../components/Breadcrumb";

type ColumnKind = "text" | "textarea" | "attachment" | "select";

export default function FormDetailPage() {
  const params = useParams<{ id: string }>();
  const formId = params.id as Id<"forms">;

  const form = useQuery(api.forms.getForm, { id: formId });
  const columns = useQuery(api.forms.listColumns, { formId });
  const updateForm = useMutation(api.forms.updateForm);
  const upsertColumn = useMutation(api.forms.upsertColumn);
  const deleteColumn = useMutation(api.forms.deleteColumn);
  const reorderColumns = useMutation(api.forms.reorderColumns);

  const [editingForm, setEditingForm] = useState(false);
  const [formDraft, setFormDraft] = useState({
    name: "",
    areaLabel: "",
    sectionLabel: "",
    questionLabel: "",
    description: "",
  });
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [columnDraft, setColumnDraft] = useState<{
    name: string;
    key: string;
    kind: ColumnKind;
    options: string;
    required: boolean;
  }>({
    name: "",
    key: "",
    kind: "text",
    options: "",
    required: false,
  });

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const startEditForm = () => {
    if (!form) return;
    setFormDraft({
      name: form.name,
      areaLabel: form.areaLabel,
      sectionLabel: form.sectionLabel,
      questionLabel: form.questionLabel,
      description: form.description ?? "",
    });
    setEditingForm(true);
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateForm({
      id: formId,
      name: formDraft.name.trim(),
      areaLabel: formDraft.areaLabel.trim(),
      sectionLabel: formDraft.sectionLabel.trim(),
      questionLabel: formDraft.questionLabel.trim(),
      description: formDraft.description.trim() || undefined,
    });
    setEditingForm(false);
  };

  const startAddColumn = () => {
    setEditingColumnId("__new__");
    setColumnDraft({
      name: "",
      key: "",
      kind: "text",
      options: "",
      required: false,
    });
  };

  const startEditColumn = (col: NonNullable<typeof columns>[number]) => {
    setEditingColumnId(col._id);
    setColumnDraft({
      name: col.name,
      key: col.key,
      kind: col.kind as ColumnKind,
      options: col.options ?? "",
      required: col.required,
    });
  };

  const saveColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      formId,
      name: columnDraft.name.trim(),
      key: columnDraft.key.trim() || slugify(columnDraft.name),
      kind: columnDraft.kind,
      options:
        columnDraft.kind === "select"
          ? columnDraft.options.trim() || undefined
          : undefined,
      required: columnDraft.required,
    };
    try {
      if (editingColumnId && editingColumnId !== "__new__") {
        await upsertColumn({
          id: editingColumnId as Id<"form_columns">,
          ...payload,
        });
      } else {
        await upsertColumn(payload);
      }
      setEditingColumnId(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to save column");
    }
  };

  const handleDeleteColumn = async (id: string, name: string) => {
    if (
      confirm(
        `Delete column "${name}"? Values stored under this column will be removed.`,
      )
    ) {
      await deleteColumn({ id: id as Id<"form_columns"> });
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    if (!columns) return;
    const target = idx + dir;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    [next[idx], next[target]] = [next[target], next[idx]];
    await reorderColumns({
      formId,
      orderedIds: next.map((c) => c._id),
    });
  };

  const ordered = useMemo(() => columns ?? [], [columns]);

  if (!form) {
    return <div className="text-zinc-600">Loading form...</div>;
  }

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Forms", href: "/admin/forms" },
          { label: form.name },
        ]}
      />

      <section className="bg-white rounded-lg border border-zinc-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-black">{form.name}</h1>
            <p className="text-sm text-zinc-500 mt-1 font-mono">{form.slug}</p>
            {form.description && (
              <p className="text-sm text-zinc-600 mt-2 max-w-2xl">
                {form.description}
              </p>
            )}
            <p className="text-sm text-zinc-600 mt-3">
              Hierarchy labels:{" "}
              <span className="font-medium">{form.areaLabel}</span> →{" "}
              <span className="font-medium">{form.sectionLabel}</span> →{" "}
              <span className="font-medium">{form.questionLabel}</span>
            </p>
          </div>
          <button
            onClick={startEditForm}
            className="flex items-center gap-2 px-3 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100"
          >
            <Pencil className="w-4 h-4" />
            Edit details
          </button>
        </div>

        {editingForm && (
          <form onSubmit={saveForm} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Name
                </label>
                <input
                  type="text"
                  value={formDraft.name}
                  onChange={(e) =>
                    setFormDraft({ ...formDraft, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Description
                </label>
                <input
                  type="text"
                  value={formDraft.description}
                  onChange={(e) =>
                    setFormDraft({
                      ...formDraft,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Area label
                </label>
                <input
                  type="text"
                  value={formDraft.areaLabel}
                  onChange={(e) =>
                    setFormDraft({ ...formDraft, areaLabel: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Section label
                </label>
                <input
                  type="text"
                  value={formDraft.sectionLabel}
                  onChange={(e) =>
                    setFormDraft({
                      ...formDraft,
                      sectionLabel: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Item label
                </label>
                <input
                  type="text"
                  value={formDraft.questionLabel}
                  onChange={(e) =>
                    setFormDraft({
                      ...formDraft,
                      questionLabel: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingForm(false)}
                className="px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="bg-white rounded-lg border border-zinc-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2 className="text-lg font-semibold text-black">Columns</h2>
            <p className="text-sm text-zinc-600 mt-0.5">
              Define the cells shown on each indicator row. Drag with arrows to
              reorder.
            </p>
          </div>
          <button
            onClick={startAddColumn}
            className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800"
          >
            <Plus className="w-4 h-4" />
            Add column
          </button>
        </div>

        {editingColumnId && (
          <form onSubmit={saveColumn} className="px-6 py-4 border-b border-zinc-200 bg-zinc-50 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Display name
                </label>
                <input
                  type="text"
                  value={columnDraft.name}
                  onChange={(e) =>
                    setColumnDraft({
                      ...columnDraft,
                      name: e.target.value,
                      key:
                        editingColumnId !== "__new__"
                          ? columnDraft.key
                          : slugify(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Key
                </label>
                <input
                  type="text"
                  value={columnDraft.key}
                  onChange={(e) =>
                    setColumnDraft({ ...columnDraft, key: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md font-mono text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Kind
                </label>
                <select
                  value={columnDraft.kind}
                  onChange={(e) =>
                    setColumnDraft({
                      ...columnDraft,
                      kind: e.target.value as ColumnKind,
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white"
                >
                  <option value="text">Text</option>
                  <option value="textarea">Textarea</option>
                  <option value="select">Select</option>
                  <option value="attachment">Attachment</option>
                </select>
              </div>
            </div>
            {columnDraft.kind === "select" && (
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Options (semicolon-delimited)
                </label>
                <input
                  type="text"
                  value={columnDraft.options}
                  onChange={(e) =>
                    setColumnDraft({ ...columnDraft, options: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  placeholder="Open;In Progress;Closed"
                />
              </div>
            )}
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={columnDraft.required}
                onChange={(e) =>
                  setColumnDraft({
                    ...columnDraft,
                    required: e.target.checked,
                  })
                }
              />
              Required
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800"
              >
                {editingColumnId === "__new__" ? "Create column" : "Save column"}
              </button>
              <button
                type="button"
                onClick={() => setEditingColumnId(null)}
                className="px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <table className="w-full">
          <thead className="bg-zinc-50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black w-24">
                Order
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Name
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Key
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Kind
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Options
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Required
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-black">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {ordered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  No columns yet. Add at least one to define what users fill in.
                </td>
              </tr>
            )}
            {ordered.map((col, idx) => (
              <tr key={col._id} className="border-t border-zinc-200">
                <td className="px-4 py-2">
                  <div className="flex gap-1">
                    <button
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded hover:bg-zinc-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => move(idx, 1)}
                      disabled={idx === ordered.length - 1}
                      className="p-1 rounded hover:bg-zinc-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3 text-zinc-800">{col.name}</td>
                <td className="px-4 py-3 text-zinc-600 font-mono text-sm">
                  {col.key}
                </td>
                <td className="px-4 py-3 text-zinc-700 capitalize">{col.kind}</td>
                <td className="px-4 py-3 text-zinc-600 text-sm">
                  {col.options ?? ""}
                </td>
                <td className="px-4 py-3 text-zinc-700">
                  {col.required ? "Yes" : "No"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => startEditColumn(col)}
                      className="p-2 text-zinc-600 hover:bg-zinc-100 rounded"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteColumn(col._id, col.name)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
