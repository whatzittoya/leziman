"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { Plus, Pencil, Trash2, ExternalLink, RotateCcw } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function FormsAdminPage() {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    slug: "",
    description: "",
    areaLabel: "Area",
    sectionLabel: "Section",
    questionLabel: "Item",
  });

  const forms = useQuery(api.forms.listForms);
  const createForm = useMutation(api.forms.createForm);
  const updateForm = useMutation(api.forms.updateForm);
  const deleteForm = useMutation(api.forms.deleteForm);
  const seedDefault = useMutation(api.seed.seedDefaultForm);
  const resetToDefault = useMutation(api.seed.resetToDefault);

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formData.name.trim(),
        slug: formData.slug.trim() || slugify(formData.name),
        description: formData.description.trim() || undefined,
        areaLabel: formData.areaLabel.trim() || "Area",
        sectionLabel: formData.sectionLabel.trim() || "Section",
        questionLabel: formData.questionLabel.trim() || "Item",
      };
      if (editingId) {
        await updateForm({ id: editingId as Id<"forms">, ...payload });
      } else {
        await createForm(payload);
      }
      resetFormState();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to save form");
    }
  };

  const resetFormState = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      name: "",
      slug: "",
      description: "",
      areaLabel: "Area",
      sectionLabel: "Section",
      questionLabel: "Item",
    });
  };

  const handleEdit = (form: NonNullable<typeof forms>[number]) => {
    setEditingId(form._id);
    setFormData({
      name: form.name,
      slug: form.slug,
      description: form.description ?? "",
      areaLabel: form.areaLabel,
      sectionLabel: form.sectionLabel,
      questionLabel: form.questionLabel,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string, name: string) => {
    if (
      confirm(
        `Delete form "${name}"? This removes its areas, sections, indicators, columns, years, files, and folders.`,
      )
    ) {
      await deleteForm({ id: id as Id<"forms"> });
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Forms" }]} />
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-semibold text-black">Forms</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Each form is a separate tab in the user view, with its own hierarchy
            labels, columns, indicators, and year cycles.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              if (
                confirm(
                  "Seed a default form (skipped if one already exists)?",
                )
              ) {
                await seedDefault();
              }
            }}
            className="flex items-center gap-2 px-3 py-2 border border-zinc-300 text-zinc-700 rounded-md hover:bg-zinc-100"
          >
            <Plus className="w-4 h-4" />
            Seed default
          </button>
          <button
            onClick={async () => {
              if (
                confirm(
                  "Wipe ALL forms, areas, sections, indicators, submissions, files, folders, years, and re-create a default form? This cannot be undone.",
                )
              ) {
                await resetToDefault({ confirm: "YES" });
              }
            }}
            className="flex items-center gap-2 px-3 py-2 border border-red-300 text-red-700 rounded-md hover:bg-red-50"
          >
            <RotateCcw className="w-4 h-4" />
            Reset everything
          </button>
          <button
            onClick={() => {
              setShowForm(true);
              setEditingId(null);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Form
          </button>
        </div>
      </div>

      {showForm && (
        <div className="bg-white p-6 rounded-lg border border-zinc-200">
          <h2 className="text-lg font-semibold mb-4 text-black">
            {editingId ? "Edit form" : "Create form"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      name: e.target.value,
                      slug: editingId ? formData.slug : slugify(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Slug
                </label>
                <input
                  type="text"
                  value={formData.slug}
                  onChange={(e) =>
                    setFormData({ ...formData, slug: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-zinc-300 rounded-md font-mono text-sm"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 text-zinc-700">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                rows={2}
                className="w-full px-3 py-2 border border-zinc-300 rounded-md"
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1 text-zinc-700">
                  Area label
                </label>
                <input
                  type="text"
                  value={formData.areaLabel}
                  onChange={(e) =>
                    setFormData({ ...formData, areaLabel: e.target.value })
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
                  value={formData.sectionLabel}
                  onChange={(e) =>
                    setFormData({ ...formData, sectionLabel: e.target.value })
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
                  value={formData.questionLabel}
                  onChange={(e) =>
                    setFormData({ ...formData, questionLabel: e.target.value })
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
                {editingId ? "Save" : "Create"}
              </button>
              <button
                type="button"
                onClick={resetFormState}
                className="px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg border border-zinc-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-zinc-50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Name
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Slug
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Labels
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Description
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-black">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {forms?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                  No forms yet. Click <strong>Add Form</strong> to create one,
                  or <strong>Seed default</strong> for a starter.
                </td>
              </tr>
            )}
            {forms?.map((f) => (
              <tr key={f._id} className="border-t border-zinc-200">
                <td className="px-4 py-3 text-zinc-800 font-medium">{f.name}</td>
                <td className="px-4 py-3 text-zinc-600 font-mono text-sm">
                  {f.slug}
                </td>
                <td className="px-4 py-3 text-sm text-zinc-600">
                  {f.areaLabel} → {f.sectionLabel} → {f.questionLabel}
                </td>
                <td className="px-4 py-3 text-sm text-zinc-600 max-w-xs truncate">
                  {f.description ?? ""}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2 justify-end">
                    <Link
                      href={`/admin/forms/${f._id}`}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                      title="Manage columns"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                    <button
                      onClick={() => handleEdit(f)}
                      className="p-2 text-zinc-600 hover:bg-zinc-100 rounded"
                      title="Edit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(f._id, f.name)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
