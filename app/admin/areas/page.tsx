"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id, Doc } from "@/convex/_generated/dataModel";
import { Plus, Trash2, Edit } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function AreasPage() {
  const [showForm, setShowForm] = useState(false);
  const [selectedType, setSelectedType] = useState<"pemenuhan" | "reform">(
    "pemenuhan"
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    type: "pemenuhan" as "pemenuhan" | "reform",
    kode: 1,
  });

  const areas = useQuery(api.areas.listAreas, { type: selectedType });
  const createArea = useMutation(api.areas.createArea);
  const updateArea = useMutation(api.areas.updateArea);
  const deleteArea = useMutation(api.areas.deleteArea);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingId) {
        await updateArea({
          id: editingId as Id<"areas">,
          name: formData.name,
          kode: formData.kode,
        });
      } else {
        await createArea(formData);
      }
      setShowForm(false);
      setEditingId(null);
      setFormData({ name: "", type: "pemenuhan", kode: 1 });
    } catch (error) {
      alert(error instanceof Error ? error.message : "An error occurred");
    }
  };

  const handleEdit = (area: Doc<"areas">) => {
    setEditingId(area._id);
                setFormData({ name: area.name, type: area.type, kode: area.kode || 1 });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this area?")) {
      await deleteArea({ id: id as Id<"areas"> });
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ name: "", type: selectedType, kode: 1 });
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Areas" }]} />
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Manage Areas
        </h1>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingId(null);
            setFormData({ name: "", type: selectedType, kode: 1 });
          }}
          className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Area
        </button>
      </div>

      <div className="flex gap-4">
        <button
          onClick={() => setSelectedType("pemenuhan")}
          className={`px-4 py-2 rounded-md ${
            selectedType === "pemenuhan"
              ? "bg-black text-white"
              : "bg-zinc-200 text-zinc-700"
          }`}
        >
          Pemenuhan
        </button>
        <button
          onClick={() => setSelectedType("reform")}
          className={`px-4 py-2 rounded-md ${
            selectedType === "reform"
              ? "bg-black text-white"
              : "bg-zinc-200 text-zinc-700"
          }`}
        >
          Reform
        </button>
      </div>

      {showForm && (
        <div className="bg-white p-6 rounded-lg border border-zinc-200">
          <h2 className="text-lg font-semibold mb-4 text-black">
            {editingId ? "Edit Area" : "Add Area"}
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
                Type
              </label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData({ ...formData, type: e.target.value as "pemenuhan" | "reform" })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
              >
                <option value="pemenuhan">Pemenuhan</option>
                <option value="reform">Reform</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Kode (Number)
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
                className="px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors"
              >
                {editingId ? "Update" : "Create"}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100 transition-colors"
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
                Type
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Kode
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {areas?.map((area) => (
              <tr
                key={area._id}
                className="border-t border-zinc-200"
              >
                <td className="px-4 py-3 text-zinc-700">
                  {area.name}
                </td>
                <td className="px-4 py-3 text-zinc-700 uppercase">
                  {area.type}
                </td>
                <td className="px-4 py-3 text-zinc-700 font-mono">
                  {area.type === "pemenuhan" ? "I" : "II"}.{area.kode}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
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
