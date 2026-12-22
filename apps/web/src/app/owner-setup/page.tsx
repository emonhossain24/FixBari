"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

const OWNER_EMAIL = "emonhossain5081@gmail.com";

export default function OwnerSetupPage() {
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (completed || saving) return;

    const formElement = event.currentTarget;
    const payload = Object.fromEntries(new FormData(formElement).entries());
    setError("");
    setSaving(true);

    try {
      const response = await fetch("/api/auth/owner/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload),
      });
      const data: { message?: string | string[] } =
        await response.json().catch(() => ({}));
      if (!response.ok) {
        const reason = Array.isArray(data.message) ? data.message.join(", ") : data.message;
        throw new Error(reason || "Owner setup is unavailable.");
      }

      formElement.reset();
      setCompleted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Owner setup failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-14">
      <h1 className="text-3xl font-bold">Owner account initialization</h1>
      {completed ? (
        <section role="status" className="mt-6 space-y-4 rounded-xl border border-green-200 bg-green-50 p-5 text-green-900">
          <h2 className="text-lg font-semibold">Owner account initialized successfully</h2>
          <p className="text-sm">
            Sign in to the separate FixBari Admin Portal using {OWNER_EMAIL} and the
            password you just created. Normal Admin login does not require an email OTP
            or authenticator code.
          </p>
          <a
            className="inline-block rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white"
            href="https://fixbari-admin.vercel.app/login"
          >
            Go to Admin Login
          </a>
        </section>
      ) : (
        <>
          <p className="my-5 text-sm text-gray-600">
            This one-time setup creates the FixBari owner Admin. It is protected by a
            private OWNER_SETUP_SECRET configured only on the authentication backend.
            If an account already exists with the owner email, this setup securely
            promotes that account and replaces its password. It cannot create another
            Admin after the first one exists.
          </p>
          {error && (
            <p role="alert" className="my-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
              {error}
            </p>
          )}
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">
              First name
              <input
                required
                name="firstName"
                minLength={2}
                maxLength={80}
                defaultValue="Emon"
                autoComplete="given-name"
                className="mt-1 w-full rounded-xl border p-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Last name
              <input
                required
                name="lastName"
                minLength={2}
                maxLength={80}
                defaultValue="Hossain"
                autoComplete="family-name"
                className="mt-1 w-full rounded-xl border p-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Owner email
              <input
                required
                name="email"
                type="email"
                readOnly
                value={OWNER_EMAIL}
                autoComplete="email"
                className="mt-1 w-full rounded-xl border bg-gray-50 p-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Admin password
              <input
                required
                name="password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                className="mt-1 w-full rounded-xl border p-3"
              />
              <span className="mt-1 block text-xs text-gray-500">
                Use uppercase, lowercase and at least one number.
              </span>
            </label>
            <label className="block text-sm font-medium">
              Private one-time setup secret
              <input
                required
                name="setupSecret"
                type="password"
                minLength={32}
                maxLength={256}
                autoComplete="off"
                className="mt-1 w-full rounded-xl border p-3"
              />
            </label>
            <button
              disabled={saving}
              className="rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white disabled:opacity-50"
              type="submit"
            >
              {saving ? "Initializing..." : "Initialize owner once"}
            </button>
          </form>
        </>
      )}

      <p className="mt-7 text-sm text-gray-600">
        Already initialized?{" "}
        <Link href="/admin-access" className="font-semibold text-teal-800 underline">
          Admin access instructions
        </Link>
        {" · "}
        <a href="https://fixbari-admin.vercel.app/login" className="font-semibold text-teal-800 underline">
          Admin Login
        </a>
      </p>
    </main>
  );
}
