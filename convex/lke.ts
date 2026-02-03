import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// Get all years where isOpen=true
export const getOpenYears = query({
    args: {},
    handler: async (ctx) => {
        return await ctx.db
            .query("lke_years")
            .withIndex("by_isOpen", (q) => q.eq("isOpen", true))
            .collect();
    },
});

// Get the most recent open year
export const getLatestOpenYear = query({
    args: {},
    handler: async (ctx) => {
        const openYears = await ctx.db
            .query("lke_years")
            .withIndex("by_isOpen", (q) => q.eq("isOpen", true))
            .collect();

        if (openYears.length === 0) return null;
        return openYears.sort((a, b) => b.year - a.year)[0];
    },
});

// Get all years (for admin)
export const getAllYears = query({
    args: {},
    handler: async (ctx) => {
        const years = await ctx.db.query("lke_years").collect();
        return years.sort((a, b) => b.year - a.year);
    },
});

// Create new LKE year
export const createYear = mutation({
    args: {
        year: v.number(),
        isOpen: v.boolean(),
    },
    handler: async (ctx, { year, isOpen }) => {
        return await ctx.db.insert("lke_years", {
            year,
            isOpen,
            createdAt: Date.now(),
        });
    },
});

// Toggle year status
export const toggleYearStatus = mutation({
    args: {
        yearId: v.id("lke_years"),
        isOpen: v.boolean(),
    },
    handler: async (ctx, { yearId, isOpen }) => {
        await ctx.db.patch(yearId, { isOpen });
    },
});

// Get submission for a specific question
export const getSubmission = query({
    args: {
        userId: v.id("users"),
        questionId: v.id("questions"),
        year: v.number(),
    },
    handler: async (ctx, { userId, questionId, year }) => {
        const submissions = await ctx.db
            .query("submissions")
            .withIndex("by_question_year", (q) =>
                q.eq("questionId", questionId).eq("year", year)
            )
            .collect();

        const submission = submissions.find((s) => s.userId === userId);
        if (!submission) return null;

        // Get files for this submission
        const files = await ctx.db
            .query("files")
            .withIndex("by_submission", (q) => q.eq("submissionId", submission._id))
            .collect();

        return {
            ...submission,
            documents: files.map((f) => ({
                fileId: f.fileId,
                fileName: f.fileName,
                webViewLink: f.webViewLink,
            })),
        };
    },
});

// Get all submissions for a year
export const getSubmissionsByYear = query({
    args: {
        userId: v.id("users"),
        year: v.number(),
    },
    handler: async (ctx, { userId, year }) => {
        return await ctx.db
            .query("submissions")
            .withIndex("by_user_year", (q) =>
                q.eq("userId", userId).eq("year", year)
            )
            .collect();
    },
});

// Get all submissions with documents for a user and year
export const getAllSubmissionsWithDocuments = query({
    args: {
        userId: v.id("users"),
        year: v.number(),
    },
    handler: async (ctx, { userId, year }) => {
        try {
            const submissions = await ctx.db
                .query("submissions")
                .withIndex("by_user_year", (q) =>
                    q.eq("userId", userId).eq("year", year)
                )
                .collect();

            if (submissions.length === 0) {
                return {};
            }

            const submissionIds = submissions.map((s) => s._id);
            const filesBySubmissionArray = await Promise.all(
                submissionIds.map((submissionId) =>
                    ctx.db
                        .query("files")
                        .withIndex("by_submission", (q) =>
                            q.eq("submissionId", submissionId)
                        )
                        .collect()
                )
            );

            const filesBySubmission = new Map<
                string,
                (typeof filesBySubmissionArray)[0]
            >();
            submissionIds.forEach((submissionId, index) => {
                filesBySubmission.set(
                    String(submissionId),
                    filesBySubmissionArray[index] ?? []
                );
            });

            const submissionsWithFiles = submissions.map((submission) => {
                const files =
                    filesBySubmission.get(String(submission._id)) ?? [];
                return {
                    ...submission,
                    jawaban: submission.jawaban ?? "",
                    keterangan: submission.keterangan ?? "",
                    documents: files.map((f) => ({
                        fileId: f.fileId ?? "",
                        fileName: f.fileName ?? "",
                        webViewLink: f.webViewLink ?? "",
                    })),
                };
            });

            const submissionMap: Record<
                string,
                (typeof submissionsWithFiles)[0]
            > = {};
            submissionsWithFiles.forEach((submission) => {
                submissionMap[String(submission.questionId)] = submission;
            });

            return submissionMap;
        } catch {
            return {};
        }
    },
});

// Upsert submission
export const upsertSubmission = mutation({
    args: {
        userId: v.id("users"),
        questionId: v.id("questions"),
        year: v.number(),
        jawaban: v.string(),
        keterangan: v.string(),
        documents: v.array(
            v.object({
                fileId: v.string(),
                fileName: v.string(),
                webViewLink: v.string(),
                folderId: v.optional(v.string()),
            })
        ),
    },
    handler: async (ctx, args) => {
        const existing = await ctx.db
            .query("submissions")
            .withIndex("by_question_year", (q) =>
                q.eq("questionId", args.questionId).eq("year", args.year)
            )
            .filter((q) => q.eq(q.field("userId"), args.userId))
            .first();

        let submissionId: Id<"submissions">;
        if (existing) {
            // Check if anything actually changed
            const jawabanChanged = existing.jawaban !== args.jawaban;
            const keteranganChanged = existing.keterangan !== args.keterangan;

            // Compare documents - check if fileIds changed
            const existingFileIds = new Set(
                (await ctx.db
                    .query("files")
                    .withIndex("by_submission", (q) => q.eq("submissionId", existing._id))
                    .collect())
                    .map(f => f.fileId)
            );
            const incomingFileIds = new Set(args.documents.map(d => d.fileId));
            const documentsChanged =
                existingFileIds.size !== incomingFileIds.size ||
                [...incomingFileIds].some(id => !existingFileIds.has(id)) ||
                [...existingFileIds].some(id => !incomingFileIds.has(id));

            // Only update if something actually changed
            if (jawabanChanged || keteranganChanged || documentsChanged) {
                await ctx.db.patch(existing._id, {
                    jawaban: args.jawaban,
                    keterangan: args.keterangan,
                    updatedAt: Date.now(),
                });
            }
            submissionId = existing._id;
        } else {
            submissionId = await ctx.db.insert("submissions", {
                userId: args.userId,
                questionId: args.questionId,
                year: args.year,
                jawaban: args.jawaban,
                keterangan: args.keterangan,
                updatedAt: Date.now(),
            });
        }

        // Update files for this submission
        const existingFiles = await ctx.db
            .query("files")
            .withIndex("by_submission", (q) => q.eq("submissionId", submissionId))
            .collect();

        // Get fileIds from incoming documents
        const incomingFileIds = new Set(args.documents.map((d) => d.fileId));

        // Delete files that are no longer in the documents array
        for (const file of existingFiles) {
            if (!incomingFileIds.has(file.fileId)) {
                await ctx.db.delete(file._id);
            }
        }

        // Add or update files
        const now = Date.now();
        for (const doc of args.documents) {
            const existingFile = existingFiles.find((f) => f.fileId === doc.fileId);
            if (existingFile) {
                // Check if file metadata actually changed
                const fileNameChanged = existingFile.fileName !== doc.fileName;
                const webViewLinkChanged = existingFile.webViewLink !== doc.webViewLink;
                const folderIdChanged = (existingFile.folderId || "") !== (doc.folderId || "");

                // Only update if something actually changed
                if (fileNameChanged || webViewLinkChanged || folderIdChanged) {
                    await ctx.db.patch(existingFile._id, {
                        fileName: doc.fileName,
                        webViewLink: doc.webViewLink,
                        folderId: doc.folderId || existingFile.folderId,
                        updatedAt: now,
                    });
                }
            } else {
                // Create new file
                await ctx.db.insert("files", {
                    submissionId: submissionId,
                    fileId: doc.fileId,
                    fileName: doc.fileName,
                    webViewLink: doc.webViewLink,
                    folderId: doc.folderId || "",
                    createdAt: now,
                    updatedAt: now,
                });
            }
        }

        return submissionId;
    },
});

// Get full LKE data with hierarchy - OPTIMIZED with batch fetching
export const getFullLKEData = query({
    args: {
        year: v.number(),
    },
    handler: async (ctx, { year }) => {
        // Fetch all data in parallel (3 queries total instead of N+1)
        const [allAreas, allSections, allQuestions] = await Promise.all([
            ctx.db.query("areas").collect(),
            ctx.db.query("sections").collect(),
            ctx.db.query("questions").collect(),
        ]);

        // Build lookup maps for efficient joins
        const sectionsByArea = new Map<string, typeof allSections>();
        for (const section of allSections) {
            const areaId = section.areaId;
            if (!sectionsByArea.has(areaId)) {
                sectionsByArea.set(areaId, []);
            }
            sectionsByArea.get(areaId)!.push(section);
        }

        const questionsBySection = new Map<string, typeof allQuestions>();
        for (const question of allQuestions) {
            const sectionId = question.sectionId;
            if (!questionsBySection.has(sectionId)) {
                questionsBySection.set(sectionId, []);
            }
            questionsBySection.get(sectionId)!.push(question);
        }

        // Build hierarchy in memory (no additional queries)
        const buildAreaData = (areas: typeof allAreas) => {
            return areas.map((area) => {
                const sections = sectionsByArea.get(area._id) || [];
                const sectionsWithQuestions = sections.map((section) => ({
                    ...section,
                    questions: questionsBySection.get(section._id) || [],
                }));
                return { ...area, sections: sectionsWithQuestions };
            });
        };

        return {
            pemenuhan: buildAreaData(allAreas.filter((a) => a.type === "pemenuhan")),
            reform: buildAreaData(allAreas.filter((a) => a.type === "reform")),
        };
    },
});

// Get or create folder for a specific hierarchy level
// Returns folder info: { folderId, webViewLink } if exists, otherwise creates new
export const getOrCreateFolder = mutation({
    args: {
        year: v.number(),
        type: v.union(v.literal("pemenuhan"), v.literal("reform"), v.null()),
        areaId: v.union(v.id("areas"), v.null()),
        sectionId: v.union(v.id("sections"), v.null()),
        questionId: v.union(v.id("questions"), v.null()),
        folderId: v.string(),
        folderName: v.string(),
        webViewLink: v.string(),
        baseRootFolderId: v.union(v.string(), v.null()),
    },
    handler: async (ctx, args) => {
        // Check existing folder in Convex (source of truth)
        // Hierarchy: year → type → area → section → question

        if (args.questionId) {
            // Level 4: Question folder
            const existing = await ctx.db
                .query("folders")
                .withIndex("by_question_year", (q) =>
                    q.eq("questionId", args.questionId).eq("year", args.year)
                )
                .first();

            if (existing) {
                // Return existing folder info - Convex is source of truth
                return { folderId: existing.folderId, webViewLink: existing.webViewLink };
            }
        } else if (args.sectionId) {
            // Level 3: Section folder
            const existing = await ctx.db
                .query("folders")
                .withIndex("by_section_year", (q) =>
                    q.eq("sectionId", args.sectionId).eq("year", args.year)
                )
                .filter((q) => q.eq(q.field("questionId"), null))
                .first();

            if (existing) {
                return { folderId: existing.folderId, webViewLink: existing.webViewLink };
            }
        } else if (args.areaId) {
            // Level 2: Area folder
            const existing = await ctx.db
                .query("folders")
                .withIndex("by_area_year", (q) =>
                    q.eq("areaId", args.areaId).eq("year", args.year)
                )
                .filter((q) => q.eq(q.field("sectionId"), null))
                .first();

            if (existing) {
                return { folderId: existing.folderId, webViewLink: existing.webViewLink };
            }
        } else if (args.type) {
            // Level 1: Type folder (pemenuhan/reform)
            const existing = await ctx.db
                .query("folders")
                .withIndex("by_year_type", (q) =>
                    q.eq("year", args.year).eq("type", args.type)
                )
                .filter((q) => q.eq(q.field("areaId"), null))
                .first();

            if (existing) {
                return { folderId: existing.folderId, webViewLink: existing.webViewLink };
            }
        } else {
            // Level 0: Year folder (should not normally be stored separately)
            // Year is always in the path but not stored as a separate folder record
            // This case should not happen with current structure
        }

        // Folder doesn't exist in Convex - create new record
        const now = Date.now();
        await ctx.db.insert("folders", {
            year: args.year,
            type: args.type,
            areaId: args.areaId,
            sectionId: args.sectionId,
            questionId: args.questionId,
            folderId: args.folderId,
            folderName: args.folderName,
            webViewLink: args.webViewLink,
            baseRootFolderId: args.baseRootFolderId,
            createdAt: now,
            updatedAt: now,
        });

        return { folderId: args.folderId, webViewLink: args.webViewLink };
    },
});

// Get folder by year and folderName (for year folders)
export const getFolderByYear = query({
    args: {
        year: v.number(),
        folderName: v.string(),
    },
    handler: async (ctx, { year, folderName }) => {
        return await ctx.db
            .query("folders")
            .filter((q) =>
                q.and(
                    q.eq(q.field("year"), year),
                    q.eq(q.field("folderName"), folderName),
                    q.eq(q.field("type"), null),
                    q.eq(q.field("areaId"), null),
                    q.eq(q.field("sectionId"), null),
                    q.eq(q.field("questionId"), null)
                )
            )
            .first();
    },
});

// Get folder by question and year
export const getFolderByQuestion = query({
    args: {
        questionId: v.id("questions"),
        year: v.number(),
    },
    handler: async (ctx, { questionId, year }) => {
        return await ctx.db
            .query("folders")
            .withIndex("by_question_year", (q) =>
                q.eq("questionId", questionId).eq("year", year)
            )
            .first();
    },
});

// Get folder by type and year
export const getFolderByType = query({
    args: {
        type: v.union(v.literal("pemenuhan"), v.literal("reform")),
        year: v.number(),
    },
    handler: async (ctx, { type, year }) => {
        return await ctx.db
            .query("folders")
            .withIndex("by_year_type", (q) =>
                q.eq("year", year).eq("type", type)
            )
            .filter((q) => q.eq(q.field("areaId"), null))
            .first();
    },
});

// Get folder by area and year
export const getFolderByArea = query({
    args: {
        areaId: v.id("areas"),
        year: v.number(),
    },
    handler: async (ctx, { areaId, year }) => {
        return await ctx.db
            .query("folders")
            .withIndex("by_area_year", (q) =>
                q.eq("areaId", areaId).eq("year", year)
            )
            .filter((q) => q.eq(q.field("sectionId"), null))
            .first();
    },
});

// Get folder by section and year
export const getFolderBySection = query({
    args: {
        sectionId: v.id("sections"),
        year: v.number(),
    },
    handler: async (ctx, { sectionId, year }) => {
        return await ctx.db
            .query("folders")
            .withIndex("by_section_year", (q) =>
                q.eq("sectionId", sectionId).eq("year", year)
            )
            .filter((q) => q.eq(q.field("questionId"), null))
            .first();
    },
});

// Get all locations where a file is used
export const getFileLocations = query({
    args: {
        fileId: v.string(),
    },
    handler: async (ctx, { fileId }) => {
        return await ctx.db
            .query("file_locations")
            .withIndex("by_fileId", (q) => q.eq("fileId", fileId))
            .collect();
    },
});

// Prepare file copy - get target folder info
export const prepareFileCopy = mutation({
    args: {
        targetQuestionId: v.id("questions"),
        year: v.number(),
    },
    handler: async (ctx, { targetQuestionId, year }) => {
        const targetFolder = await ctx.db
            .query("folders")
            .withIndex("by_question_year", (q) =>
                q.eq("questionId", targetQuestionId).eq("year", year)
            )
            .first();

        if (!targetFolder) {
            throw new Error("Target question folder not found. Please upload a file to the target question first to create its folder structure.");
        }

        return {
            folderId: targetFolder.folderId,
            folderName: targetFolder.folderName,
        };
    },
});

// Finalize file copy - update DB with copied file
export const finalizeFileCopy = mutation({
    args: {
        sourceFileId: v.string(),
        sourceFileName: v.string(),
        targetQuestionId: v.id("questions"),
        newFileId: v.string(),
        newFileName: v.string(),
        newWebViewLink: v.string(),
        newFolderId: v.string(),
        year: v.number(),
        userId: v.id("users"),
    },
    handler: async (ctx, { sourceFileId, sourceFileName, targetQuestionId, newFileId, newFileName, newWebViewLink, newFolderId, year, userId }) => {
        // Get or create target question's submission
        let targetSubmission = await ctx.db
            .query("submissions")
            .withIndex("by_question_year", (q) =>
                q.eq("questionId", targetQuestionId).eq("year", year)
            )
            .filter((q) => q.eq(q.field("userId"), userId))
            .first();

        if (!targetSubmission) {
            // Create new submission
            const submissionId = await ctx.db.insert("submissions", {
                userId,
                questionId: targetQuestionId,
                year,
                jawaban: "",
                keterangan: "",
                updatedAt: Date.now(),
            });
            targetSubmission = await ctx.db.get(submissionId);
        }

        // Add file to files table
        const now = Date.now();
        await ctx.db.insert("files", {
            submissionId: targetSubmission!._id,
            fileId: newFileId,
            fileName: newFileName,
            webViewLink: newWebViewLink,
            folderId: newFolderId,
            createdAt: now,
            updatedAt: now,
        });

        // Track file location (track the original source fileId)
        await ctx.db.insert("file_locations", {
            fileId: sourceFileId,
            questionId: targetQuestionId,
            year,
            fileName: newFileName,
            createdAt: Date.now(),
        });

        return { success: true };
    },
});

// Get all question folders for a year - OPTIMIZED batch query
// This replaces individual getFolderByQuestion calls per question
export const getAllQuestionFolders = query({
    args: {
        year: v.number(),
    },
    handler: async (ctx, { year }) => {
        // Fetch all folders for questions in this year
        const folders = await ctx.db
            .query("folders")
            .filter((q) =>
                q.and(
                    q.eq(q.field("year"), year),
                    q.neq(q.field("questionId"), null)
                )
            )
            .collect();

        // Return as a map of questionId -> folder info
        const folderMap: Record<string, { folderId: string; webViewLink: string }> = {};
        for (const folder of folders) {
            if (folder.questionId) {
                folderMap[folder.questionId] = {
                    folderId: folder.folderId,
                    webViewLink: folder.webViewLink,
                };
            }
        }
        return folderMap;
    },
});

