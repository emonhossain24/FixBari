"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import { authApi, jobsApi } from "@/lib/api";
import { storage } from "@/lib/storage";
import type { User, AuthState, LoginResponse, RegisterData } from "@/types/auth";

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  refreshSession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function requireTechnician(user: User) {
  if (user.role === "TECHNICIAN") return;

  if (user.technicianApplicationStatus === "PENDING") {
    throw new Error(
      "Your technician application is waiting for Admin approval. You can sign in to the Technician Portal after it is approved."
    );
  }
  if (user.technicianApplicationStatus === "REJECTED") {
    throw new Error(
      "Your technician application was not approved. Please contact FixBari Admin for assistance."
    );
  }
  throw new Error("Access denied. Technician accounts only.");
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isAuthenticated: false,
    isLoading: true,
  });
  const router = useRouter();

  const refreshSession = useCallback(async () => {
    const refreshToken = storage.getRefreshToken();
    if (!refreshToken) return false;

    try {
      const response = await authApi.refreshToken(refreshToken);
      storage.setAccessToken(response.accessToken);
      storage.setRefreshToken(response.refreshToken);
      return true;
    } catch {
      storage.clearAuth();
      setState({ user: null, isAuthenticated: false, isLoading: false });
      return false;
    }
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const token = storage.getAccessToken();
      const storedUser = storage.getUser();

      if (token) storage.setAccessToken(token);

      if (token && storedUser) {
        try {
          const user = (await authApi.me(token)) as User;
          if (user.role !== "TECHNICIAN") {
            storage.clearAuth();
            setState({ user: null, isAuthenticated: false, isLoading: false });
            return;
          }

          // Keep the profile synchronized without changing verification status.
          void jobsApi.syncProfile(
            {
              firstName: user.firstName,
              lastName: user.lastName,
              phone: user.phone,
            },
            token
          ).catch(() => {});

          setState({ user, isAuthenticated: true, isLoading: false });
        } catch {
          const refreshed = await refreshSession();
          if (!refreshed) {
            storage.clearAuth();
            setState({ user: null, isAuthenticated: false, isLoading: false });
          } else {
            const newToken = storage.getAccessToken();
            if (newToken) {
              try {
                const user = (await authApi.me(newToken)) as User;
                if (user.role !== "TECHNICIAN") {
                  storage.clearAuth();
                  setState({ user: null, isAuthenticated: false, isLoading: false });
                  return;
                }
                setState({ user, isAuthenticated: true, isLoading: false });
              } catch {
                storage.clearAuth();
                setState({ user: null, isAuthenticated: false, isLoading: false });
              }
            }
          }
        }
      } else {
        setState({ user: null, isAuthenticated: false, isLoading: false });
      }
    };

    void initAuth().catch(() => {
      storage.clearAuth();
      setState({ user: null, isAuthenticated: false, isLoading: false });
    });
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = (await authApi.login(email, password)) as LoginResponse;
      requireTechnician(response.user);

      storage.setAccessToken(response.accessToken);
      storage.setRefreshToken(response.refreshToken);
      storage.setUser(response.user);

      void jobsApi.syncProfile(
        {
          firstName: response.user.firstName,
          lastName: response.user.lastName,
          phone: response.user.phone,
        },
        response.accessToken
      ).catch(() => {});

      setState({
        user: response.user,
        isAuthenticated: true,
        isLoading: false,
      });
      router.push("/");
    },
    [router]
  );

  const register = useCallback(
    async (data: RegisterData) => {
      const response = (await authApi.register({
        ...data,
        role: "TECHNICIAN",
      })) as LoginResponse;

      // Public technician registration is an application, not instant approval.
      // The customer site owns the application-status page and session.
      if (response.user.role !== "TECHNICIAN") {
        throw new Error(
          "Your technician application was submitted. Track its approval from the Customer Website; Technician Portal access starts after approval."
        );
      }

      storage.setAccessToken(response.accessToken);
      storage.setRefreshToken(response.refreshToken);
      storage.setUser(response.user);
      setState({
        user: response.user,
        isAuthenticated: true,
        isLoading: false,
      });
      router.push("/");
    },
    [router]
  );

  const logout = useCallback(() => {
    storage.clearAuth();
    setState({ user: null, isAuthenticated: false, isLoading: false });
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
