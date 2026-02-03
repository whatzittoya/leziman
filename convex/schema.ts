import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    // Example: messages table
    messages: defineTable({
        text: v.string(),
        author: v.string(),
        timestamp: v.number(),
    }),

    // Users for authentication
    users: defineTable({
        username: v.string(),
        password: v.string(), // hashed
        role: v.union(v.literal("admin"), v.literal("user")),
        createdAt: v.number(),
    }).index("by_username", ["username"]),

    // Areas: 6 areas for each type
    areas: defineTable({
        name: v.string(),
        type: v.union(v.literal("pemenuhan"), v.literal("reform")),
        kode: v.number(), // 1, 2, 3, etc. Combined with type (I.1, I.2, II.1, II.2, etc.)
    }).index("by_type", ["type"]),

    // Sections within areas
    sections: defineTable({
        areaId: v.id("areas"),
        name: v.string(),
        score: v.number(),
        kode: v.string(), // "i", "ii", "iii", "iv", etc. (roman numerals)
    }).index("by_area", ["areaId"]),

    // Questions within sections
    questions: defineTable({
        sectionId: v.id("sections"),
        pertanyaan: v.string(),
        penjelasan: v.string(),
        kode: v.string(), // "a", "b", "c", etc. (lowercase letters)
        pilihan_jawaban: v.string(), // Answer choices as string
    }).index("by_section", ["sectionId"]),

    // LKE Years
    lke_years: defineTable({
        year: v.number(),
        isOpen: v.boolean(),
        createdAt: v.number(),
    })
        .index("by_year", ["year"])
        .index("by_isOpen", ["isOpen"]),

    // User Submissions
    submissions: defineTable({
        userId: v.id("users"),
        questionId: v.id("questions"),
        year: v.number(),
        jawaban: v.string(),
        keterangan: v.string(),
        updatedAt: v.number(),
    })
        .index("by_user_year", ["userId", "year"])
        .index("by_question_year", ["questionId", "year"]),

    // Files table - separate table for files related to submissions
    files: defineTable({
        submissionId: v.id("submissions"),
        fileId: v.string(), // Google Drive file ID
        fileName: v.string(),
        webViewLink: v.string(),
        folderId: v.string(), // Google Drive parent folder ID
        createdAt: v.number(),
        updatedAt: v.number(),
    })
        .index("by_submission", ["submissionId"])
        .index("by_fileId", ["fileId"]),

    // Folders for organizing files by year/type/area/section/question
    folders: defineTable({
        year: v.number(),
        type: v.union(v.literal("pemenuhan"), v.literal("reform"), v.null()),
        areaId: v.union(v.id("areas"), v.null()),
        sectionId: v.union(v.id("sections"), v.null()),
        questionId: v.union(v.id("questions"), v.null()),
        folderId: v.string(), // Google Drive folder ID
        folderName: v.string(), // Name of the folder (not full path)
        webViewLink: v.string(), // Google Drive folder link
        baseRootFolderId: v.union(v.string(), v.null()), // Base root folder ID for the year
        createdAt: v.number(),
        updatedAt: v.number(),
    })
        .index("by_year_type", ["year", "type"])
        .index("by_question_year", ["questionId", "year"])
        .index("by_section_year", ["sectionId", "year"])
        .index("by_area_year", ["areaId", "year"])
        .index("by_year_base", ["year", "baseRootFolderId"]),

    // Track files used in multiple locations
    file_locations: defineTable({
        fileId: v.string(), // Google Drive file ID (original file ID)
        questionId: v.id("questions"), // Question where file is used
        year: v.number(), // Year
        fileName: v.string(), // Filename at this location
        createdAt: v.number(),
    })
        .index("by_fileId", ["fileId"])
        .index("by_question_year", ["questionId", "year"]),
});

