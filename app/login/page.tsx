"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useAuth } from "../contexts/AuthContext";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const router = useRouter();
  const signIn = useMutation(api.auth.signIn);
  const signUp = useMutation(api.auth.signUp);
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      let result;
      if (isSignUp) {
        result = await signUp({ username, password, role: "admin" });
        setError("User created successfully! Please sign in.");
        setIsSignUp(false);
        setPassword("");
        return;
      } else {
        result = await signIn({ username, password });
        await login(result.userId);
        // Get user data to check role
        const response = await fetch(`/api/user/${result.userId}`);
        if (response.ok) {
          const userData = await response.json();
          router.push(userData.role === "admin" ? "/admin" : "/lke");
        } else {
          router.push("/admin");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50">
      <div className="w-full max-w-md space-y-8 bg-white p-8 rounded-lg border border-zinc-200">
        <div>
          <h2 className="text-3xl font-semibold text-center text-black">
            {isSignUp ? "Sign Up" : "Sign In"} to LEZIMAN
          </h2>
          <p className="mt-2 text-center text-sm text-zinc-600">
            Lembar Kerja Evaluasi ZI Mandiri
          </p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">
              {error}
            </div>
          )}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-700">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black focus:outline-none focus:ring-2 focus:ring-black"
                placeholder="Enter your username"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-zinc-300 rounded-md bg-white text-black focus:outline-none focus:ring-2 focus:ring-black"
                placeholder="Enter your password"
                required
              />
            </div>
          </div>
          <div>
            <button
              type="submit"
              className="w-full px-4 py-2 bg-black text-white rounded-md hover:bg-zinc-800 transition-colors font-semibold"
            >
              {isSignUp ? "Sign Up" : "Sign In"}
            </button>
          </div>
          <div className="text-center text-sm">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError("");
              }}
              className="text-black hover:underline"
            >
              {isSignUp
                ? "Already have an account? Sign in"
                : "Don't have an account? Sign up"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
