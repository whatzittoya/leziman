"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Papa from "papaparse";
import { Upload, Download, Trash2 } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function IndicatorsPage() {
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string>("");
  const [showPreview, setShowPreview] = useState(false);
  const [selectedArea, setSelectedArea] = useState<string>("");
  const [selectedType, setSelectedType] = useState<"pemenuhan" | "reform">(
    "pemenuhan"
  );

  const areas = useQuery(api.areas.listAreas, { type: selectedType });
  const sections = useQuery(
    api.sections.listSections,
    selectedArea ? { areaId: selectedArea as Id<"areas"> } : "skip"
  );
  const importFromCSV = useMutation(api.csvImport.importFromCSV);
  const deleteSection = useMutation(api.sections.deleteSection);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setCsvData(text);
      setShowPreview(true);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData) return;

    try {
      // Parse CSV and send to backend
      Papa.parse(csvData, {
        header: true,
        complete: async (results) => {
          const rows = results.data as Record<string, string>[];

          // Convert to CSV rows for backend
          const csvRows = rows.map((row) => Object.values(row).join(","));

          await importFromCSV({
            data: [Object.keys(rows[0]).join(","), ...csvRows],
          });
          alert("Import successful!");
          setCsvFile(null);
          setCsvData("");
          setShowPreview(false);
        },
      });
    } catch (error) {
      alert(`Import failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const handleExportTemplate = () => {
    const template = [
      "kode-type,type,kode-area,area,kode-section,section,bobot,kode-pertanyaan,pertanyaan,keterangan,pilihan_pertanyaan",
      "I,PEMENUHAN,1,MANAJEMEN PERUBAHAN,i,Penyusunan,1,a,Unit kerja tel,Ya jika Tim te,Ya/Tidak",
    ].join("\n");

    const blob = new Blob([template], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zi_indicators_template.csv";
    a.click();
  };

  const handleDeleteSection = async (id: string) => {
    if (confirm("Are you sure you want to delete this section?")) {
      await deleteSection({ id: id as Id<"sections"> });
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Indicators" }]} />
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold text-black">
          Manage Indicators
        </h1>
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

      {/* CSV Upload Section */}
      <div className="bg-white p-6 rounded-lg border border-zinc-200">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-black">
            Import from CSV
          </h2>
          <button
            onClick={handleExportTemplate}
            className="flex items-center gap-2 px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100 transition-colors text-sm"
          >
            <Download className="w-4 h-4" />
            Download Template
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2 text-zinc-700">
              Upload CSV File
            </label>
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="block w-full text-sm text-zinc-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-black file:text-white hover:file:bg-zinc-800"
            />
          </div>

          {showPreview && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-zinc-700">
                  Preview ({csvFile?.name})
                </p>
                <button
                  onClick={handleImport}
                  className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors text-sm"
                >
                  <Upload className="w-4 h-4" />
                  Import
                </button>
              </div>
              <div className="max-h-48 overflow-auto border border-zinc-300 rounded-md p-3 bg-zinc-50 text-xs">
                <pre className="whitespace-pre-wrap font-mono">
                  {csvData.split("\n").slice(0, 10).join("\n")}
                  {csvData.split("\n").length > 10 && "\n..."}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* View Sections */}
      <div className="bg-white p-6 rounded-lg border border-zinc-200">
        <div className="mb-4">
          <label className="block text-sm font-medium mb-2 text-zinc-700">
            Filter by Area
          </label>
          <select
            value={selectedArea}
            onChange={(e) => setSelectedArea(e.target.value)}
            className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
          >
            <option value="">All Areas</option>
            {areas?.map((area) => (
              <option key={area._id} value={area._id}>
                {area.name}
              </option>
            ))}
          </select>
        </div>

        {sections && sections.length > 0 && (
          <div className="space-y-4">
            {sections.map((section) => (
              <div
                key={section._id}
                className="border border-zinc-200 rounded-md p-4"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-black">
                      {section.name}
                    </h3>
                    <p className="text-sm text-zinc-600">
                      Score: {section.score}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteSection(section._id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
