"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Input } from "@local-services/ui";
import { loginSchema } from "@/lib/validations/auth";
import { useAuth } from "@/contexts/auth-context";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<"checking" | "ready" | "unavailable">("checking");
  const [healthDetails, setHealthDetails] = useState("");
  const [retryHealth, setRetryHealth] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { login } = useAuth();

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function checkAuthService() {
      setHealth("checking");
      setHealthDetails("Checking the authentication service...");
      try {
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(28000),
        ]);
        const response = await fetch("/api/auth/health", {
          cache: "no-store",
          signal,
        });
        if (!active) return;

        if (response.ok) {
          setHealth("ready");
          setHealthDetails("");
          return;
        }

        const failure: { code?: string; message?: string } =
          await response.json().catch(() => ({}));
        setHealth("unavailable");
        if (response.status === 429 || failure.code === "AUTH_SERVICE_RATE_LIMITED") {
          setHealthDetails("The authentication service is temporarily rate-limited. Wait briefly before retrying. You can still submit your email and password.");
        } else if (failure.code === "AUTH_NOT_CONFIGURED") {
          setHealthDetails("Admin authentication is not configured. Contact the FixBari deployment administrator.");
        } else {
          setHealthDetails("The authentication service is temporarily unavailable. You can still try signing in.");
        }
      } catch {
        if (!active) return;
        setHealth("unavailable");
        setHealthDetails("The authentication service did not respond. You can still try signing in.");
      }
    }

    void checkAuthService();
    return () => {
      active = false;
      controller.abort();
    };
  }, [retryHealth]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const values = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: String(values.get("email") || "").trim(),
      password: String(values.get("password") || ""),
      rememberMe: values.get("rememberMe") === "on",
    });

    if (!parsed.success) {
      const issues: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || "form");
        issues[key] ||= issue.message;
      }
      setFieldErrors(issues);
      setError("Please correct the highlighted fields and try again.");
      return;
    }

    setFieldErrors({});
    setError(null);
    setIsSubmitting(true);
    try {
      // The health check is informational; the actual login request is authoritative.
      await login(parsed.data.email, parsed.data.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6" autoComplete="on">
      {health === "checking" && (
        <div role="status" className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700" aria-live="polite">
          {healthDetails}
        </div>
      )}
      {health === "unavailable" && (
        <div role="status" className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>{healthDetails}</p>
          <button
            type="button"
            className="font-semibold underline underline-offset-2"
            onClick={() => {
              setError(null);
              setRetryHealth(value => value + 1);
            }}
          >
            Retry connection check
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <FormField label="Admin email" error={fieldErrors.email}>
        <Input
          type="email"
          placeholder="emonhossain5081@gmail.com"
          defaultValue="emonhossain5081@gmail.com"
          name="email"
          autoComplete="username"
          required
          className="h-12 border-gray-200 bg-white"
        />
      </FormField>

      <FormField label="Password" error={fieldErrors.password}>
        <PasswordInput
          placeholder="Enter your password"
          name="password"
          autoComplete="current-password"
          required
          className="h-12 border-gray-200 bg-white"
        />
      </FormField>

      <div className="flex items-center justify-between">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="rememberMe"
            className="rounded border-gray-300 text-primary focus:ring-primary"
          />
          <span className="text-gray-600">Remember me</span>
        </label>
        <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
          Forgot password?
        </Link>
      </div>

      <p className="text-xs leading-5 text-gray-600" role="note">
        Admin sign-in uses the authorized Admin email and password only. No email OTP
        or authenticator code is required. Customer and Technician accounts cannot
        access the Admin Portal.
      </p>

      <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={isSubmitting}>
        {isSubmitting ? "Signing in..." : "Sign in to Admin"}
      </Button>
    </form>
  );
}
