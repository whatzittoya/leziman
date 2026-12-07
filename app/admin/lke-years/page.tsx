"use client";

import { useQuery, useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function YearsPage() {
  const forms = useQuery(api.forms.listForms);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const years = useQuery(
    api.lke.getAllYears,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );
  const createYear = useMutation(api.lke.createYear);
  const toggleYearStatus = useMutation(api.lke.toggleYearStatus);
  const deleteYear = useMutation(api.lke.deleteYear);

  const [newYear, setNewYear] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreateYear = async () => {
    const yearNum = parseInt(newYear);
    if (!yearNum) {
      alert("Enter a valid year");
      return;
    }
    if (!selectedFormId) return;
    setCreating(true);
    try {
      await createYear({
        formId: selectedFormId as Id<"forms">,
        year: yearNum,
        isOpen: false,
      });
      setNewYear("");
    } catch (error) {
      console.error(error);
      alert("Failed to create year");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (yearId: string, checked: boolean) => {
    try {
      await toggleYearStatus({
        yearId: yearId as Id<"lke_years">,
        isOpen: checked,
      });
    } catch (error) {
      alert("Failed to update year status: " + (error as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-black">Year Management</h1>
        <p className="text-zinc-600">
          Each form has its own year cycles. Toggle which year is open for
          submission.
        </p>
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

      <Card>
        <CardHeader>
          <CardTitle>Add new year</CardTitle>
          <CardDescription>Create a year cycle for the selected form</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              type="number"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              placeholder="e.g. 2025"
              className="w-48"
            />
            <Button onClick={handleCreateYear} disabled={creating || !selectedFormId}>
              <Plus className="w-4 h-4 mr-2" />
              Add year
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Existing years</CardTitle>
          <CardDescription>Toggle which years accept new submissions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {!years || years.length === 0 ? (
              <p className="text-zinc-600">No years configured yet</p>
            ) : (
              years.map((year) => (
                <div
                  key={year._id}
                  className="flex items-center justify-between p-4 border border-zinc-200 rounded-lg"
                >
                  <div>
                    <h3 className="font-semibold text-black">{year.year}</h3>
                    <p className="text-sm text-zinc-600">
                      Created: {new Date(year.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span
                      className={`px-3 py-1 rounded text-sm ${
                        year.isOpen
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {year.isOpen ? "Open" : "Closed"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-zinc-600">Status</span>
                      <Switch
                        checked={year.isOpen}
                        onCheckedChange={(checked) => handleToggleStatus(year._id, checked)}
                      />
                    </div>
                    <button
                      onClick={async () => {
                        if (confirm(`Delete year ${year.year}?`)) {
                          await deleteYear({ yearId: year._id as Id<"lke_years"> });
                        }
                      }}
                      className="p-2 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
