import { mutation } from "./_generated/server";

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

