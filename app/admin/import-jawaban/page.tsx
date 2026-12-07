"use client";

import { useState, useEffect } from "react";
import { useMutation, useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { Upload, CheckCircle, AlertCircle, FileText } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ImportResult {
  updated: number;
  created: number;
  skipped: number;
  totalRows?: number;
  errors: string[];
}

export default function ImportSubmissionsPage() {
  const forms = useQuery(api.forms.listForms);
  const users = useQuery(api.auth.listUsers);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const columns = useQuery(
    api.forms.listColumns,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>("");

  const importSubmissionsCSV = useMutation(api.jawabanImport.importSubmissionsCSV);

  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".csv")) {
      setError("Please upload a CSV file");
      return;
    }
    setCsvFile(file);
    setError("");
    setResult(null);
    const reader = new FileReader();
    reader.onload = (event) => setCsvData((event.target?.result as string) ?? "");
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData || !selectedFormId || !selectedUserId) {
      setError("Select a form, user, and CSV file");
      return;
    }
    try {
      setImporting(true);
      setProgress(0);
      setError("");
      setResult(null);
      const progressInterval = setInterval(() => {
        setProgress((p) => (p >= 90 ? 90 : p + 10));
      }, 200);

      const lines = csvData.split("\n").filter((l) => l.trim());
      const importResult = await importSubmissionsCSV({
        formId: selectedFormId as Id<"forms">,
        userId: selectedUserId as Id<"users">,
        data: lines,
      });
      clearInterval(progressInterval);
      setProgress(100);
      setResult(importResult);
      setCsvFile(null);
      setCsvData("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Import failed");
      setProgress(0);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Import submissions" }]} />
      <h1 className="text-2xl font-semibold text-black">Import submissions CSV</h1>

      {forms && forms.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 text-sm text-amber-800">
          No forms exist yet. Create one under <strong>Admin → Forms</strong> first.
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-6 space-y-6">
        <p className="text-sm text-gray-600">
          CSV is semicolon-delimited. Required header columns (in order):
          <code className="font-mono bg-gray-100 px-1 mx-1 rounded">
            year;kode_area;kode_section;kode_question
          </code>
          followed by one column per form column key (must match the form&apos;s
          configured column keys). The form&apos;s column keys are shown below.
        </p>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium text-gray-700">Form</label>
            <Select value={selectedFormId ?? ""} onValueChange={setSelectedFormId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a form" />
              </SelectTrigger>
              <SelectContent>
                {forms?.map((f) => (
                  <SelectItem key={f._id} value={f._id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">User</label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a user" />
              </SelectTrigger>
              <SelectContent>
                {users?.map((u) => (
                  <SelectItem key={u._id} value={u._id}>
                    {u.username} ({u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {columns && columns.length > 0 && (
          <div className="bg-zinc-50 border border-zinc-200 rounded-md p-3 text-xs text-zinc-700">
            <p className="font-medium text-zinc-800 mb-1">Column keys for this form:</p>
            <code className="font-mono">
              {columns.map((c) => c.key).join(";")}
            </code>
          </div>
        )}

        <div className="flex items-center gap-4">
          <label
            htmlFor="csv-upload"
            className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg cursor-pointer hover:bg-blue-600"
          >
            <Upload className="w-4 h-4" />
            Select CSV file
          </label>
          <input
            id="csv-upload"
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            disabled={importing}
            className="hidden"
          />
          {csvFile && (
            <span className="text-sm text-gray-600 flex items-center gap-2">
              <FileText className="w-4 h-4" />
              {csvFile.name}
            </span>
          )}
        </div>

        {error && (
          <div className="flex items-center p-3 text-sm rounded-md bg-red-50 text-red-600">
            <AlertCircle className="w-4 h-4 mr-2" />
            {error}
          </div>
        )}
        {importing && (
          <div className="space-y-2">
            <Progress value={progress} className="h-2" />
            <p className="text-sm text-center text-muted-foreground">Importing... {progress}%</p>
          </div>
        )}
        {result && (
          <div className="space-y-3 p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-center gap-2 text-green-700 font-semibold">
              <CheckCircle className="w-5 h-5" />
              <span>Import complete</span>
            </div>
            <div className="grid grid-cols-4 gap-4 text-sm">
              <Stat label="Updated" value={result.updated} />
              <Stat label="Created" value={result.created} />
              <Stat label="Skipped" value={result.skipped} />
              <Stat label="Total rows" value={result.totalRows ?? 0} />
            </div>
            {result.errors.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-red-700 mb-2">
                  Errors ({result.errors.length}):
                </p>
                <div className="max-h-64 overflow-y-auto border border-red-200 rounded p-3 bg-red-50">
                  <ul className="list-disc list-inside text-sm text-red-600 space-y-1">
                    {result.errors.map((err, idx) => (
                      <li key={idx} className="break-words">
                        {err}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            onClick={handleImport}
            disabled={!csvData || importing || !selectedUserId || !selectedFormId}
          >
            {importing ? "Importing..." : "Import CSV"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-gray-600">{label}</p>
      <p className="text-lg font-semibold text-gray-900">{value}</p>
    </div>
  );
}
