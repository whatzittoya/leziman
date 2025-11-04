import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import CryptoJS from "crypto-js";

// Sign up mutation
export const signUp = mutation({
    args: {
        username: v.string(),
        password: v.string(),
        role: v.union(v.literal("admin"), v.literal("user")),
    },
    handler: async (ctx, { username, password, role }) => {
        // Check if username already exists
        const existingUser = await ctx.db
            .query("users")
            .withIndex("by_username", (q) => q.eq("username", username))
            .first();

        if (existingUser) {
            throw new Error("Username already exists");
        }

        // Hash password using SHA256 (simple hash, not bcrypt)
        const hashedPassword = CryptoJS.SHA256(password).toString();

        // Create user
        const userId = await ctx.db.insert("users", {
            username,
            password: hashedPassword,
            role,
            createdAt: Math.floor(Date.now() / 1000), // Unix timestamp
        });

        return { userId };
    },
});

// Sign in mutation
export const signIn = mutation({
    args: {
        username: v.string(),
        password: v.string(),
    },
    handler: async (ctx, { username, password }) => {
        // Find user by username
        const user = await ctx.db
            .query("users")
            .withIndex("by_username", (q) => q.eq("username", username))
            .first();

        if (!user) {
            throw new Error("Invalid username or password");
        }

        // Verify password
        const hashedPassword = CryptoJS.SHA256(password).toString();
        if (hashedPassword !== user.password) {
            throw new Error("Invalid username or password");
        }

        return { userId: user._id, role: user.role };
    },
});

// Get user by ID
export const getUser = query({
    args: { userId: v.id("users") },
    handler: async (ctx, { userId }) => {
        const user = await ctx.db.get(userId);
        if (!user) return null;

        // Don't return password
        const { password, ...userWithoutPassword } = user;
        return userWithoutPassword;
    },
});

// Get user by username
export const getUserByUsername = query({
    args: { username: v.string() },
    handler: async (ctx, { username }) => {
        const user = await ctx.db
            .query("users")
            .withIndex("by_username", (q) => q.eq("username", username))
            .first();

        if (!user) return null;

        // Don't return password
        const { password, ...userWithoutPassword } = user;
        return userWithoutPassword;
    },
});

// List all users
export const listUsers = query({
    handler: async (ctx) => {
        const users = await ctx.db.query("users").collect();
        return users.map(({ password, ...user }) => user);
    },
});

