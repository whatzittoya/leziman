"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function LKEYearsPage() {
  const years = useQuery(api.lke.getAllYears);
  const createYear = useMutation(api.lke.createYear);
  const toggleYearStatus = useMutation(api.lke.toggleYearStatus);

  const [newYear, setNewYear] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreateYear = async () => {
    const yearNum = parseInt(newYear);
    if (!yearNum) {
      alert("Please enter a valid year");
      return;
    }

    setCreating(true);
    try {
      await createYear({ year: yearNum, isOpen: false });
      setNewYear("");
    } catch (error) {
      console.error("Failed to create year:", error);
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
      console.error("Failed to toggle status:", error);
      alert("Failed to update year status: " + (error as Error).message);
    }
  };

  if (!years) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-zinc-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-black">
          LKE Years Management
        </h1>
        <p className="text-zinc-600">
          Manage years available for evaluation submission
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add New Year</CardTitle>
          <CardDescription>
            Create a new year for LKE submissions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              type="number"
              value={newYear}
              onChange={(e) => setNewYear(e.target.value)}
              placeholder="e.g., 2025"
              className="w-48"
            />
            <Button onClick={handleCreateYear} disabled={creating}>
              <Plus className="w-4 h-4 mr-2" />
              Add Year
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Existing Years</CardTitle>
          <CardDescription>
            Toggle which years are open for submission
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {years.length === 0 ? (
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
                        onCheckedChange={(checked) => {
                          handleToggleStatus(year._id, checked);
                        }}
                      />
                    </div>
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
