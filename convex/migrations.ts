import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

/**
 * Migration: Remove documents field from submissions table
 * This migration removes the documents array field from all submissions
 * as files are now stored in a separate files table
 * 
 * Note: This uses replace to recreate documents without the documents field
 */
export const removeDocumentsFromSubmissions = mutation({
    args: {},
    handler: async (ctx) => {
        // Get all submissions
        const submissions = await ctx.db.query("submissions").collect();

        let updated = 0;
        let skipped = 0;
        let errors = 0;

        for (const submission of submissions) {
            try {
                // Get the raw document (may include documents field from old schema)
                // Type assertion needed because old documents may have extra fields
                const rawSubmission = submission as typeof submission & { documents?: Array<{ fileId: string; fileName: string; webViewLink: string; folderId?: string; parentFolderId?: string }> };

                // Check if submission has documents field (old schema)
                if (rawSubmission.documents !== undefined) {
                    // Get the documents array to migrate to files table if needed
                    const documents = rawSubmission.documents || [];

                    // Create new submission object without documents field
                    // Only include fields that are in the current schema
                    const newSubmission = {
                        userId: submission.userId,
                        questionId: submission.questionId,
                        year: submission.year,
                        jawaban: submission.jawaban,
                        keterangan: submission.keterangan,
                        updatedAt: submission.updatedAt,
                    };

                    // Replace the document to remove the documents field
                    await ctx.db.replace(submission._id, newSubmission);

                    // If there were documents, migrate them to files table
                    if (documents && Array.isArray(documents) && documents.length > 0) {
                        // Check if files already exist for this submission
                        const existingFiles = await ctx.db
                            .query("files")
                            .withIndex("by_submission", (q) => q.eq("submissionId", submission._id))
                            .collect();

                        // Only migrate if files don't already exist
                        if (existingFiles.length === 0) {
                            const now = Date.now();
                            for (const doc of documents) {
                                if (doc && doc.fileId && doc.fileName && doc.webViewLink) {
                                    await ctx.db.insert("files", {
                                        submissionId: submission._id,
                                        fileId: doc.fileId,
                                        fileName: doc.fileName,
                                        webViewLink: doc.webViewLink,
                                        folderId: doc.folderId || doc.parentFolderId || "",
                                        createdAt: now,
                                        updatedAt: now,
                                    });
                                }
                            }
                        }
                    }

                    updated++;
                } else {
                    skipped++;
                }
            } catch (error) {
                console.error(`Error updating submission ${submission._id}:`, error);
                errors++;
            }
        }

        return {
            total: submissions.length,
            updated,
            skipped,
            errors,
            message: `Migration complete. Updated ${updated} submissions, skipped ${skipped} (already migrated), ${errors} errors.`,
        };
    },
});

/**
 * Migration: Clean up folders table
 * This migration ensures folderName and baseRootFolderId are properly set
 */
export const cleanupFolders = mutation({
    args: {},
    handler: async (ctx) => {
        const folders = await ctx.db.query("folders").collect();

        let updated = 0;
        let skipped = 0;

        for (const folder of folders) {
            const updates: Partial<{ folderName: string; baseRootFolderId: string | null }> = {};
            let needsUpdate = false;

            // Check if folder has old folderPath field
            // Type assertion needed because old folders may have extra fields
            const rawFolder = folder as typeof folder & { folderPath?: string };
            if (rawFolder.folderPath !== undefined && !folder.folderName) {
                // Extract folder name from path
                const folderPath = rawFolder.folderPath;
                if (folderPath) {
                    const pathParts = folderPath.split('/');
                    updates.folderName = pathParts[pathParts.length - 1] || folderPath;
                    needsUpdate = true;
                }
            }

            // Ensure baseRootFolderId is set for year folders
            if (!folder.baseRootFolderId && !folder.type && !folder.areaId && !folder.sectionId && !folder.questionId) {
                // This is a year folder, set baseRootFolderId to itself
                updates.baseRootFolderId = folder.folderId;
                needsUpdate = true;
            }

            if (needsUpdate) {
                try {
                    await ctx.db.patch(folder._id, updates as Partial<typeof folder>);
                    updated++;
                } catch (error) {
                    console.error(`Error updating folder ${folder._id}:`, error);
                    skipped++;
                }
            } else {
                skipped++;
            }
        }

        return {
            total: folders.length,
            updated,
            skipped,
            message: `Folder cleanup complete. Updated ${updated} folders, skipped ${skipped} (already clean).`,
        };
    },
});

/**
 * Export all data from dev environment for migration to production
 * Returns all data with old IDs preserved for ID mapping during import
 */
export const exportAllData = query({
    args: {},
    handler: async (ctx) => {
        const data = {
            users: await ctx.db.query("users").collect(),
            areas: await ctx.db.query("areas").collect(),
            sections: await ctx.db.query("sections").collect(),
            questions: await ctx.db.query("questions").collect(),
            lke_years: await ctx.db.query("lke_years").collect(),
            submissions: await ctx.db.query("submissions").collect(),
            files: await ctx.db.query("files").collect(),
            folders: await ctx.db.query("folders").collect(),
            file_locations: await ctx.db.query("file_locations").collect(),
            messages: await ctx.db.query("messages").collect(),
        };

        return data;
    },
});

/**
 * Import data from dev to production
 * Handles ID mapping for relationships
 */
export const importAllData = mutation({
    args: {
        data: v.object({
            users: v.array(v.any()),
            areas: v.array(v.any()),
            sections: v.array(v.any()),
            questions: v.array(v.any()),
            lke_years: v.array(v.any()),
            submissions: v.array(v.any()),
            files: v.array(v.any()),
            folders: v.array(v.any()),
            file_locations: v.array(v.any()),
            messages: v.array(v.any()),
        }),
    },
    handler: async (ctx, { data }) => {
        // ID mapping: oldId -> newId
        const idMaps: Record<string, Record<string, string>> = {
            users: {},
            areas: {},
            sections: {},
            questions: {},
            lke_years: {},
            submissions: {},
            files: {},
            folders: {},
            file_locations: {},
            messages: {},
        };

        const results: Record<string, { inserted: number; skipped: number; errors: number }> = {};

        // 1. Import users first (no dependencies)
        const usersResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const user of data.users) {
            try {
                const existing = await ctx.db
                    .query("users")
                    .withIndex("by_username", (q) => q.eq("username", user.username))
                    .first();

                if (existing) {
                    idMaps.users[user._id] = existing._id;
                    usersResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("users", {
                        username: user.username,
                        password: user.password,
                        role: user.role,
                        createdAt: user.createdAt,
                    });
                    idMaps.users[user._id] = newId;
                    usersResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing user ${user._id}:`, error);
                usersResult.errors++;
            }
        }
        results.users = usersResult;

        // 2. Import areas (no dependencies)
        const areasResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const area of data.areas) {
            try {
                const existing = await ctx.db
                    .query("areas")
                    .withIndex("by_type", (q) => q.eq("type", area.type))
                    .filter((q) => q.eq(q.field("kode"), area.kode))
                    .first();

                if (existing) {
                    idMaps.areas[area._id] = existing._id;
                    areasResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("areas", {
                        name: area.name,
                        type: area.type,
                        kode: area.kode,
                    });
                    idMaps.areas[area._id] = newId;
                    areasResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing area ${area._id}:`, error);
                areasResult.errors++;
            }
        }
        results.areas = areasResult;

        // 3. Import sections (depends on areas)
        const sectionsResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const section of data.sections) {
            try {
                const newAreaId = idMaps.areas[section.areaId];
                if (!newAreaId) {
                    sectionsResult.errors++;
                    continue;
                }

                const existing = await ctx.db
                    .query("sections")
                    .withIndex("by_area", (q) => q.eq("areaId", newAreaId as Id<"areas">))
                    .filter((q) => q.eq(q.field("kode"), section.kode))
                    .first();

                if (existing) {
                    idMaps.sections[section._id] = existing._id;
                    sectionsResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("sections", {
                        areaId: newAreaId as Id<"areas">,
                        name: section.name,
                        score: section.score,
                        kode: section.kode,
                    });
                    idMaps.sections[section._id] = newId;
                    sectionsResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing section ${section._id}:`, error);
                sectionsResult.errors++;
            }
        }
        results.sections = sectionsResult;

        // 4. Import questions (depends on sections)
        const questionsResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const question of data.questions) {
            try {
                const newSectionId = idMaps.sections[question.sectionId];
                if (!newSectionId) {
                    questionsResult.errors++;
                    continue;
                }

                const existing = await ctx.db
                    .query("questions")
                    .withIndex("by_section", (q) => q.eq("sectionId", newSectionId as Id<"sections">))
                    .filter((q) => q.eq(q.field("kode"), question.kode))
                    .first();

                if (existing) {
                    idMaps.questions[question._id] = existing._id;
                    questionsResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("questions", {
                        sectionId: newSectionId as Id<"sections">,
                        pertanyaan: question.pertanyaan,
                        penjelasan: question.penjelasan,
                        kode: question.kode,
                        pilihan_jawaban: question.pilihan_jawaban,
                    });
                    idMaps.questions[question._id] = newId;
                    questionsResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing question ${question._id}:`, error);
                questionsResult.errors++;
            }
        }
        results.questions = questionsResult;

        // 5. Import lke_years (no dependencies)
        const lkeYearsResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const year of data.lke_years) {
            try {
                const existing = await ctx.db
                    .query("lke_years")
                    .withIndex("by_year", (q) => q.eq("year", year.year))
                    .first();

                if (existing) {
                    idMaps.lke_years[year._id] = existing._id;
                    lkeYearsResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("lke_years", {
                        year: year.year,
                        isOpen: year.isOpen,
                        createdAt: year.createdAt,
                    });
                    idMaps.lke_years[year._id] = newId;
                    lkeYearsResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing lke_year ${year._id}:`, error);
                lkeYearsResult.errors++;
            }
        }
        results.lke_years = lkeYearsResult;

        // 6. Import folders (depends on areas, sections, questions)
        const foldersResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const folder of data.folders) {
            try {
                const existing = await ctx.db
                    .query("folders")
                    .filter((q) => q.eq(q.field("folderId"), folder.folderId))
                    .first();

                if (existing) {
                    idMaps.folders[folder._id] = existing._id;
                    foldersResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("folders", {
                        year: folder.year,
                        type: folder.type,
                        areaId: folder.areaId ? (idMaps.areas[folder.areaId] as Id<"areas">) : null,
                        sectionId: folder.sectionId ? (idMaps.sections[folder.sectionId] as Id<"sections">) : null,
                        questionId: folder.questionId ? (idMaps.questions[folder.questionId] as Id<"questions">) : null,
                        folderId: folder.folderId,
                        folderName: folder.folderName,
                        webViewLink: folder.webViewLink,
                        baseRootFolderId: folder.baseRootFolderId,
                        createdAt: folder.createdAt,
                        updatedAt: folder.updatedAt,
                    });
                    idMaps.folders[folder._id] = newId;
                    foldersResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing folder ${folder._id}:`, error);
                foldersResult.errors++;
            }
        }
        results.folders = foldersResult;

        // 7. Import submissions (depends on users and questions)
        const submissionsResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const submission of data.submissions) {
            try {
                const newUserId = idMaps.users[submission.userId];
                const newQuestionId = idMaps.questions[submission.questionId];

                if (!newUserId || !newQuestionId) {
                    submissionsResult.errors++;
                    continue;
                }

                const existing = await ctx.db
                    .query("submissions")
                    .withIndex("by_user_year", (q) => q.eq("userId", newUserId as Id<"users">).eq("year", submission.year))
                    .filter((q) => q.eq(q.field("questionId"), newQuestionId as Id<"questions">))
                    .first();

                if (existing) {
                    idMaps.submissions[submission._id] = existing._id;
                    submissionsResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("submissions", {
                        userId: newUserId as Id<"users">,
                        questionId: newQuestionId as Id<"questions">,
                        year: submission.year,
                        jawaban: submission.jawaban,
                        keterangan: submission.keterangan,
                        updatedAt: submission.updatedAt,
                    });
                    idMaps.submissions[submission._id] = newId;
                    submissionsResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing submission ${submission._id}:`, error);
                submissionsResult.errors++;
            }
        }
        results.submissions = submissionsResult;

        // 8. Import files (depends on submissions)
        const filesResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const file of data.files) {
            try {
                const newSubmissionId = idMaps.submissions[file.submissionId];
                if (!newSubmissionId) {
                    filesResult.errors++;
                    continue;
                }

                const existing = await ctx.db
                    .query("files")
                    .withIndex("by_fileId", (q) => q.eq("fileId", file.fileId))
                    .filter((q) => q.eq(q.field("submissionId"), newSubmissionId as Id<"submissions">))
                    .first();

                if (existing) {
                    idMaps.files[file._id] = existing._id;
                    filesResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("files", {
                        submissionId: newSubmissionId as Id<"submissions">,
                        fileId: file.fileId,
                        fileName: file.fileName,
                        webViewLink: file.webViewLink,
                        folderId: file.folderId,
                        createdAt: file.createdAt,
                        updatedAt: file.updatedAt,
                    });
                    idMaps.files[file._id] = newId;
                    filesResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing file ${file._id}:`, error);
                filesResult.errors++;
            }
        }
        results.files = filesResult;

        // 9. Import file_locations (depends on questions)
        const fileLocationsResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const fileLocation of data.file_locations) {
            try {
                const newQuestionId = idMaps.questions[fileLocation.questionId];
                if (!newQuestionId) {
                    fileLocationsResult.errors++;
                    continue;
                }

                const existing = await ctx.db
                    .query("file_locations")
                    .withIndex("by_fileId", (q) => q.eq("fileId", fileLocation.fileId))
                    .filter((q) => q.eq(q.field("questionId"), newQuestionId as Id<"questions">))
                    .filter((q) => q.eq(q.field("year"), fileLocation.year))
                    .first();

                if (existing) {
                    idMaps.file_locations[fileLocation._id] = existing._id;
                    fileLocationsResult.skipped++;
                } else {
                    const newId = await ctx.db.insert("file_locations", {
                        fileId: fileLocation.fileId,
                        questionId: newQuestionId as Id<"questions">,
                        year: fileLocation.year,
                        fileName: fileLocation.fileName,
                        createdAt: fileLocation.createdAt,
                    });
                    idMaps.file_locations[fileLocation._id] = newId;
                    fileLocationsResult.inserted++;
                }
            } catch (error) {
                console.error(`Error importing file_location ${fileLocation._id}:`, error);
                fileLocationsResult.errors++;
            }
        }
        results.file_locations = fileLocationsResult;

        // 10. Import messages (no dependencies)
        const messagesResult = { inserted: 0, skipped: 0, errors: 0 };
        for (const message of data.messages) {
            try {
                const newId = await ctx.db.insert("messages", {
                    text: message.text,
                    author: message.author,
                    timestamp: message.timestamp,
                });
                idMaps.messages[message._id] = newId;
                messagesResult.inserted++;
            } catch (error) {
                console.error(`Error importing message ${message._id}:`, error);
                messagesResult.errors++;
            }
        }
        results.messages = messagesResult;

        return {
            results,
            idMaps,
            message: "Data import complete. Check results for details.",
        };
    },
});

