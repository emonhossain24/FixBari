"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { fetchApi } from "@/lib/api";
import { storage } from "@/lib/storage";

type General = {
  siteName: string;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  codOnly: boolean;
};

const fallback: General = {
  siteName: "FixBari",
  supportEmail: "",
  supportPhone: "",
  currency: "BDT",
  codOnly: true,
};

export default function SettingsPage() {
  const [data, setData] = useState<General>(fallback);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const token = storage.getAccessToken();
    if (!token) throw new Error("Admin session expired");
    const result = await fetchApi<{ success: boolean; data: { general?: General } }>(
      "/auth/site/settings",
      { token }
    );
    setData({ ...fallback, ...(result.data.general || {}) });
  }, []);

  useEffect(() => {
    void load()
      .catch(e => setError(e instanceof Error ? e.message : "Settings unavailable"))
      .finally(() => setLoading(false));
  }, [load]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = storage.getAccessToken();
    if (!token) {
      setError("Admin session expired");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await fetchApi<{ success: boolean; data: General }>(
        "/auth/site/settings/general",
        {
          token,
          method: "PATCH",
          body: JSON.stringify({
            siteName: data.siteName,
            supportEmail: data.supportEmail,
            supportPhone: data.supportPhone,
          }),
        }
      );
      setData(result.data);
      setMessage("Settings saved to the FixBari database.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="space-y-7 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="mt-2 text-sm text-gray-600">
          Manage website settings and content. Admin sign-in uses email and password.
        </p>
      </header>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">{message}</p>}

      <section className="rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-semibold">General Site Settings</h2>
        {loading ? (
          <p className="mt-4">Loading saved settings...</p>
        ) : (
          <form onSubmit={save} className="mt-4 max-w-2xl space-y-4">
            {([
              ["siteName", "Site name", "text"],
              ["supportEmail", "Support email", "email"],
              ["supportPhone", "Support phone", "tel"],
            ] as const).map(([key, label, type]) => (
              <label key={key} className="block text-sm font-semibold">
                {label}
                <input
                  className="mt-2 w-full rounded-xl border p-3 font-normal"
                  type={type}
                  maxLength={key === "siteName" ? 100 : key === "supportEmail" ? 180 : 35}
                  value={data[key]}
                  onChange={event => setData(previous => ({
                    ...previous,
                    [key]: event.target.value,
                  }))}
                  required={key === "siteName"}
                />
              </label>
            ))}
            <p className="text-sm text-gray-600">
              Currency: BDT. Payment method: Cash on delivery. Online payments remain disabled.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save settings"}
            </button>
          </form>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-semibold">Website Content & Custom Navigation</h2>
        <p className="text-sm text-gray-600">
          Edit public text and add role-specific content pages. Changes are stored in the database.
        </p>
        <Link
          className="inline-block rounded-xl bg-gray-900 px-5 py-3 font-semibold text-white"
          href="/content-manager"
        >
          Open Content Manager
        </Link>
      </section>

      <section className="rounded-2xl border bg-white p-6">
        <h2 className="text-lg font-semibold">Operational status</h2>
        <p className="mt-2 text-sm text-gray-600">
          Email delivery, online payment settlement and SMS/push messaging must be configured
          separately. These services are not required for password-based Admin, Customer or
          Technician sign-in.
        </p>
      </section>
    </main>
  );
}
