import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const sendMessage = mutation({
    args: {
        text: v.string(),
        author: v.string(),
    },
    handler: async (ctx, args) => {
        return await ctx.db.insert("messages", {
            text: args.text,
            author: args.author,
            timestamp: Date.now(),
        });
    },
});

/**
 * Remove documents field from all submissions
 * This migration removes the documents array field from all submissions
 * and migrates any existing documents to the files table
 * 
 * Note: This will completely remove the documents field from the database
 */
export const removeDocumentsField = mutation({
    args: {},
    handler: async (ctx) => {
        // Get all submissions - we need to query them to access the raw documents
        const submissions = await ctx.db.query("submissions").collect();

        let updated = 0;
        let skipped = 0;
        let errors = 0;

        for (const submission of submissions) {
            try {
                // Get the raw document directly to check for documents field
                // Using get() will give us the actual document with all fields
                const rawDoc = await ctx.db.get(submission._id);
                if (!rawDoc) {
                    skipped++;
                    continue;
                }

                // Type assertion to access documents field if it exists
                const rawSubmission = rawDoc as typeof submission & {
                    documents?: Array<{
                        fileId: string;
                        fileName: string;
                        webViewLink: string;
                        folderId?: string;
                        parentFolderId?: string;
                    }>;
                };

                // Check if submission has documents field
                const hasDocuments = rawSubmission && 'documents' in rawSubmission && rawSubmission.documents !== undefined;

                if (hasDocuments) {
                    const documents = rawSubmission.documents || [];

                    // Create new submission object WITHOUT documents field
                    // This will completely remove the documents field when we replace
                    const newSubmission = {
                        userId: submission.userId,
                        questionId: submission.questionId,
                        year: submission.year,
                        jawaban: submission.jawaban,
                        keterangan: submission.keterangan,
                        updatedAt: submission.updatedAt,
                    };

                    // Replace the entire document - this removes any fields not in newSubmission
                    // The documents field will be completely removed from the database
                    await ctx.db.replace(submission._id, newSubmission);

                    // Migrate documents to files table if they exist
                    if (documents.length > 0) {
                        const existingFiles = await ctx.db
                            .query("files")
                            .withIndex("by_submission", (q) => q.eq("submissionId", submission._id))
                            .collect();

                        // Only migrate if files don't already exist
                        if (existingFiles.length === 0) {
                            const now = Date.now();
                            for (const doc of documents) {
                                if (doc?.fileId && doc?.fileName && doc?.webViewLink) {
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
            message: `Migration complete. Updated ${updated} submissions, skipped ${skipped} (already clean), ${errors} errors.`,
        };
    },
});

