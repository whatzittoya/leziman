import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";

// Batch import from CSV
export const importFromCSV = mutation({
    args: {
        data: v.array(v.string()),
    },
    handler: async (ctx, { data }) => {
        // First row is headers, skip it
        const rows = data.slice(1);

        const areasMap = new Map<string, Doc<"areas">>();
        const sectionsMap = new Map<string, Doc<"sections">>();
        const questionsList: Array<{
            sectionId: Id<"sections">;
            pertanyaan: string;
            penjelasan: string;
            kode: string;
            pilihan_jawaban: string;
        }> = [];

        for (const row of rows) {
            const [
                kode_type,
                type,
                kode_area,
                area,
                kode_section,
                section,
                bobot,
                kode_pertanyaan,
                pertanyaan,
                keterangan,
                pilihan_pertanyaan,
            ] = row.split(",");

            if (!type || !area || !section || !pertanyaan) continue;

            // Type: "PEMENUHAN" -> "pemenuhan", "REFORM" -> "reform"
            const typeValue = type.toLowerCase().trim();
            const kodeAreaNum = parseInt(kode_area) || 1;

            const areaKey = `${typeValue}|${area}`;

            // Get or create area
            let areaRecord: Doc<"areas"> | undefined;
            if (!areasMap.has(areaKey)) {
                // Check if area already exists in DB
                const allAreas = await ctx.db
                    .query("areas")
                    .withIndex("by_type", (q) => q.eq("type", typeValue as "pemenuhan" | "reform"))
                    .collect();

                const existingArea = allAreas.find(a => a.name.trim() === area.trim());

                if (existingArea) {
                    areaRecord = existingArea;
                } else {
                    const areaId = await ctx.db.insert("areas", {
                        name: area.trim(),
                        type: typeValue as "pemenuhan" | "reform",
                        kode: kodeAreaNum,
                    });
                    areaRecord = await ctx.db.get(areaId) || undefined;
                }
                if (areaRecord) {
                    areasMap.set(areaKey, areaRecord);
                }
            } else {
                const mapValue = areasMap.get(areaKey);
                if (mapValue && typeof mapValue === 'object' && '_id' in mapValue) {
                    areaRecord = mapValue as Doc<"areas">;
                }
            }

            // Get or create section
            if (!areaRecord || !areaRecord._id) {
                continue;
            }

            const sectionKey = `${areaRecord._id}|${section.trim()}`;
            let sectionRecord;

            if (!sectionsMap.has(sectionKey)) {
                // Check if section already exists in this area
                const allSections = await ctx.db
                    .query("sections")
                    .withIndex("by_area", (q) => q.eq("areaId", areaRecord._id))
                    .collect();

                const existingSection = allSections.find(s => s.name.trim() === section.trim());

                if (existingSection) {
                    sectionRecord = existingSection;
                } else {
                    const sectionId = await ctx.db.insert("sections", {
                        areaId: areaRecord._id,
                        name: section.trim(),
                        score: parseFloat(bobot) || 0,
                        kode: kode_section.trim(),
                    });
                    sectionRecord = await ctx.db.get(sectionId) || undefined;
                }
                if (sectionRecord) {
                    sectionsMap.set(sectionKey, sectionRecord);
                }
            } else {
                sectionRecord = sectionsMap.get(sectionKey);
            }

            if (!sectionRecord || !sectionRecord._id) {
                console.log("Skipping question due to missing section record");
                continue;
            }

            // Add question to list
            questionsList.push({
                sectionId: sectionRecord._id,
                pertanyaan: pertanyaan.trim(),
                penjelasan: keterangan?.trim() || "",
                kode: kode_pertanyaan.trim(),
                pilihan_jawaban: pilihan_pertanyaan?.trim() || "",
            });

            console.log("Added question to list:", questionsList.length);
        }

        // Batch insert all questions
        const questionIds = [];
        for (const question of questionsList) {
            try {
                const id = await ctx.db.insert("questions", question);
                questionIds.push(id);
            } catch (error) {
                console.error("Failed to insert question:", question, error);
            }
        }

        return {
            areasCreated: areasMap.size,
            sectionsCreated: sectionsMap.size,
            questionsCreated: questionIds.length,
            totalQuestions: questionsList.length,
        };
    },
});
