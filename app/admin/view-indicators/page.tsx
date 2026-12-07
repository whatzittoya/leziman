"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { Breadcrumb } from "../../components/Breadcrumb";

export default function ViewIndicatorsPage() {
  const forms = useQuery(api.forms.listForms);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFormId && forms && forms.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedFormId(forms[0]._id);
    }
  }, [forms, selectedFormId]);

  const currentForm = forms?.find((f) => f._id === selectedFormId);

  const areas = useQuery(
    api.areas.listAreas,
    selectedFormId ? { formId: selectedFormId as Id<"forms"> } : "skip",
  );
  const sections = useQuery(
    api.sections.listSections,
    selectedAreaId ? { areaId: selectedAreaId as Id<"areas"> } : "skip",
  );
  const sectionIds = sections?.map((s) => s._id) ?? [];
  const allQuestionsData = useQuery(
    api.questions.listQuestionsBySections,
    sectionIds.length > 0 ? { sectionIds } : "skip",
  );

  const sectionsWithQuestions = useMemo(() => {
    if (!sections || !allQuestionsData) return [];
    return sections.map((section) => {
      const data = allQuestionsData.find((q) => q.sectionId === section._id);
      return { section, questions: data?.questions ?? null };
    });
  }, [sections, allQuestionsData]);

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "View Indicators" }]} />
      <h1 className="text-2xl font-semibold text-black">
        View {currentForm?.questionLabel ?? "Items"}
      </h1>

      {forms && forms.length > 0 && (
        <div className="flex gap-4 border-b border-zinc-200">
          {forms.map((f) => (
            <button
              key={f._id}
              onClick={() => {
                setSelectedFormId(f._id);
                setSelectedAreaId(null);
              }}
              className={`px-4 py-2 font-medium transition-colors ${
                selectedFormId === f._id
                  ? "border-b-2 border-blue-600 text-blue-600"
                  : "text-zinc-600 hover:text-blue-600"
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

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
            All {currentForm?.areaLabel?.toLowerCase() ?? "areas"}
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

      {sectionsWithQuestions && sectionsWithQuestions.length > 0 && (
        <div className="space-y-8">
          {sectionsWithQuestions.map(({ section, questions }) => (
            <div
              key={section._id}
              className="bg-white rounded-lg border border-zinc-200 overflow-hidden"
            >
              <div className="bg-blue-600 px-6 py-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  {section.kode}. {section.name}
                </h2>
                <span className="bg-blue-700 text-white px-3 py-1 rounded-full text-sm font-medium">
                  Score: {section.score}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-blue-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-black w-1/3">
                        {currentForm?.questionLabel ?? "Item"}
                      </th>
                      <th className="px-6 py-3 text-left text-sm font-semibold text-black w-2/3">
                        Description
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
                            <span className="font-medium">{question.kode}.</span>{" "}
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
                          No items available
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
          Select an {currentForm?.areaLabel?.toLowerCase() ?? "area"} to view
          items
        </div>
      )}
    </div>
  );
}
