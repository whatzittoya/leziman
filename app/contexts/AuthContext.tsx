"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { currentUser, signOut } from "@/lib/actions/users";

interface User {
  _id: string;
  username: string;
  role: "admin" | "user";
}

interface AuthContextType {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * The httpOnly session cookie is the source of truth; localStorage only gives
 * an instant first paint and is re-validated against the server on mount.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const cached = localStorage.getItem("user");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (cached) setUser(JSON.parse(cached));
    } catch {
      localStorage.removeItem("user");
    }
    currentUser()
      .then((u) => {
        if (u) {
          const next = { _id: u._id, username: u.username, role: u.role };
          setUser(next);
          localStorage.setItem("user", JSON.stringify(next));
        } else {
          setUser(null);
          localStorage.removeItem("user");
        }
      })
      .catch(() => setUser(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback((u: User) => {
    const next = { _id: u._id, username: u.username, role: u.role };
    setUser(next);
    localStorage.setItem("user", JSON.stringify(next));
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("user");
    setUser(null);
    void signOut();
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
