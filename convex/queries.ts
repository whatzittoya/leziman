import { query } from "./_generated/server";
import { v } from "convex/values";

export const getMessages = query({
    args: {},
    handler: async (ctx) => {
        return await ctx.db.query("messages").collect();
    },
});

// Get all searchable data for a specific year
export const getAllSearchableData = query({
    args: { year: v.number() },
    handler: async (ctx) => {
        const allAreas = await ctx.db.query("areas").collect();

        const searchableItems: Array<{
            areaId: string;
            areaName: string;
            areaType: string;
            areaKode: number;
            sectionId: string;
            sectionName: string;
            sectionKode: string;
            questionId: string;
            questionPertanyaan: string;
            questionPenjelasan: string;
            questionKode: string;
        }> = [];

        for (const area of allAreas) {
            const sections = await ctx.db
                .query("sections")
                .withIndex("by_area", (q) => q.eq("areaId", area._id))
                .collect();

            for (const section of sections) {
                const questions = await ctx.db
                    .query("questions")
                    .withIndex("by_section", (q) => q.eq("sectionId", section._id))
                    .collect();

                for (const question of questions) {
                    searchableItems.push({
                        areaId: area._id,
                        areaName: area.name,
                        areaType: area.type,
                        areaKode: area.kode,
                        sectionId: section._id,
                        sectionName: section.name,
                        sectionKode: section.kode,
                        questionId: question._id,
                        questionPertanyaan: question.pertanyaan,
                        questionPenjelasan: question.penjelasan,
                        questionKode: question.kode,
                    });
                }
            }
        }

        return searchableItems;
    },
});

// Get all submissions for search
export const getAllSubmissionsForSearch = query({
    args: { year: v.number(), userId: v.id("users") },
    handler: async (ctx, { year, userId }) => {
        const submissions = await ctx.db
            .query("submissions")
            .withIndex("by_user_year", (q) => q.eq("userId", userId).eq("year", year))
            .collect();

        if (submissions.length === 0) {
            return [];
        }

        // Fetch all related data in batches to avoid N+1 queries
        const questionIds = new Set(submissions.map(s => s.questionId));
        const questions = await Promise.all(
            Array.from(questionIds).map(id => ctx.db.get(id))
        );
        const questionMap = new Map(questions.filter(q => q).map(q => [q!._id, q!]));

        const sectionIds = new Set(questions.filter(q => q).map(q => q!.sectionId));
        const sections = await Promise.all(
            Array.from(sectionIds).map(id => ctx.db.get(id))
        );
        const sectionMap = new Map(sections.filter(s => s).map(s => [s!._id, s!]));

        const areaIds = new Set(sections.filter(s => s).map(s => s!.areaId));
        const areas = await Promise.all(
            Array.from(areaIds).map(id => ctx.db.get(id))
        );
        const areaMap = new Map(areas.filter(a => a).map(a => [a!._id, a!]));

        // Fetch files for all submissions in parallel (batched approach)
        const submissionIds = submissions.map(s => s._id);
        const filesBySubmissionArray = await Promise.all(
            submissionIds.map(submissionId =>
                ctx.db
                    .query("files")
                    .withIndex("by_submission", (q) => q.eq("submissionId", submissionId))
                    .collect()
            )
        );

        // Create a map of submissionId -> files
        const filesBySubmission = new Map<string, typeof filesBySubmissionArray[0]>();
        submissionIds.forEach((submissionId, index) => {
            filesBySubmission.set(submissionId, filesBySubmissionArray[index]);
        });

        const result = [];
        for (const submission of submissions) {
            const question = questionMap.get(submission.questionId);
            if (!question) continue;

            const section = sectionMap.get(question.sectionId);
            if (!section) continue;

            const area = areaMap.get(section.areaId);
            if (!area) continue;

            // Get files for this submission
            const files = filesBySubmission.get(submission._id) || [];

            result.push({
                questionId: question._id,
                jawaban: submission.jawaban,
                keterangan: submission.keterangan,
                documents: files.map((f) => ({
                    fileId: f.fileId,
                    fileName: f.fileName,
                    webViewLink: f.webViewLink,
                })),
                areaId: area._id,
                areaName: area.name,
                areaType: area.type,
                sectionId: section._id,
                sectionName: section.name,
            });
        }

        return result;
    },
});

