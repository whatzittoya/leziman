import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

interface CSVRow {
    year: string;
    parent_id: string;
    parent_folder_name_full: string;
    parent_folder_kode: string;
    parent_folder_name: string;
    id: string;
    local_title: string;
    is_folder: string;
}

// Import Google Drive CSV and create folders/update submissions
export const importDriveCSV = mutation({
    args: {
        data: v.array(v.string()),
    },
    handler: async (ctx, { data }) => {
        if (data.length < 2) {
            throw new Error("CSV must have at least a header row and one data row");
        }

        // Parse CSV rows (semicolon-delimited)
        const rows: CSVRow[] = [];
        for (let i = 1; i < data.length; i++) {
            const parts = data[i].split(";");
            if (parts.length >= 8) {
                rows.push({
                    year: parts[0]?.trim() || "",
                    parent_id: parts[1]?.trim() || "",
                    parent_folder_name_full: parts[2]?.trim() || "",
                    parent_folder_kode: parts[3]?.trim() || "",
                    parent_folder_name: parts[4]?.trim() || "",
                    id: parts[5]?.trim() || "",
                    local_title: parts[6]?.trim() || "",
                    is_folder: parts[7]?.trim() || "",
                });
            }
        }

        if (rows.length === 0) {
            throw new Error("No valid rows found in CSV");
        }

        // Get year from first row
        const year = parseInt(rows[0].year);
        if (!year) {
            throw new Error("Invalid year in CSV");
        }

        // Build hierarchy map by id
        const itemMap = new Map<string, CSVRow>();
        const childrenMap = new Map<string, string[]>(); // parent_id -> [child_ids]

        for (const row of rows) {
            itemMap.set(row.id, row);
            if (!childrenMap.has(row.parent_id)) {
                childrenMap.set(row.parent_id, []);
            }
            childrenMap.get(row.parent_id)!.push(row.id);
        }

        // Get all LKE data for matching
        const allAreas = await ctx.db.query("areas").collect();
        const allSections = await ctx.db.query("sections").collect();
        const allQuestions = await ctx.db.query("questions").collect();

        // Helper to parse kode from format like "II.2.iii.a." or "II.2.iii.a"
        // Returns { type: "reform" | "pemenuhan", areaKode: number, sectionKode: string, questionKode: string }
        const parseKode = (kode: string): {
            type?: "pemenuhan" | "reform";
            areaKode?: number;
            sectionKode?: string;
            questionKode?: string;
        } => {
            if (!kode || !kode.trim()) return {};

            // Remove trailing dots and trim
            const cleanKode = kode.trim().replace(/\.+$/, "");
            const parts = cleanKode.split(".").map(p => p.trim()).filter(p => p);

            if (parts.length < 2) return {};

            const result: {
                type?: "pemenuhan" | "reform";
                areaKode?: number;
                sectionKode?: string;
                questionKode?: string;
            } = {};

            // First part: I or II (type)
            const firstPart = parts[0].toUpperCase();
            if (firstPart === "I") {
                result.type = "pemenuhan";
            } else if (firstPart === "II") {
                result.type = "reform";
            }

            // Second part: area kode (number)
            if (parts.length >= 2) {
                const areaKode = parseInt(parts[1]);
                if (!isNaN(areaKode)) {
                    result.areaKode = areaKode;
                }
            }

            // Third part: section kode (lowercase roman numeral or letter)
            if (parts.length >= 3) {
                result.sectionKode = parts[2].toLowerCase();
            }

            // Fourth part: question kode (lowercase letter)
            if (parts.length >= 4) {
                result.questionKode = parts[3].toLowerCase();
            }

            return result;
        };

        // Helper to match area by kode and type
        const findAreaByKode = (areaKode: number, type: "pemenuhan" | "reform") => {
            return allAreas.find(a => a.kode === areaKode && a.type === type);
        };

        // Helper to match section by kode and areaId
        const findSectionByKode = (sectionKode: string, areaId: string) => {
            return allSections.find(s =>
                s.areaId === areaId &&
                s.kode.toLowerCase() === sectionKode.toLowerCase()
            );
        };

        // Helper to match question by kode and sectionId
        const findQuestionByKode = (questionKode: string, sectionId: string) => {
            return allQuestions.find(q =>
                q.sectionId === sectionId &&
                q.kode.toLowerCase() === questionKode.toLowerCase()
            );
        };

        // Helper to format kode for filename (e.g., "II.2.iii.a.")
        const formatKodeForFilename = (
            type?: "pemenuhan" | "reform",
            areaKode?: number,
            sectionKode?: string,
            questionKode?: string
        ): string => {
            const parts: string[] = [];
            if (type) {
                parts.push(type === "pemenuhan" ? "I" : "II");
            }
            if (areaKode !== undefined) {
                parts.push(areaKode.toString());
            }
            if (sectionKode) {
                parts.push(sectionKode.toLowerCase());
            }
            if (questionKode) {
                parts.push(questionKode.toLowerCase());
            }
            return parts.length > 0 ? parts.join(".") + "." : "";
        };

        // Process items recursively
        const processedFolders = new Set<string>();
        const processedItems = new Set<string>();
        // Track processed file-question pairs to allow same file for multiple questions
        const processedFileQuestions = new Set<string>(); // format: "fileId-questionId"
        let foldersCreated = 0;
        let foldersUpdated = 0;
        let filesProcessed = 0;
        let submissionsUpdated = 0;
        let submissionsCreated = 0;

        // Get all users to create submissions for all users if needed
        const allUsers = await ctx.db.query("users").collect();

        // Pre-fetch all submissions for this year to avoid per-file queries
        const allSubmissions = await ctx.db
            .query("submissions")
            .filter((q) => q.eq(q.field("year"), year))
            .collect();

        // Pre-fetch all files for these submissions to avoid per-file queries
        const allFiles = await ctx.db
            .query("files")
            .collect();

        // Pre-fetch all folders for this year to avoid per-folder queries
        const allFolders = await ctx.db
            .query("folders")
            .filter((q) => q.eq(q.field("year"), year))
            .collect();

        // Build lookup maps for fast access
        // Map: questionId -> userId -> submission
        const submissionsMap = new Map<string, Map<string, typeof allSubmissions[0]>>();
        for (const submission of allSubmissions) {
            const questionKey = submission.questionId;
            if (!submissionsMap.has(questionKey)) {
                submissionsMap.set(questionKey, new Map());
            }
            submissionsMap.get(questionKey)!.set(submission.userId, submission);
        }

        // Map: submissionId -> Set<fileId>
        const filesMap = new Map<string, Set<string>>();
        for (const file of allFiles) {
            if (!filesMap.has(file.submissionId)) {
                filesMap.set(file.submissionId, new Set());
            }
            filesMap.get(file.submissionId)!.add(file.fileId);
        }

        // Map: folderId -> folder
        const foldersMap = new Map<string, typeof allFolders[0]>();
        for (const folder of allFolders) {
            foldersMap.set(folder.folderId, folder);
        }

        // Find root items (those with parent_id that doesn't exist in CSV, or root folder)
        const rootItems = rows.filter(r => !itemMap.has(r.parent_id) || r.parent_id === "");

        // Map to store hierarchy data for each item
        const hierarchyMap = new Map<string, {
            type?: "pemenuhan" | "reform";
            areaId?: string;
            sectionId?: string;
            questionId?: string;
        }>();

        const processItem = async (item: CSVRow, parentData?: {
            type?: "pemenuhan" | "reform";
            areaId?: string;
            sectionId?: string;
            questionId?: string;
        }) => {
            if (processedItems.has(item.id)) {
                return;
            }
            processedItems.add(item.id);
            const isFolder = item.is_folder === "folder";
            const isFile = item.is_folder === "file";

            // For folders, parse kode from local_title (e.g., "II.2.iii. Transformasi Digital...")
            // For files, parse kode from parent_folder_kode (e.g., "II.2.iii.a.")
            // local_title contains the full kode for folders, while parent_folder_kode may be incomplete
            let kodeToParse: string;
            if (isFolder) {
                // Extract kode from local_title: split by space, take first part, remove trailing dot
                // Example: "II.2.iii. Transformasi Digital..." -> ["II.2.iii.", "Transformasi", "Digital..."] -> "II.2.iii." -> "II.2.iii"
                const parts = item.local_title?.split(' ') || [];
                if (parts.length > 0 && parts[0]) {
                    let kode = parts[0].trim();
                    // Remove trailing dot if present
                    if (kode.endsWith('.')) {
                        kode = kode.slice(0, -1);
                    }
                    kodeToParse = kode;
                } else {
                    // Fallback to parent_folder_kode if no kode in local_title
                    kodeToParse = item.parent_folder_kode;
                }
            } else {
                // For files, use parent_folder_kode
                kodeToParse = item.parent_folder_kode;
            }

            // Parse kode to determine hierarchy
            // Format: II.2.iii.a. (type.area.section.question)
            const parsedKode = parseKode(kodeToParse);

            // Determine the level based on how many parts are in the kode
            // 1 part: type (I or II)
            // 2 parts: area (I.2 or II.2)
            // 3 parts: section (I.2.iii or II.2.iii)
            // 4 parts: question (I.2.iii.a or II.2.iii.a)
            const kodeParts = kodeToParse ? kodeToParse.trim().split('.').filter(p => p.trim()) : [];
            const kodeLevel = kodeParts.length;

            // Determine type, area, section, question based on parsed kode (from local_title for folders, parent_folder_kode for files)
            let type: "pemenuhan" | "reform" | undefined = undefined;
            let areaId: string | undefined = undefined;
            let sectionId: string | undefined = undefined;
            let questionId: string | undefined = undefined;

            // Always parse from parent_folder_kode first (primary source)
            if (parsedKode.type) {
                type = parsedKode.type;
            } else if (isFolder && (item.local_title.startsWith("I. ") || item.local_title === "I. PEMENUHAN")) {
                type = "pemenuhan";
            } else if (isFolder && (item.local_title.startsWith("II. ") || item.local_title === "II. REFORM")) {
                type = "reform";
            } else if (parentData?.type) {
                type = parentData.type;
            }

            // Match area by kode (for folders with kode like II.2. or files/folders with II.2.iii.a.)
            if (parsedKode.areaKode && type) {
                const matchedArea = findAreaByKode(parsedKode.areaKode, type);
                if (matchedArea) {
                    areaId = matchedArea._id;
                }
            }

            // Match section by kode (for folders with kode like II.2.iii. or files/folders with II.2.iii.a.)
            if (parsedKode.sectionKode && areaId) {
                const matchedSection = findSectionByKode(parsedKode.sectionKode, areaId);
                if (matchedSection) {
                    sectionId = matchedSection._id;
                }
            }

            // Match question by kode (for question folders with kode like II.2.iii.a. or files with full kode)
            if (parsedKode.questionKode && sectionId) {
                const matchedQuestion = findQuestionByKode(parsedKode.questionKode, sectionId);
                if (matchedQuestion) {
                    questionId = matchedQuestion._id;
                }
            }

            // For folders, determine what level this folder is based on kode
            // If this is a folder, check if it's a type/area/section/question folder
            if (isFolder) {
                // Type folder: no kode or just I/II (kodeLevel 0 or 1)
                if (kodeLevel <= 1 && !parsedKode.areaKode) {
                    // Type folder - no areaId, sectionId, questionId
                    areaId = undefined;
                    sectionId = undefined;
                    questionId = undefined;
                }
                // Area folder: kode like II.2. (kodeLevel 2, has areaKode but no sectionKode)
                else if (kodeLevel === 2 && parsedKode.areaKode && !parsedKode.sectionKode) {
                    // Area folder - has areaId, but no sectionId, questionId
                    sectionId = undefined;
                    questionId = undefined;
                }
                // Section folder: kode like II.2.iii. (kodeLevel 3, has sectionKode but no questionKode)
                else if (kodeLevel === 3 && parsedKode.sectionKode && !parsedKode.questionKode) {
                    // Section folder - has areaId, sectionId, but no questionId
                    questionId = undefined;
                }
                // Question folder: kode like II.2.iii.a. (kodeLevel 4, has questionKode)
                else if (kodeLevel === 4 && parsedKode.questionKode) {
                    // Question folder - has all IDs
                    // questionId already set above
                }
            }

            // For files, they always have full kode (II.2.iii.a.) so questionId should be set
            // Files don't need special handling - they use the questionId from the parent_folder_kode

            // Create/update folder record
            if (isFolder) {
                const folderKey = `${item.id}-${year}`;
                if (!processedFolders.has(folderKey)) {
                    processedFolders.add(folderKey);

                    // Extract folder name from local_title
                    const folderName = item.local_title || item.parent_folder_name || "";

                    // Determine if this is base root folder, year folder, or other
                    // Base root folder: parent_folder_name is like "LKE_ZI" or empty parent_id, and no kode
                    const isBaseRootFolder = !item.parent_folder_kode &&
                        (item.parent_folder_name === "" || item.parent_id === "" ||
                            !itemMap.has(item.parent_id));

                    // Year folder: local_title matches the year (e.g., "2025") and no kode
                    const isYearFolder = !item.parent_folder_kode &&
                        item.local_title === year.toString() &&
                        !isBaseRootFolder;

                    // Find base root folder ID for this year (year folder)
                    let baseRootFolderId: string | null = null;

                    if (isYearFolder) {
                        // This is the year folder itself - store its ID as baseRootFolderId
                        baseRootFolderId = item.id;
                    } else if (isBaseRootFolder) {
                        // This is the base root folder (like "LKE_ZI") - don't store it, but don't set baseRootFolderId
                        baseRootFolderId = null;
                    } else {
                        // Find year folder from pre-fetched folders
                        // Year folder will have local_title matching the year and no type/area/section/question
                        const yearFolder = allFolders.find(f =>
                            f.folderName === year.toString() &&
                            f.type === null &&
                            f.areaId === null &&
                            f.sectionId === null &&
                            f.questionId === null
                        );
                        if (yearFolder) {
                            baseRootFolderId = yearFolder.folderId;
                        }
                    }

                    // Skip base root folder (like "LKE_ZI") - don't store it in folders table
                    // Only store year folder and below
                    if (!isBaseRootFolder) {
                        // Check if folder already exists using lookup map
                        const existingFolder = foldersMap.get(item.id);

                        if (existingFolder) {
                            // Update existing folder
                            await ctx.db.patch(existingFolder._id, {
                                year,
                                type: type || null,
                                areaId: (areaId as Id<"areas">) || null,
                                sectionId: (sectionId as Id<"sections">) || null,
                                questionId: (questionId as Id<"questions">) || null,
                                folderId: item.id,
                                folderName: folderName,
                                webViewLink: `https://drive.google.com/drive/folders/${item.id}`,
                                baseRootFolderId: baseRootFolderId,
                                updatedAt: Date.now(),
                            });
                            // Update lookup map
                            const updatedFolder = await ctx.db.get(existingFolder._id);
                            if (updatedFolder) {
                                foldersMap.set(item.id, updatedFolder);
                            }
                            foldersUpdated++;
                        } else {
                            // Create new folder
                            const now = Date.now();
                            const folderId = await ctx.db.insert("folders", {
                                year,
                                type: type || null,
                                areaId: (areaId as Id<"areas">) || null,
                                sectionId: (sectionId as Id<"sections">) || null,
                                questionId: (questionId as Id<"questions">) || null,
                                folderId: item.id,
                                folderName: folderName,
                                webViewLink: `https://drive.google.com/drive/folders/${item.id}`,
                                baseRootFolderId: baseRootFolderId,
                                createdAt: now,
                                updatedAt: now,
                            });
                            // Update lookup map
                            const newFolder = await ctx.db.get(folderId);
                            if (newFolder) {
                                foldersMap.set(item.id, newFolder);
                                allFolders.push(newFolder);
                            }
                            foldersCreated++;
                        }
                    }

                    // Store hierarchy data for children
                    hierarchyMap.set(item.id, {
                        type,
                        areaId,
                        sectionId,
                        questionId,
                    });

                    // Process children recursively
                    const children = childrenMap.get(item.id) || [];
                    for (const childId of children) {
                        const child = itemMap.get(childId);
                        if (child) {
                            await processItem(child, {
                                type,
                                areaId,
                                sectionId,
                                questionId,
                            });
                        }
                    }
                }
            } else if (isFile) {
                // This is a file - files always have full parent_folder_kode like II.2.iii.a.
                // The questionId should already be set above from parsing parent_folder_kode
                let finalQuestionId = questionId;
                let finalType = type;
                const finalAreaKode = parsedKode.areaKode;
                const finalSectionKode = parsedKode.sectionKode;
                const finalQuestionKode = parsedKode.questionKode;

                // Files always have full kode (II.2.iii.a.), so questionId should be set above
                // If not set, try to find it from the parsed kode
                if (!finalQuestionId && parsedKode.type && parsedKode.areaKode && parsedKode.sectionKode && parsedKode.questionKode) {
                    finalType = parsedKode.type;

                    // Find area
                    const fileArea = findAreaByKode(parsedKode.areaKode, finalType);
                    if (fileArea) {
                        areaId = fileArea._id;
                    }

                    // Find section
                    if (areaId && parsedKode.sectionKode) {
                        const fileSection = findSectionByKode(parsedKode.sectionKode, areaId);
                        if (fileSection) {
                            sectionId = fileSection._id;
                        }
                    }

                    // Find question
                    if (sectionId && parsedKode.questionKode) {
                        const fileQuestion = findQuestionByKode(parsedKode.questionKode, sectionId);
                        if (fileQuestion) {
                            finalQuestionId = fileQuestion._id;
                        }
                    }
                }

                // If still no questionId, try to get it from parent hierarchy (fallback)
                if (!finalQuestionId) {
                    const parentHierarchy = hierarchyMap.get(item.parent_id);
                    if (parentHierarchy?.questionId) {
                        finalQuestionId = parentHierarchy.questionId;
                    }
                }

                // If we have a questionId, add file to submissions for all users
                if (finalQuestionId) {
                    filesProcessed++;

                    // Track file-question pair to prevent duplicates within same import
                    const fileQuestionKey = `${item.id}-${finalQuestionId}`;
                    if (processedFileQuestions.has(fileQuestionKey)) {
                        // Already processed this file for this question
                        return;
                    }
                    processedFileQuestions.add(fileQuestionKey);

                    // Generate default filename with kode prefix
                    const kodePrefix = formatKodeForFilename(finalType, finalAreaKode, finalSectionKode, finalQuestionKode);
                    const defaultFileName = kodePrefix ? `${kodePrefix} ${item.local_title}` : item.local_title;

                    // Get parent folder ID (from item.parent_id)
                    const parentFolderId = item.parent_id || "";

                    // Process each user using pre-fetched data
                    const questionSubmissions = submissionsMap.get(finalQuestionId) || new Map();

                    for (const user of allUsers) {
                        // Get submission from lookup map
                        let submission = questionSubmissions.get(user._id);

                        // Create submission if it doesn't exist
                        if (!submission) {
                            const submissionId = await ctx.db.insert("submissions", {
                                userId: user._id,
                                questionId: finalQuestionId as Id<"questions">,
                                year,
                                jawaban: "",
                                keterangan: "",
                                updatedAt: Date.now(),
                            });
                            // Get the created submission
                            submission = await ctx.db.get(submissionId);
                            if (submission) {
                                // Update lookup maps
                                if (!submissionsMap.has(finalQuestionId)) {
                                    submissionsMap.set(finalQuestionId, new Map());
                                }
                                submissionsMap.get(finalQuestionId)!.set(user._id, submission);
                                if (!filesMap.has(submission._id)) {
                                    filesMap.set(submission._id, new Set());
                                }
                                submissionsCreated++;
                            }
                        }

                        // At this point, submission should not be null
                        if (submission) {
                            // Check if file already exists using lookup map
                            const submissionFiles = filesMap.get(submission._id);
                            if (!submissionFiles || !submissionFiles.has(item.id)) {
                                const now = Date.now();
                                await ctx.db.insert("files", {
                                    submissionId: submission._id,
                                    fileId: item.id,
                                    fileName: defaultFileName,
                                    webViewLink: `https://drive.google.com/file/d/${item.id}/view`,
                                    folderId: parentFolderId,
                                    createdAt: now,
                                    updatedAt: now,
                                });

                                // Update lookup map
                                if (!filesMap.has(submission._id)) {
                                    filesMap.set(submission._id, new Set());
                                }
                                filesMap.get(submission._id)!.add(item.id);

                                submissionsUpdated++;
                            }
                        }
                    }
                }
            }
        };

        // Process all root items and their children
        for (const rootItem of rootItems) {
            await processItem(rootItem);
        }

        // Process remaining items that weren't processed (orphaned items)
        for (const row of rows) {
            if (!processedItems.has(row.id)) {
                // Get parent hierarchy data
                const parentHierarchy = hierarchyMap.get(row.parent_id);
                await processItem(row, parentHierarchy);
            }
        }

        return {
            foldersCreated,
            foldersUpdated,
            filesProcessed,
            submissionsCreated,
            submissionsUpdated,
            totalRows: rows.length,
        };
    },
});

