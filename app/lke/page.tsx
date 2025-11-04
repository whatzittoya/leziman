"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState, useEffect, useRef } from "react";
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

  const latestYear = useQuery(api.lke.getLatestOpenYear);
  const allYears = useQuery(api.lke.getAllYears);
  const lkeData = useQuery(
    api.lke.getFullLKEData,
    selectedYear ? { year: selectedYear } : "skip"
  );

  // Pre-fetch all submissions for the current user and year
  const allSubmissions = useQuery(
    api.lke.getAllSubmissionsWithDocuments,
    user && selectedYear
      ? { userId: user._id as Id<"users">, year: selectedYear }
      : "skip"
  );

  // Get folder for selected type
  const typeFolder = useQuery(
    api.lke.getFolderByType,
    selectedYear && selectedType
      ? { type: selectedType, year: selectedYear }
      : "skip"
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
                    <table className="w-full" style={{ minWidth: "1550px" }}>
                      <thead>
                        <tr className="border-b border-zinc-200">
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 sticky left-0 bg-white z-10 min-w-[250px] border-r border-zinc-200">
                            Pertanyaan
                          </th>
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                            Penjelasan
                          </th>
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[200px]">
                            Jawaban
                          </th>
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[400px]">
                            Dokumen Pendukung
                          </th>
                          <th className="p-4 text-left text-sm font-semibold text-zinc-700 min-w-[500px]">
                            Keterangan
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {section.questions.map((question) => {
                          const submission =
                            allSubmissions?.[question._id] || null;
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

  return (
    <div className="min-h-screen bg-zinc-50 p-4">
      <div className="w-full">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-semibold text-black">
            Lembar Kerja Evaluasi
          </h1>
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
                {selectedType === "pemenuhan" && typeFolder?.webViewLink && (
                  <a
                    href={typeFolder.webViewLink}
                    target="_blank"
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
                {selectedType === "reform" && typeFolder?.webViewLink && (
                  <a
                    href={typeFolder.webViewLink}
                    target="_blank"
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
