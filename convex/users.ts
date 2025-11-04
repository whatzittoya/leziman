import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import CryptoJS from "crypto-js";

// Create user
export const createUser = mutation({
    args: {
        username: v.string(),
        password: v.string(),
        role: v.union(v.literal("admin"), v.literal("user")),
    },
    handler: async (ctx, { username, password, role }) => {
        const existingUser = await ctx.db
            .query("users")
            .withIndex("by_username", (q) => q.eq("username", username))
            .first();

        if (existingUser) {
            throw new Error("Username already exists");
        }

        const hashedPassword = CryptoJS.SHA256(password).toString();

        return await ctx.db.insert("users", {
            username,
            password: hashedPassword,
            role,
            createdAt: Math.floor(Date.now() / 1000), // Unix timestamp
        });
    },
});

// Update user
export const updateUser = mutation({
    args: {
        id: v.id("users"),
        username: v.string(),
        password: v.optional(v.string()),
        role: v.union(v.literal("admin"), v.literal("user")),
    },
    handler: async (ctx, { id, username, password, role }) => {
        const updates: { username: string; role: "admin" | "user"; password?: string } = { username, role };

        if (password) {
            updates.password = CryptoJS.SHA256(password).toString();
        }

        await ctx.db.patch(id, updates);
    },
});

// Delete user
export const deleteUser = mutation({
    args: { id: v.id("users") },
    handler: async (ctx, { id }) => {
        await ctx.db.delete(id);
    },
});

