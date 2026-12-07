"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id, Doc } from "@/lib/db-types";
import { Plus, Trash2, Edit } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function AreasPage() {
  const forms = useQuery(api.forms.listForms);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: "", kode: 1 });

  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const areas = useQuery(
    api.areas.listAreas,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );
  const createArea = useMutation(api.areas.createArea);
  const updateArea = useMutation(api.areas.updateArea);
  const deleteArea = useMutation(api.areas.deleteArea);

  const currentForm = forms?.find((f) => f._id === selectedFormId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFormId) return;
    try {
      if (editingId) {
        await updateArea({
          id: editingId as Id<"areas">,
          name: formData.name,
          kode: formData.kode,
        });
      } else {
        await createArea({
          formId: selectedFormId as Id<"forms">,
          name: formData.name,
          kode: formData.kode,
        });
      }
      handleCancel();
    } catch (error) {
      alert(error instanceof Error ? error.message : "An error occurred");
    }
  };

  const handleEdit = (area: Doc<"areas">) => {
    setEditingId(area._id);
    setFormData({ name: area.name, kode: area.kode || 1 });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm("Delete this area and all of its sections/indicators?")) {
      await deleteArea({ id: id as Id<"areas"> });
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ name: "", kode: 1 });
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Areas" }]} />
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Manage {currentForm?.areaLabel ?? "Areas"}
        </h1>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingId(null);
            setFormData({ name: "", kode: (areas?.length ?? 0) + 1 });
          }}
          disabled={!selectedFormId}
          className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Add {currentForm?.areaLabel ?? "Area"}
        </button>
      </div>

      {forms && forms.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 text-sm text-amber-800">
          No forms exist yet. Create one under <strong>Admin → Forms</strong>{" "}
          first.
        </div>
      )}

      {forms && forms.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {forms.map((f) => (
            <button
              key={f._id}
              onClick={() => setSelectedFormId(f._id)}
              className={`px-4 py-2 rounded-md ${
                selectedFormId === f._id
                  ? "bg-black text-white"
                  : "bg-zinc-200 text-zinc-700"
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

      {showForm && currentForm && (
        <div className="bg-white p-6 rounded-lg border border-zinc-200">
          <h2 className="text-lg font-semibold mb-4 text-black">
            {editingId ? "Edit" : "Add"} {currentForm.areaLabel}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Kode (number)
              </label>
              <input
                type="number"
                value={formData.kode}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    kode: parseInt(e.target.value) || 1,
                  })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
                min="1"
                required
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800"
              >
                {editingId ? "Update" : "Create"}
              </button>
              <button
                type="button"
                onClick={handleCancel}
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
                Kode
              </th>
              <th className="px-4 py-3 text-right text-sm font-semibold text-black">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {(!areas || areas.length === 0) && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-zinc-500">
                  No {currentForm?.areaLabel?.toLowerCase() ?? "areas"} yet.
                </td>
              </tr>
            )}
            {areas?.map((area) => (
              <tr key={area._id} className="border-t border-zinc-200">
                <td className="px-4 py-3 text-zinc-700">{area.name}</td>
                <td className="px-4 py-3 text-zinc-700 font-mono">{area.kode}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={() => handleEdit(area)}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(area._id)}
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
      </div>
    </div>
  );
}
