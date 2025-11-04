import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// List all areas
export const listAreas = query({
    args: { type: v.optional(v.union(v.literal("pemenuhan"), v.literal("reform"))) },
    handler: async (ctx, { type }) => {
        if (type) {
            return await ctx.db
                .query("areas")
                .withIndex("by_type", (q) => q.eq("type", type))
                .collect();
        }
        return await ctx.db.query("areas").collect();
    },
});

// Get area by ID
export const getArea = query({
    args: { id: v.id("areas") },
    handler: async (ctx, { id }) => {
        return await ctx.db.get(id);
    },
});

// Create area
export const createArea = mutation({
    args: {
        name: v.string(),
        type: v.union(v.literal("pemenuhan"), v.literal("reform")),
        kode: v.number(),
    },
    handler: async (ctx, args) => {
        return await ctx.db.insert("areas", args);
    },
});

// Update area
export const updateArea = mutation({
    args: {
        id: v.id("areas"),
        name: v.string(),
        kode: v.number(),
    },
    handler: async (ctx, { id, name, kode }) => {
        await ctx.db.patch(id, { name, kode });
    },
});

// Delete area
export const deleteArea = mutation({
    args: { id: v.id("areas") },
    handler: async (ctx, { id }) => {
        await ctx.db.delete(id);
    },
});

