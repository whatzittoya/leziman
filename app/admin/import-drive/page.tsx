"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Upload, CheckCircle, AlertCircle, FileText } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

interface ImportResult {
  foldersCreated: number;
  foldersUpdated: number;
  filesProcessed: number;
  submissionsCreated: number;
  submissionsUpdated: number;
  totalRows: number;
}

export default function ImportDrivePage() {
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string>("");
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>("");

  const importDriveCSV = useMutation(api.driveImport.importDriveCSV);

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

      // Parse and preview first 5 rows
      const lines = text.split("\n").filter((line) => line.trim());
      const preview: string[][] = [];
      for (let i = 0; i < Math.min(6, lines.length); i++) {
        const parts = lines[i].split(";");
        preview.push(parts);
      }
      setPreviewRows(preview);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData) {
      setError("Please select a CSV file first");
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
      const importResult = await importDriveCSV({
        data: lines,
      });

      clearInterval(progressInterval);
      setProgress(100);
      setResult(importResult);

      // Reset file
      setCsvFile(null);
      setCsvData("");
      setPreviewRows([]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Import failed");
      setProgress(0);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Import Google Drive CSV" }]} />

      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Import Google Drive Files
        </h1>
      </div>

      <div className="bg-white rounded-lg shadow p-6 space-y-6">
        <div>
          <p className="text-sm text-gray-600 mb-4">
            Upload a CSV file exported from Google Drive that contains folder
            and file information. The CSV should be semicolon-delimited with
            columns: year, parent_id, parent_folder_name_full,
            parent_folder_kode, parent_folder_name, id, local_title, is_folder
          </p>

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
                      Year
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Parent ID
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Local Title
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      ID
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                      Is Folder
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {previewRows.slice(1, 6).map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[0] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900 truncate max-w-xs">
                        {row[1] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[6] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900 truncate max-w-xs">
                        {row[5] || ""}
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-900">
                        {row[7] || ""}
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
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Folders Created</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.foldersCreated}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Folders Updated</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.foldersUpdated}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Files Processed</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.filesProcessed}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Submissions Created</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.submissionsCreated}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Submissions Updated</p>
                <p className="text-lg font-semibold text-gray-900">
                  {result.submissionsUpdated}
                </p>
              </div>
            </div>
            <div className="text-sm text-gray-600">
              Total rows processed: {result.totalRows}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button
            onClick={handleImport}
            disabled={!csvData || importing}
            className="bg-blue-500 hover:bg-blue-600"
          >
            {importing ? "Importing..." : "Import CSV"}
          </Button>
        </div>
      </div>
    </div>
  );
}
