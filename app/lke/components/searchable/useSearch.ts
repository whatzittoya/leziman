import { useMemo } from "react";
import { SearchResult } from "./types";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/app/contexts/AuthContext";
import { isDemoMode } from "@/lib/demo";

export const useSearch = (searchQuery: string, year: number | null) => {
    const { user } = useAuth();

    const searchableData = useQuery(
        api.queries.getAllSearchableData,
        year ? { year } : "skip"
    );

    const validUserId =
        user?._id && typeof user._id === "string" && user._id.length > 0
            ? (user._id as Id<"users">)
            : undefined;
    const submissionsData = useQuery(
        api.queries.getAllSubmissionsForSearch,
        validUserId != null && year != null ? { year, userId: validUserId } : "skip"
    );

    const searchResults = useMemo(() => {
        if (!searchQuery.trim() || searchQuery.trim().length < 3 || !searchableData) return [];

        const results: SearchResult[] = [];
        const searchLower = searchQuery.toLowerCase();

        // Track unique areas and sections we've already added
        const addedAreas = new Set<string>();
        const addedSections = new Set<string>();

        // Search through all searchable data
        for (const item of searchableData) {
            const typePrefix = item.areaType === "pemenuhan" ? "PEMENUHAN" : "REFORM";
            const typeKode = item.areaType === "pemenuhan" ? "I" : "II";

            // Search in area name
            if (item.areaName.toLowerCase().includes(searchLower) && !addedAreas.has(item.areaId)) {
                results.push({
                    type: "area",
                    text: item.areaName,
                    fieldType: "area",
                    hierarchy: {
                        type: typePrefix,
                        typeKode,
                    },
                    rawText: item.areaName,
                    elementId: `area-${item.areaId}`,
                    areaId: item.areaId,
                });
                addedAreas.add(item.areaId);
            }

            // Search in section name
            if (item.sectionName.toLowerCase().includes(searchLower) && !addedSections.has(item.sectionId)) {
                results.push({
                    type: "section",
                    text: item.sectionName,
                    fieldType: "penjelasan",
                    hierarchy: {
                        type: typePrefix,
                        typeKode,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                    },
                    rawText: item.sectionName,
                    elementId: `section-${item.sectionId}`,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                });
                addedSections.add(item.sectionId);
            }

            // Search in pertanyaan
            if (item.questionPertanyaan.toLowerCase().includes(searchLower)) {
                results.push({
                    type: "data",
                    text: item.questionPertanyaan,
                    fieldType: "pertanyaan",
                    hierarchy: {
                        type: typePrefix,
                        typeKode,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                        section: item.sectionName,
                        sectionKode: item.sectionKode,
                    },
                    rawText: item.questionPertanyaan,
                    elementId: `question-${item.questionId}`,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                    questionId: item.questionId,
                });
            }

            // Search in penjelasan
            if (item.questionPenjelasan.toLowerCase().includes(searchLower)) {
                results.push({
                    type: "data",
                    text: item.questionPenjelasan,
                    fieldType: "penjelasan",
                    hierarchy: {
                        type: typePrefix,
                        typeKode,
                        area: item.areaName,
                        areaKode: String(item.areaKode),
                        section: item.sectionName,
                        sectionKode: item.sectionKode,
                    },
                    rawText: item.questionPenjelasan,
                    elementId: `question-${item.questionId}`,
                    areaId: item.areaId,
                    sectionId: item.sectionId,
                    questionId: item.questionId,
                });
            }
        }

        // Search in submissions (jawaban, keterangan, files)
        if (submissionsData) {
            for (const sub of submissionsData) {
                const typePrefix = sub.areaType === "pemenuhan" ? "PEMENUHAN" : "REFORM";
                const typeKode = sub.areaType === "pemenuhan" ? "I" : "II";

                // Search in jawaban
                if (sub.jawaban.toLowerCase().includes(searchLower)) {
                    results.push({
                        type: "data",
                        text: sub.jawaban,
                        fieldType: "jawaban",
                        hierarchy: {
                            type: typePrefix,
                            typeKode,
                            area: sub.areaName,
                            section: sub.sectionName,
                        },
                        rawText: sub.jawaban,
                        elementId: `question-${sub.questionId}`,
                        areaId: sub.areaId,
                        questionId: sub.questionId,
                    });
                }

                // Search in keterangan
                if (sub.keterangan.toLowerCase().includes(searchLower)) {
                    results.push({
                        type: "data",
                        text: sub.keterangan,
                        fieldType: "keterangan",
                        hierarchy: {
                            type: typePrefix,
                            typeKode,
                            area: sub.areaName,
                            section: sub.sectionName,
                        },
                        rawText: sub.keterangan,
                        elementId: `question-${sub.questionId}`,
                        areaId: sub.areaId,
                        questionId: sub.questionId,
                    });
                }

                // Search in files
                const docs = sub.documents || [];
                for (let docIndex = 0; docIndex < docs.length; docIndex++) {
                    const doc = docs[docIndex];
                    if (doc.fileName.toLowerCase().includes(searchLower)) {
                        const demo = isDemoMode();
                        results.push({
                            type: "data",
                            text: doc.fileName,
                            fieldType: "file",
                            hierarchy: {
                                type: typePrefix,
                                typeKode,
                                area: sub.areaName,
                                section: sub.sectionName,
                            },
                            rawText: doc.fileName,
                            elementId: demo
                                ? `file-demo-${sub.questionId}-${docIndex}`
                                : `file-${doc.fileId}`,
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

    return searchResults;
};
