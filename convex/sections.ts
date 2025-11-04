import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// List sections by area
export const listSections = query({
    args: { areaId: v.id("areas") },
    handler: async (ctx, { areaId }) => {
        return await ctx.db
            .query("sections")
            .withIndex("by_area", (q) => q.eq("areaId", areaId))
            .collect();
    },
});

// Get section by ID
export const getSection = query({
    args: { id: v.id("sections") },
    handler: async (ctx, { id }) => {
        return await ctx.db.get(id);
    },
});

// Create section
export const createSection = mutation({
    args: {
        areaId: v.id("areas"),
        name: v.string(),
        score: v.number(),
        kode: v.string(),
    },
    handler: async (ctx, args) => {
        return await ctx.db.insert("sections", args);
    },
});

// Update section
export const updateSection = mutation({
    args: {
        id: v.id("sections"),
        name: v.string(),
        score: v.number(),
        kode: v.string(),
    },
    handler: async (ctx, { id, name, score, kode }) => {
        await ctx.db.patch(id, { name, score, kode });
    },
});

// Delete section
export const deleteSection = mutation({
    args: { id: v.id("sections") },
    handler: async (ctx, { id }) => {
        await ctx.db.delete(id);
    },
});

// Batch create sections
export const batchCreateSections = mutation({
    args: {
        sections: v.array(
            v.object({
                areaId: v.id("areas"),
                name: v.string(),
                score: v.number(),
                kode: v.string(),
            })
        ),
    },
    handler: async (ctx, { sections }) => {
        const ids = [];
        for (const section of sections) {
            const id = await ctx.db.insert("sections", section);
            ids.push(id);
        }
        return ids;
    },
});

