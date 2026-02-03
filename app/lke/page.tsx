"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../contexts/AuthContext";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QuestionRow } from "./components/QuestionRow";
import { AreaButton } from "./components/AreaButton";
import { SectionHeader } from "./components/SectionHeader";
import { FolderOpen } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import { generateKode } from "@/lib/utils/kode";
import { isDemoMode, DEMO_FILE_PAGE } from "@/lib/demo";

export default function LKEPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedType, setSelectedType] = useState<"pemenuhan" | "reform">(
    "pemenuhan"
  );
  const [selectedAreaByType, setSelectedAreaByType] = useState<{
    pemenuhan: string | null;
    reform: string | null;
  }>({ pemenuhan: null, reform: null });
  const [isComparisonMode, setIsComparisonMode] = useState(false);
  const [comparisonYear, setComparisonYear] = useState<number | null>(null);

  const latestYear = useQuery(api.lke.getLatestOpenYear);
  const allYears = useQuery(api.lke.getAllYears);
  const lkeData = useQuery(
    api.lke.getFullLKEData,
    selectedYear ? { year: selectedYear } : "skip"
  );

  const validUserId =
    user?._id && typeof user._id === "string" && user._id.length > 0
      ? (user._id as Id<"users">)
      : undefined;

  // Pre-fetch all submissions for the current user and year
  const allSubmissions = useQuery(
    api.lke.getAllSubmissionsWithDocuments,
    validUserId != null && selectedYear != null
      ? { userId: validUserId, year: selectedYear }
      : "skip"
  );

  // Pre-fetch all submissions for comparison year (if comparison mode is enabled)
  const comparisonSubmissions = useQuery(
    api.lke.getAllSubmissionsWithDocuments,
    validUserId != null &&
      isComparisonMode &&
      comparisonYear != null &&
      latestYear &&
      comparisonYear !== latestYear.year
      ? { userId: validUserId, year: comparisonYear }
      : "skip"
  );

  // Pre-fetch all submissions for latest open year (sekarang) when in comparison mode
  const latestYearSubmissions = useQuery(
    api.lke.getAllSubmissionsWithDocuments,
    validUserId != null && isComparisonMode && latestYear
      ? { userId: validUserId, year: latestYear.year }
      : "skip"
  );

  // Get folder for selected type
  const typeFolder = useQuery(
    api.lke.getFolderByType,
    selectedYear && selectedType
      ? { type: selectedType, year: selectedYear }
      : "skip"
  );

  // Batch fetch all question folders for the year (replaces per-question queries)
  const folderYear =
    isComparisonMode && latestYear ? latestYear.year : selectedYear;
  const allQuestionFolders = useQuery(
    api.lke.getAllQuestionFolders,
    folderYear ? { year: folderYear } : "skip"
  );

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

  // Set initial year when latestYear is available
  useEffect(() => {
    if (latestYear && !selectedYear) {
      // Use a timeout to avoid setState in effect
      const timeoutId = setTimeout(() => {
        setSelectedYear(latestYear.year);
      }, 0);
      return () => clearTimeout(timeoutId);
    }
  }, [latestYear, selectedYear]);

  // Handle search navigation
  useEffect(() => {
    const handleSearchNavigate = (event: CustomEvent) => {
      const result = event.detail;

      // Update selected type if needed
      if (result.areaId) {
        // Find the area in current data to determine type
        const allAreas = [
          ...(lkeData?.pemenuhan || []),
          ...(lkeData?.reform || []),
        ];
        const area = allAreas.find((a) => a._id === result.areaId);
        if (area) {
          const areaType = lkeData?.pemenuhan?.find(
            (a) => a._id === result.areaId
          )
            ? "pemenuhan"
            : "reform";
          if (selectedType !== areaType) {
            setSelectedType(areaType);
          }
        }

        // Set selected area
        if (area) {
          const areaType = lkeData?.pemenuhan?.find(
            (a) => a._id === result.areaId
          )
            ? "pemenuhan"
            : "reform";
          setSelectedAreaByType((prev) => ({ ...prev, [areaType]: area.name }));
        }
      }

      // Scroll to element after state updates
      setTimeout(() => {
        const element = document.getElementById(result.elementId);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          // Add highlight effect
          element.classList.add(
            "ring-4",
            "ring-blue-500",
            "transition-all",
            "duration-200"
          );
          setTimeout(() => {
            element.classList.remove("ring-4", "ring-blue-500");
          }, 2000);
        }
      }, 300);
    };

    window.addEventListener(
      "searchNavigate",
      handleSearchNavigate as EventListener
    );
    return () =>
      window.removeEventListener(
        "searchNavigate",
        handleSearchNavigate as EventListener
      );
  }, [lkeData, selectedType, selectedAreaByType]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50">
        <p className="text-zinc-600">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  function renderContentForType(type: "pemenuhan" | "reform") {
    const typeData = lkeData?.[type] || [];
    if (typeData.length === 0) return null;

    const selectedAreaName = selectedAreaByType[type] || typeData[0]?.name;
    const isVisible = selectedType === type;

    return (
      <div style={{ display: isVisible ? "block" : "none" }}>
        <div className="flex flex-wrap gap-3 mb-6">
          {typeData.map((area) => (
            <AreaButton
              key={area._id}
              areaId={area._id}
              areaKode={area.kode}
              areaName={area.name}
              year={selectedYear || 0}
              isSelected={selectedAreaName === area.name}
              onClick={() => {
                setSelectedAreaByType((prev) => ({
                  ...prev,
                  [type]: area.name,
                }));
              }}
            />
          ))}
        </div>

        {typeData
          .filter((area) => selectedAreaName === area.name)
          .map((area) => (
            <div key={area._id}>
              {area.sections.map((section) => (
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
                    year={selectedYear || 0}
                  />

                  <div className="overflow-x-auto relative">
                    <table
                      className="w-full"
                      style={{
                        minWidth: isComparisonMode ? "2200px" : "1550px",
                      }}
                    >
                      <thead>
                        <tr className="border-b border-zinc-200">
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 sticky left-0 bg-white z-10 min-w-[250px] border-r border-zinc-200">
                            Pertanyaan
                          </th>
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                            Penjelasan
                          </th>
                          {isComparisonMode ? (
                            <>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[200px]">
                                Jawaban ({comparisonYear})
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[200px]">
                                Jawaban (Sekarang)
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                                Dokumen ({comparisonYear})
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                                Dokumen (Sekarang)
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[500px]">
                                Keterangan ({comparisonYear})
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[500px]">
                                Keterangan (Sekarang)
                              </th>
                            </>
                          ) : (
                            <>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[200px]">
                                Jawaban
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                                Dokumen Pendukung
                              </th>
                              <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[500px]">
                                Keterangan
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {section.questions.map((question) => {
                          const submission =
                            allSubmissions?.[question._id] || null;
                          const comparisonSubmission =
                            isComparisonMode && comparisonSubmissions
                              ? comparisonSubmissions[question._id] || null
                              : null;
                          const latestYearSubmission =
                            isComparisonMode && latestYearSubmissions
                              ? latestYearSubmissions[question._id] || null
                              : null;
                          return (
                            <QuestionRow
                              key={`${question._id}-${selectedYear}-${type}`}
                              id={`question-${question._id}`}
                              question={question}
                              areaKode={area.kode}
                              areaName={area.name}
                              areaId={area._id}
                              sectionKode={section.kode}
                              sectionName={section.name}
                              sectionId={section._id}
                              type={type}
                              year={selectedYear || 0}
                              initialSubmission={submission}
                              isComparisonMode={isComparisonMode}
                              comparisonYear={comparisonYear}
                              comparisonSubmission={comparisonSubmission}
                              latestYearSubmission={latestYearSubmission}
                              latestYear={latestYear?.year || null}
                              questionFolder={
                                allQuestionFolders?.[question._id] || null
                              }
                            />
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ))}
      </div>
    );
  }

  function renderContent() {
    if (!lkeData) return null;

    return (
      <>
        {renderContentForType("pemenuhan")}
        {renderContentForType("reform")}
      </>
    );
  }

  // CSV export function
  function exportToCSV() {
    if (!lkeData || !allSubmissions || !selectedYear) return;

    // Helper to escape CSV values
    const escapeCSV = (value: string): string => {
      if (value === null || value === undefined) return "";
      const stringValue = String(value);
      // If contains comma, quote, or newline, wrap in quotes and escape quotes
      if (
        stringValue.includes(",") ||
        stringValue.includes('"') ||
        stringValue.includes("\n")
      ) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    // Build CSV rows
    const rows: string[] = [];

    // Header row
    const headers = [
      "Type",
      "Area Kode",
      "Area Name",
      "Section Kode",
      "Section Name",
      "Question Kode",
      "Question",
      "Penjelasan",
      "Pilihan Jawaban",
      "Jawaban",
      "Keterangan",
      "File Names",
      "File Links",
    ];
    rows.push(headers.map(escapeCSV).join(","));

    // Process both types
    const types: Array<"pemenuhan" | "reform"> = ["pemenuhan", "reform"];

    for (const type of types) {
      const typeData = lkeData[type] || [];

      for (const area of typeData) {
        for (const section of area.sections) {
          for (const question of section.questions) {
            const submission = allSubmissions[question._id] || null;
            const questionKode = generateKode(
              type,
              area.kode,
              section.kode,
              question.kode
            );

            // Get file names and links
            const fileNames =
              submission?.documents?.map((d) => d.fileName).join("; ") || "";
            const fileLinks =
              submission?.documents?.map((d) => d.webViewLink).join("; ") || "";

            const row = [
              type === "pemenuhan" ? "I. PEMENUHAN" : "II. REFORM",
              area.kode.toString(),
              area.name,
              section.kode,
              section.name,
              questionKode,
              question.pertanyaan,
              question.penjelasan,
              question.pilihan_jawaban || "",
              submission?.jawaban || "",
              submission?.keterangan || "",
              fileNames,
              fileLinks,
            ];

            rows.push(row.map(escapeCSV).join(","));
          }
        }
      }
    }

    // Create CSV content
    const csvContent = rows.join("\n");

    // Create blob and download
    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    }); // BOM for Excel
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `LKE_${selectedYear}_${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url); // Clean up
  }

  return (
    <div className="min-h-screen bg-zinc-50 p-4">
      <div className="w-full">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-semibold text-black">
            Lembar Kerja Evaluasi
          </h1>
          <div className="flex items-center gap-4">
            {lkeData && allSubmissions && selectedYear && !isDemoMode() && (
              <Button onClick={exportToCSV} variant="outline" className="gap-2">
                <Download className="w-4 h-4" />
                Export CSV
              </Button>
            )}
            {isComparisonMode && allYears && latestYear && (
              <div className="flex items-center gap-2">
                <Label htmlFor="comparison-year" className="text-sm">
                  Compare with:
                </Label>
                <Select
                  value={comparisonYear?.toString() || ""}
                  onValueChange={(v) => setComparisonYear(parseInt(v))}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Select year" />
                  </SelectTrigger>
                  <SelectContent>
                    {allYears
                      .filter((year) => year.year !== latestYear.year)
                      .map((year) => (
                        <SelectItem key={year._id} value={year.year.toString()}>
                          {year.year} {year.isOpen ? "(Open)" : "(Closed)"}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Checkbox
                id="comparison-mode"
                checked={isComparisonMode}
                onCheckedChange={(checked) => {
                  setIsComparisonMode(checked as boolean);
                  if (!checked) {
                    setComparisonYear(null);
                  } else if (!comparisonYear && allYears && latestYear) {
                    // Auto-select first available year that's not the latest
                    const otherYear = allYears.find(
                      (y) => y.year !== latestYear.year
                    );
                    if (otherYear) {
                      setComparisonYear(otherYear.year);
                    }
                  }
                }}
              />
              <Label
                htmlFor="comparison-mode"
                className="text-sm cursor-pointer"
              >
                Compare with previous year
              </Label>
            </div>
            {user.role === "admin" && allYears && (
              <Select
                value={selectedYear?.toString()}
                onValueChange={(v) => setSelectedYear(parseInt(v))}
              >
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  {allYears.map((year) => (
                    <SelectItem key={year._id} value={year.year.toString()}>
                      {year.year} {year.isOpen ? "(Open)" : "(Closed)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {!lkeData ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-zinc-600">Loading data...</p>
          </div>
        ) : (
          <Tabs
            value={selectedType}
            onValueChange={(v) => setSelectedType(v as "pemenuhan" | "reform")}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger
                value="pemenuhan"
                className="flex items-center gap-2"
              >
                I. PEMENUHAN
                {selectedType === "pemenuhan" &&
                  (typeFolder?.webViewLink || isDemoMode()) && (
                    <a
                      href={
                        isDemoMode()
                          ? DEMO_FILE_PAGE
                          : (typeFolder?.webViewLink ?? "#")
                      }
                      target={isDemoMode() ? "_self" : "_blank"}
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="ml-2"
                    >
                      <FolderOpen className="w-4 h-4" />
                    </a>
                  )}
              </TabsTrigger>
              <TabsTrigger value="reform" className="flex items-center gap-2">
                II. REFORM
                {selectedType === "reform" &&
                  (typeFolder?.webViewLink || isDemoMode()) && (
                    <a
                      href={
                        isDemoMode()
                          ? DEMO_FILE_PAGE
                          : (typeFolder?.webViewLink ?? "#")
                      }
                      target={isDemoMode() ? "_self" : "_blank"}
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="ml-2"
                    >
                      <FolderOpen className="w-4 h-4" />
                    </a>
                  )}
              </TabsTrigger>
            </TabsList>

            <div className="mt-6">{renderContent()}</div>
          </Tabs>
        )}
      </div>
    </div>
  );
}
