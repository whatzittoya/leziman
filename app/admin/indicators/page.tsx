"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import Papa from "papaparse";
import { Upload, Download, Trash2 } from "lucide-react";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function IndicatorsPage() {
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string>("");
  const [showPreview, setShowPreview] = useState(false);
  const [selectedArea, setSelectedArea] = useState<string>("");
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);

  const forms = useQuery(api.forms.listForms);
  const areas = useQuery(
    api.areas.listAreas,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );
  const sections = useQuery(
    api.sections.listSections,
    selectedArea ? { areaId: selectedArea as Id<"areas"> } : "skip",
  );
  const importFromCSV = useMutation(api.csvImport.importFromCSV);
  const deleteSection = useMutation(api.sections.deleteSection);

  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const currentForm = forms?.find((f) => f._id === selectedFormId);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setCsvData((event.target?.result as string) ?? "");
      setShowPreview(true);
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData || !selectedFormId) return;
    try {
      Papa.parse(csvData, {
        header: true,
        complete: async (results) => {
          const rows = results.data as Record<string, string>[];
          if (rows.length === 0) {
            alert("CSV is empty");
            return;
          }
          const csvRows = rows.map((row) => Object.values(row).join(","));
          await importFromCSV({
            formId: selectedFormId as Id<"forms">,
            data: [Object.keys(rows[0]).join(","), ...csvRows],
          });
          alert("Import successful");
          setCsvFile(null);
          setCsvData("");
          setShowPreview(false);
        },
      });
    } catch (error) {
      alert(
        `Import failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  };

  const handleExportTemplate = () => {
    const template = [
      "kode_area,area,kode_section,section,score,kode_question,pertanyaan,penjelasan,pilihan_jawaban",
      "1,Sample Area,i,Sample Section,5,a,Sample question?,Optional description,Yes;No",
    ].join("\n");
    const blob = new Blob([template], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "indicator_template.csv";
    a.click();
  };

  const handleDeleteSection = async (id: string) => {
    if (confirm("Delete this section?")) {
      await deleteSection({ id: id as Id<"sections"> });
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Indicators" }]} />
      <h1 className="text-2xl font-semibold text-black">
        Manage {currentForm?.questionLabel ?? "Items"}
      </h1>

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
              onClick={() => {
                setSelectedFormId(f._id);
                setSelectedArea("");
              }}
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

      <div className="bg-white p-6 rounded-lg border border-zinc-200">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-black">Import from CSV</h2>
          <button
            onClick={handleExportTemplate}
            className="flex items-center gap-2 px-4 py-2 border border-zinc-300 rounded-md hover:bg-zinc-100 text-sm"
          >
            <Download className="w-4 h-4" />
            Download template
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2 text-zinc-700">
              Upload CSV file (rows imported into the selected form)
            </label>
            <input
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              disabled={!selectedFormId}
              className="block w-full text-sm text-zinc-700 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-black file:text-white hover:file:bg-zinc-800 disabled:opacity-50"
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
                  className="flex items-center gap-2 px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 text-sm"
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

      <div className="bg-white p-6 rounded-lg border border-zinc-200">
        <div className="mb-4">
          <label className="block text-sm font-medium mb-2 text-zinc-700">
            Filter by {currentForm?.areaLabel ?? "area"}
          </label>
          <select
            value={selectedArea}
            onChange={(e) => setSelectedArea(e.target.value)}
            className="w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black"
          >
            <option value="">All</option>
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
                    <h3 className="font-semibold text-black">{section.name}</h3>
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
