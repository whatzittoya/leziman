"use client";

import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuestionRow, FormColumn } from "./components/QuestionRow";
import { AreaButton } from "./components/AreaButton";
import { SectionHeader } from "./components/SectionHeader";
import { Download } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { generateKode } from "@/lib/utils/kode";
import { isDemoMode } from "@/lib/demo";

type AreaTree = {
  _id: string;
  name: string;
  kode: number;
  sections: Array<{
    _id: string;
    name: string;
    kode: string;
    score: number;
    questions: Array<{
      _id: string;
      pertanyaan: string;
      penjelasan: string;
      kode: string;
      pilihan_jawaban: string;
    }>;
  }>;
};

export default function LKEPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const forms = useQuery(api.forms.listForms);

  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);

  // Default to first form once forms load
  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const latestYear = useQuery(
    api.lke.getLatestOpenYear,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );
  const allYears = useQuery(
    api.lke.getAllYears,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );

  // Default year to latest open year on form switch
  useEffect(() => {
    if (latestYear && !selectedYear) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedYear(latestYear.year);
    }
  }, [latestYear, selectedYear]);

  // Reset area selection on form switch
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedAreaId(null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedYear(null);
  }, [selectedFormId]);

  const fullData = useQuery(
    api.lke.getFullFormData,
    selectedFormId && selectedYear
      ? { formId: selectedFormId as Id<"forms">, year: selectedYear }
      : "skip",
  );

  const validUserId =
    user?._id && typeof user._id === "string" && user._id.length > 0
      ? (user._id as Id<"users">)
      : undefined;

  const allSubmissions = useQuery(
    api.lke.getAllSubmissionsWithValues,
    validUserId != null && selectedYear != null
      ? { userId: validUserId, year: selectedYear }
      : "skip",
  );



  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  // Search navigation handler
  useEffect(() => {
    const handler = (event: Event) => {
      const result = (event as CustomEvent).detail as {
        elementId: string;
        formId?: string | null;
        areaId?: string;
      };
      if (result.formId && result.formId !== selectedFormId) {
        setSelectedFormId(result.formId);
      }
      if (result.areaId) setSelectedAreaId(result.areaId);
      setTimeout(() => {
        const el = document.getElementById(result.elementId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("ring-4", "ring-blue-500", "transition-all", "duration-200");
          setTimeout(() => el.classList.remove("ring-4", "ring-blue-500"), 2000);
        }
      }, 300);
    };
    window.addEventListener("searchNavigate", handler);
    return () => window.removeEventListener("searchNavigate", handler);
  }, [selectedFormId]);

  const form = fullData?.form;
  const columns: FormColumn[] = useMemo(
    () =>
      (fullData?.columns ?? []).map((c) => ({
        _id: c._id,
        formId: c.formId,
        name: c.name,
        key: c.key,
        kind: c.kind,
        options: c.options ?? undefined,
        required: c.required,
        order: c.order,
      })),
    [fullData],
  );
  const areas: AreaTree[] = (fullData?.areas ?? []) as AreaTree[];

  // Default selected area to first area when data loads
  useEffect(() => {
    if (!selectedAreaId && areas.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedAreaId(areas[0]._id);
    }
  }, [areas, selectedAreaId]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50">
        <p className="text-zinc-600">Loading...</p>
      </div>
    );
  }
  if (!user) return null;

  const exportToCSV = () => {
    if (!fullData || !allSubmissions || !selectedYear) return;
    const escape = (v: string): string => {
      const s = String(v ?? "");
      return s.includes(",") || s.includes('"') || s.includes("\n")
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const headers = [
      "AreaKode",
      "AreaName",
      "SectionKode",
      "SectionName",
      "ItemKode",
      "Item",
      "Description",
      ...columns.map((c) => c.name),
      "FileLinks",
    ];
    const rows: string[] = [headers.map(escape).join(",")];
    for (const area of areas) {
      for (const section of area.sections) {
        for (const question of section.questions) {
          const submission = allSubmissions[question._id];
          const valueCells = columns.map((c) => {
            if (c.kind === "attachment") {
              const files = submission?.filesByColumn?.[c._id] ?? [];
              return files.map((f) => f.fileName).join("; ");
            }
            return submission?.valuesByColumn?.[c._id] ?? "";
          });
          const allFiles = submission?.allFiles ?? [];
          const row = [
            String(area.kode),
            area.name,
            section.kode,
            section.name,
            generateKode(form?.slug ?? "ITEM", area.kode, section.kode, question.kode),
            question.pertanyaan,
            question.penjelasan,
            ...valueCells,
            allFiles.map((f) => f.webViewLink).join("; "),
          ];
          rows.push(row.map(escape).join(","));
        }
      }
    }
    const blob = new Blob(["﻿" + rows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${form?.slug ?? "export"}_${selectedYear}_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  };

  const selectedArea = areas.find((a) => a._id === selectedAreaId) ?? areas[0];

  return (
    <div className="min-h-screen bg-zinc-50 p-4">
      <div className="w-full">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-black">{form?.name ?? ""}</h1>
            {form?.description && (
              <p className="text-sm text-zinc-600 mt-1">{form.description}</p>
            )}
          </div>
          <div className="flex items-center gap-4">
            {fullData && allSubmissions && selectedYear && !isDemoMode() && (
              <Button onClick={exportToCSV} variant="outline" className="gap-2">
                <Download className="w-4 h-4" />
                Export CSV
              </Button>
            )}
            {allYears && allYears.length > 0 && (
              <Select
                value={selectedYear?.toString() ?? ""}
                onValueChange={(v) => setSelectedYear(parseInt(v))}
              >
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {allYears.map((y) => (
                    <SelectItem key={y._id} value={y.year.toString()}>
                      {y.year} {y.isOpen ? "(Open)" : "(Closed)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {!forms || forms.length === 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-md p-4 text-sm text-amber-800">
            No forms yet. Ask an admin to create one in <strong>Admin → Forms</strong>.
          </div>
        ) : !selectedFormId ? null : (
          <Tabs
            value={selectedFormId}
            onValueChange={(v) => setSelectedFormId(v)}
            className="w-full"
          >
            <TabsList
              className="grid w-full"
              style={{ gridTemplateColumns: `repeat(${forms.length}, minmax(0, 1fr))` }}
            >
              {forms.map((f) => (
                <TabsTrigger key={f._id} value={f._id} className="flex items-center gap-2">
                  {f.name}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="mt-6">
              {!fullData ? (
                <div className="flex items-center justify-center py-12">
                  <p className="text-zinc-600">Loading data...</p>
                </div>
              ) : (
                <>
                  {areas.length === 0 ? (
                    <div className="bg-white p-6 rounded-lg border border-zinc-200 text-zinc-600">
                      No {form?.areaLabel?.toLowerCase() ?? "areas"} yet. Add some
                      under <strong>Admin → Areas</strong>.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-3 mb-6">
                        {areas.map((area) => (
                          <AreaButton
                            key={area._id}
                            areaId={area._id}
                            areaKode={area.kode}
                            areaName={area.name}
                            year={selectedYear ?? 0}
                            isSelected={selectedAreaId === area._id}
                            onClick={() => setSelectedAreaId(area._id)}
                          />
                        ))}
                      </div>

                      {selectedArea?.sections.map((section) => (
                        <div
                          key={section._id}
                          id={`section-${section._id}`}
                          className="mb-8 bg-white p-6 rounded-lg border border-zinc-200"
                        >
                          <SectionHeader
                            sectionId={section._id}
                            sectionKode={section.kode}
                            sectionName={section.name}
                            score={section.score}
                            year={selectedYear ?? 0}
                          />
                          <div className="overflow-x-auto">
                            <table
                              className="w-full"
                              style={{
                                minWidth: `${600 + columns.length * 260 + 100}px`,
                              }}
                            >
                              <thead>
                                <tr className="border-b border-zinc-200">
                                  <th className="p-4 text-left text-sm font-semibold text-zinc-700 sticky left-0 bg-white z-10 min-w-[250px] border-r border-zinc-200">
                                    {form?.questionLabel ?? "Item"}
                                  </th>
                                  <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[300px]">
                                    Description
                                  </th>
                                  {columns.map((c) => (
                                    <th
                                      key={c._id}
                                      className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[250px]"
                                    >
                                      {c.name}
                                      {c.required && <span className="text-red-500 ml-1">*</span>}
                                    </th>
                                  ))}
                                  <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[80px]">
                                    Save
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {section.questions.map((question) => {
                                  const sub = allSubmissions?.[question._id];
                                  return (
                                    <QuestionRow
                                      key={`${question._id}-${selectedYear}`}
                                      id={`question-${question._id}`}
                                      question={question}
                                      formId={selectedFormId}
                                      formName={form?.name ?? ""}
                                      formSlug={form?.slug ?? "ITEM"}
                                      areaKode={selectedArea.kode}
                                      areaName={selectedArea.name}
                                      areaId={selectedArea._id}
                                      sectionKode={section.kode}
                                      sectionName={section.name}
                                      sectionId={section._id}
                                      year={selectedYear ?? 0}
                                      columns={columns}
                                      initialValuesByColumn={sub?.valuesByColumn ?? {}}
                                      initialFilesByColumn={sub?.filesByColumn ?? {}}
                                    />
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </Tabs>
        )}
      </div>
    </div>
  );
}
