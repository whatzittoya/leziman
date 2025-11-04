"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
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
  totalRows: number;
  errors: string[];
}

export default function ImportJawabanPage() {
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string>("");
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>("");

  const users = useQuery(api.auth.listUsers);
  const importJawabanCSV = useMutation(api.jawabanImport.importJawabanCSV);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check if it's a CSV file
    if (!file.name.endsWith(".csv")) {
      setError("Please upload a CSV file");
      return;
    }

    setCsvFile(file);
    setError("");
    setResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvData(text);

      // Parse CSV with proper handling of quoted multi-line fields
      const parseCSVRows = (data: string[]): string[][] => {
        const rows: string[][] = [];
        const fullText = data.join("\n");
        const fields: string[] = [];
        let currentField = "";
        let insideQuotes = false;
        let i = 0;

        while (i < fullText.length) {
          const char = fullText[i];
          const nextChar = i + 1 < fullText.length ? fullText[i + 1] : null;

          if (char === '"') {
            if (insideQuotes) {
              if (nextChar === '"') {
                currentField += '"';
                i += 2;
                continue;
              } else {
                insideQuotes = false;
                i++;
                continue;
              }
            } else {
              insideQuotes = true;
              i++;
              continue;
            }
          }

          if (insideQuotes) {
            currentField += char;
            i++;
          } else {
            if (char === ";") {
              fields.push(currentField.trim());
              currentField = "";
              i++;
            } else if (char === "\n" || char === "\r") {
              if (currentField !== "" || fields.length > 0) {
                fields.push(currentField);
                currentField = "";
              }

              if (fields.length >= 14) {
                const trimmedFields = fields.slice(0, 14).map((f) => f.trim());
                rows.push(trimmedFields);
              }

              fields.splice(0, fields.length);

              if (char === "\r" && nextChar === "\n") {
                i += 2;
              } else {
                i++;
              }
            } else {
              currentField += char;
              i++;
            }
          }
        }

        if (currentField !== "" || fields.length > 0) {
          fields.push(currentField);
          if (fields.length >= 14) {
            const trimmedFields = fields.slice(0, 14).map((f) => f.trim());
            rows.push(trimmedFields);
          }
        }

        return rows;
      };

      // Parse and preview first 5 rows
      const lines = text.split("\n");
      const parsedRows = parseCSVRows(lines);
      const preview = parsedRows.slice(0, 6); // Header + 5 rows
      setPreviewRows(preview);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData) {
      setError("Please select a CSV file first");
      return;
    }

    if (!selectedUserId) {
      setError("Please select a user");
      return;
    }

    try {
      setImporting(true);
      setProgress(0);
      setError("");
      setResult(null);

      // Simulate progress
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 200);

      // Parse CSV rows (semicolon-delimited)
      const lines = csvData.split("\n").filter((line) => line.trim());

      // Call mutation
      const importResult = await importJawabanCSV({
        data: lines,
        userId: selectedUserId as any, // eslint-disable-line
      });

      clearInterval(progressInterval);
      setProgress(100);
      setResult(importResult);

      // Reset file
      setCsvFile(null);
      setCsvData("");
      setPreviewRows([]);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Import failed");
      setProgress(0);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Import Jawaban CSV" }]} />

      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Import Jawaban & Keterangan
        </h1>
      </div>

      <div className="bg-white rounded-lg shadow p-6 space-y-6">
        <div>
          <p className="text-sm text-gray-600 mb-4">
            Upload a CSV file that contains jawaban and keterangan data. The CSV
            should be semicolon-delimited with columns: Tahun, kode-type, type,
            kode-area, area, kode-section, section, bobot, kode-pertanyaan,
            pertanyaan, keterangan, pilihan_pertanyaan, Jawaban, Keterangan
          </p>

          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <label
                htmlFor="csv-upload"
                className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg cursor-pointer hover:bg-blue-600 transition-colors"
              >
                <Upload className="w-4 h-4" />
                Select CSV File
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

            <div className="flex items-center gap-4">
              <label className="text-sm font-medium text-gray-700">
                Select User:
              </label>
              <Select
                value={selectedUserId}
                onValueChange={setSelectedUserId}
                disabled={importing}
              >
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Select a user" />
                </SelectTrigger>
                <SelectContent>
                  {users?.map((user) => (
                    <SelectItem key={user._id} value={user._id}>
                      {user.username} ({user.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center p-3 text-sm rounded-md bg-red-50 text-red-600">
            <AlertCircle className="w-4 h-4 mr-2" />
            <span>{error}</span>
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-700">
              Preview (first 5 rows):
            </h3>
            <div className="overflow-x-auto border rounded-lg">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Tahun
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      kode-type
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      kode-area
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      kode-section
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      kode-pertanyaan
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Jawaban
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Keterangan
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {previewRows.slice(1, 6).map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[0] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[1] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[3] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[5] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[8] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900 max-w-xs truncate">
                        {row[12] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900 max-w-xs truncate">
                        {row[13] || ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {importing && (
          <div className="space-y-2">
            <Progress value={progress} className="h-2" />
            <p className="text-sm text-center text-muted-foreground">
              Importing... {progress}%
            </p>
          </div>
        )}

        {result && (
          <div className="space-y-3 p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-center gap-2 text-green-700 font-semibold">
              <CheckCircle className="w-5 h-5" />
              <span>Import completed successfully!</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Updated</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.updated}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Created</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.created}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Skipped</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.skipped}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Total Rows</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.totalRows}
                </p>
              </div>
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
            disabled={!csvData || importing || !selectedUserId}
            className="bg-blue-500 hover:bg-blue-600"
          >
            {importing ? "Importing..." : "Import CSV"}
          </Button>
        </div>
      </div>
    </div>
  );
}
