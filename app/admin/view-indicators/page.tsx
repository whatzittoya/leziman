"use client";

import { useState, useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function ViewIndicatorsPage() {
  const [selectedType, setSelectedType] = useState<"pemenuhan" | "reform">(
    "pemenuhan"
  );
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);

  const areas = useQuery(api.areas.listAreas, { type: selectedType });
  const sections = useQuery(
    api.sections.listSections,
    selectedAreaId ? { areaId: selectedAreaId as Id<"areas"> } : "skip"
  );

  // Get all questions for all sections at once
  const sectionIds = sections?.map((s) => s._id) || [];
  const allQuestionsData = useQuery(
    api.questions.listQuestionsBySections,
    sectionIds.length > 0 ? { sectionIds } : "skip"
  );

  // Map sections with their questions
  const sectionsWithQuestions = useMemo(() => {
    if (!sections || !allQuestionsData) return [];

    return sections.map((section) => {
      const questionsData = allQuestionsData.find(
        (q) => q.sectionId === section._id
      );
      return {
        section,
        questions: questionsData?.questions || null,
      };
    });
  }, [sections, allQuestionsData]);

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "View Indicators" }]} />

      <div>
        <h1 className="text-2xl font-semibold text-black">View Indicators</h1>
      </div>

      {/* Type Tabs */}
      <div className="flex gap-4 border-b border-zinc-200">
        <button
          onClick={() => {
            setSelectedType("pemenuhan");
            setSelectedAreaId(null);
          }}
          className={`px-4 py-2 font-medium transition-colors ${
            selectedType === "pemenuhan"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-zinc-600 hover:text-blue-600"
          }`}
        >
          PEMENUHAN
        </button>
        <button
          onClick={() => {
            setSelectedType("reform");
            setSelectedAreaId(null);
          }}
          className={`px-4 py-2 font-medium transition-colors ${
            selectedType === "reform"
              ? "border-b-2 border-blue-600 text-blue-600"
              : "text-zinc-600 hover:text-blue-600"
          }`}
        >
          REFORM
        </button>
      </div>

      {/* Area Tabs */}
      {areas && areas.length > 0 && (
        <div className="flex flex-wrap gap-3 overflow-x-auto pb-2">
          <button
            onClick={() => setSelectedAreaId(null)}
            className={`px-6 py-3 rounded text-sm font-medium transition-all whitespace-nowrap ${
              !selectedAreaId
                ? "bg-blue-600 text-white shadow-md"
                : "bg-white text-zinc-700 hover:bg-blue-50 hover:text-blue-600 border border-zinc-300"
            }`}
          >
            All Areas
          </button>
          {areas.map((area) => (
            <button
              key={area._id}
              onClick={() => setSelectedAreaId(area._id)}
              className={`px-6 py-3 rounded text-sm font-medium transition-all whitespace-nowrap ${
                selectedAreaId === area._id
                  ? "bg-blue-600 text-white shadow-md"
                  : "bg-white text-zinc-700 hover:bg-blue-50 hover:text-blue-600 border border-zinc-300"
              }`}
            >
              {area.name}
            </button>
          ))}
        </div>
      )}

      {/* Display Sections with Questions */}
      {sectionsWithQuestions && sectionsWithQuestions.length > 0 && (
        <div className="space-y-8">
          {sectionsWithQuestions.map(({ section, questions }) => (
            <div
              key={section._id}
              className="bg-white rounded-lg border border-zinc-200 overflow-hidden"
            >
              {/* Section Header */}
              <div className="bg-blue-600 px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  {section.kode}. {section.name}
                </h2>
                <span className="bg-blue-700 text-white px-3 py-1 rounded-full text-sm font-medium">
                  Bobot: {section.score}
                </span>
              </div>

              {/* Questions Table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-blue-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-black w-1/3">
                        Pertanyaan
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-black w-2/3">
                        Penjelasan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions && questions.length > 0 ? (
                      questions.map((question) => (
                        <tr
                          key={question._id}
                          className="border-t border-zinc-200"
                        >
                          <td className="px-6 py-4 text-zinc-700">
                            <span className="font-medium">
                              {question.kode}.
                            </span>{" "}
                            {question.pertanyaan}
                          </td>
                          <td className="px-6 py-4 text-zinc-700">
                            {question.penjelasan}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={2}
                          className="px-6 py-4 text-center text-zinc-500"
                        >
                          No questions available
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {(!selectedAreaId || !sections || sections.length === 0) && (
        <div className="text-center py-12 text-zinc-600">
          Select an area to view indicators
        </div>
      )}
    </div>
  );
}
