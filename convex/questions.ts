import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// List questions by section
export const listQuestions = query({
    args: { sectionId: v.id("sections") },
    handler: async (ctx, { sectionId }) => {
        return await ctx.db
            .query("questions")
            .withIndex("by_section", (q) => q.eq("sectionId", sectionId))
            .collect();
    },
});

// List questions by multiple sections
export const listQuestionsBySections = query({
    args: { sectionIds: v.array(v.id("sections")) },
    handler: async (ctx, { sectionIds }) => {
        const allQuestions = [];
        for (const sectionId of sectionIds) {
            const questions = await ctx.db
                .query("questions")
                .withIndex("by_section", (q) => q.eq("sectionId", sectionId))
                .collect();
            allQuestions.push({ sectionId, questions });
        }
        return allQuestions;
    },
});

// Get question by ID
export const getQuestion = query({
    args: { id: v.id("questions") },
    handler: async (ctx, { id }) => {
        return await ctx.db.get(id);
    },
});

// Create question
export const createQuestion = mutation({
    args: {
        sectionId: v.id("sections"),
        pertanyaan: v.string(),
        penjelasan: v.string(),
        kode: v.string(),
        pilihan_jawaban: v.string(),
    },
    handler: async (ctx, args) => {
        return await ctx.db.insert("questions", args);
    },
});

// Update question
export const updateQuestion = mutation({
    args: {
        id: v.id("questions"),
        pertanyaan: v.string(),
        penjelasan: v.string(),
        kode: v.string(),
        pilihan_jawaban: v.string(),
    },
    handler: async (ctx, { id, pertanyaan, penjelasan, kode, pilihan_jawaban }) => {
        await ctx.db.patch(id, { pertanyaan, penjelasan, kode, pilihan_jawaban });
    },
});

// Delete question
export const deleteQuestion = mutation({
    args: { id: v.id("questions") },
    handler: async (ctx, { id }) => {
        await ctx.db.delete(id);
    },
});

// Batch create questions
export const batchCreateQuestions = mutation({
    args: {
        questions: v.array(
            v.object({
                sectionId: v.id("sections"),
                pertanyaan: v.string(),
                penjelasan: v.string(),
                kode: v.string(),
                pilihan_jawaban: v.string(),
            })
        ),
    },
    handler: async (ctx, { questions }) => {
        const ids = [];
        for (const question of questions) {
            const id = await ctx.db.insert("questions", question);
            ids.push(id);
        }
        return ids;
    },
});

// Get all questions with area/section info for autocomplete - OPTIMIZED
export const getAllQuestions = query({
    args: {},
    handler: async (ctx) => {
        // Fetch all data in parallel (3 queries instead of N+1)
        const [allQuestions, allSections, allAreas] = await Promise.all([
            ctx.db.query("questions").collect(),
            ctx.db.query("sections").collect(),
            ctx.db.query("areas").collect(),
        ]);

        // Build lookup maps
        const sectionMap = new Map(allSections.map(s => [s._id, s]));
        const areaMap = new Map(allAreas.map(a => [a._id, a]));

        const result = [];
        for (const question of allQuestions) {
            const section = sectionMap.get(question.sectionId);
            if (!section) continue;

            const area = areaMap.get(section.areaId);
            if (!area) continue;

            const typePrefix = area.type === "pemenuhan" ? "I" : "II";
            const fullKode = `${typePrefix}.${area.kode}.${section.kode}.${question.kode}`;

            result.push({
                _id: question._id,
                kode: question.kode,
                fullKode,
                pertanyaan: question.pertanyaan,
                sectionId: section._id,
                sectionName: section.name,
                sectionKode: section.kode,
                areaId: area._id,
                areaName: area.name,
                areaKode: area.kode,
                type: area.type,
            });
        }

        return result;
    },
});

