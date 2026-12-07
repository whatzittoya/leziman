import { useMemo } from "react";
import { SearchResult } from "./types";
import { useQuery } from "@/lib/data/hooks";
import { api } from "@/lib/api";
import type { Id } from "@/lib/db-types";
import { useAuth } from "@/app/contexts/AuthContext";
import { isDemoMode } from "@/lib/demo";

export const useSearch = (searchQuery: string, year: number | null) => {
    const { user } = useAuth();

    const searchableData = useQuery(api.queries.getAllSearchableData, {});

    const validUserId =
        user?._id && typeof user._id === "string" && user._id.length > 0
            ? (user._id as Id<"users">)
            : undefined;
    const submissionsData = useQuery(
        api.queries.getAllSubmissionsForSearch,
        validUserId != null && year != null ? { year, userId: validUserId } : "skip",
    );

    return useMemo(() => {
        if (!searchQuery.trim() || searchQuery.trim().length < 3 || !searchableData) {
            return [] as SearchResult[];
        }
        const results: SearchResult[] = [];
        const lower = searchQuery.toLowerCase();
        const addedAreas = new Set<string>();
        const addedSections = new Set<string>();

        for (const item of searchableData) {
            if (item.areaName.toLowerCase().includes(lower) && !addedAreas.has(item.areaId)) {
                results.push({
                    type: "area",
                    text: item.areaName,
                    fieldType: "area",
                    hierarchy: {
                        form: item.formName ?? undefined,
                        formSlug: item.formSlug ?? undefined,
                    },
                    rawText: item.areaName,
                    elementId: `area-${item.areaId}`,
                    formId: item.formId,
                    areaId: item.areaId,
                });
                addedAreas.add(item.areaId);
            }
            if (item.sectionName.toLowerCase().includes(lower) && !addedSections.has(item.sectionId)) {
                results.push({
                    type: "section",
                    text: item.sectionName,
                    fieldType: "penjelasan",
                    hierarchy: {
                        form: item.formName ?? undefined,
                        formSlug: item.formSlug ?? undefined,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                    },
                    rawText: item.sectionName,
                    elementId: `section-${item.sectionId}`,
                    formId: item.formId,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                });
                addedSections.add(item.sectionId);
            }
            if (item.questionPertanyaan.toLowerCase().includes(lower)) {
                results.push({
                    type: "data",
                    text: item.questionPertanyaan,
                    fieldType: "pertanyaan",
                    hierarchy: {
                        form: item.formName ?? undefined,
                        formSlug: item.formSlug ?? undefined,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                        section: item.sectionName,
                        sectionKode: item.sectionKode,
                    },
                    rawText: item.questionPertanyaan,
                    elementId: `question-${item.questionId}`,
                    formId: item.formId,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                    questionId: item.questionId,
                });
            }
            if (item.questionPenjelasan.toLowerCase().includes(lower)) {
                results.push({
                    type: "data",
                    text: item.questionPenjelasan,
                    fieldType: "penjelasan",
                    hierarchy: {
                        form: item.formName ?? undefined,
                        formSlug: item.formSlug ?? undefined,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                        section: item.sectionName,
                        sectionKode: item.sectionKode,
                    },
                    rawText: item.questionPenjelasan,
                    elementId: `question-${item.questionId}`,
                    formId: item.formId,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                    questionId: item.questionId,
                });
            }
        }

        if (submissionsData) {
            for (const sub of submissionsData) {
                for (const [, value] of Object.entries(sub.valuesByColumn ?? {})) {
                    if (typeof value === "string" && value.toLowerCase().includes(lower)) {
                        results.push({
                            type: "data",
                            text: value,
                            fieldType: "value",
                            hierarchy: {
                                area: sub.areaName,
                                section: sub.sectionName,
                            },
                            rawText: value,
                            elementId: `question-${sub.questionId}`,
                            formId: sub.formId,
                            areaId: sub.areaId,
                            questionId: sub.questionId,
                        });
                    }
                }
                const docs = sub.documents || [];
                for (let docIndex = 0; docIndex < docs.length; docIndex++) {
                    const doc = docs[docIndex];
                    if (doc.fileName.toLowerCase().includes(lower)) {
                        const demo = isDemoMode();
                        results.push({
                            type: "data",
                            text: doc.fileName,
                            fieldType: "file",
                            hierarchy: {
                                area: sub.areaName,
                                section: sub.sectionName,
                            },
                            rawText: doc.fileName,
                            elementId: demo
                                ? `file-demo-${sub.questionId}-${docIndex}`
                                : `file-${doc.fileId}`,
                            formId: sub.formId,
                            areaId: sub.areaId,
                            questionId: sub.questionId,
                            ...(demo ? {} : { fileId: doc.fileId }),
                        });
                    }
                }
            }
        }

        return results;
    }, [searchQuery, searchableData, submissionsData]);
};
