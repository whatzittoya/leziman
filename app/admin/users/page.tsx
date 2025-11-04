"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id, Doc } from "@/convex/_generated/dataModel";
import { Plus, Trash2, Edit } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function UsersPage() {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    role: "user" as "admin" | "user",
  });

  const users = useQuery(api.auth.listUsers);
  const createUser = useMutation(api.users.createUser);
  const updateUser = useMutation(api.users.updateUser);
  const deleteUser = useMutation(api.users.deleteUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingId) {
        await updateUser({ id: editingId as Id<"users">, ...formData });
      } else {
        await createUser(formData);
      }
      setShowForm(false);
      setEditingId(null);
      setFormData({ username: "", password: "", role: "user" });
    } catch (error) {
      alert(error instanceof Error ? error.message : "An error occurred");
    }
  };

  const handleEdit = (user: Omit<Doc<"users">, "password">) => {
    setEditingId(user._id);
    setFormData({ username: user.username, password: "", role: user.role });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this user?")) {
      await deleteUser({ id: id as Id<"users"> });
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ username: "", password: "", role: "user" });
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Users" }]} />
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Manage Users
        </h1>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingId(null);
            setFormData({ username: "", password: "", role: "user" });
          }}
          className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add User
        </button>
      </div>

      {showForm && (
        <div className="bg-white p-6 rounded-lg border border-zinc-200">
          <h2 className="text-lg font-semibold mb-4 text-black">
            {editingId ? "Edit User" : "Add User"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Username
              </label>
              <input
                type="text"
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Password
              </label>
              <input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
                required={!editingId}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2 text-zinc-700">
                Role
              </label>
              <select
                value={formData.role}
                onChange={(e) =>
                  setFormData({ ...formData, role: e.target.value as "admin" | "user" })
                }
                className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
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
                Username
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Role
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-black">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {users?.map((user) => (
              <tr
                key={user._id}
                className="border-t border-zinc-200"
              >
                <td className="px-4 py-3 text-zinc-700">
                  {user.username}
                </td>
                <td className="px-4 py-3 text-zinc-700 uppercase">
                  {user.role}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEdit(user)}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(user._id)}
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
