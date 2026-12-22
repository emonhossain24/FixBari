"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { fetchApi } from "@/lib/api";
import { storage } from "@/lib/storage";

type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: "CUSTOMER" | "TECHNICIAN" | "ADMIN";
  isActive: boolean;
  createdAt: string;
};

type AccountRole = "CUSTOMER" | "TECHNICIAN";
type CreateForm = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  role: AccountRole;
  serviceAreas: string;
  specializations: string;
};

const emptyForm: CreateForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  role: "CUSTOMER",
  serviceAreas: "",
  specializations: "",
};

export default function UsersPage() {
  const [data, setData] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyForm);

  const load = useCallback(async () => {
    const token = storage.getAccessToken();
    if (!token) throw new Error("Admin session expired");
    const result = await fetchApi<{ success: boolean; data: User[] }>(
      "/auth/admin/users",
      { token }
    );
    setData(result.data);
  }, []);

  useEffect(() => {
    void load().catch(e => setError(e instanceof Error ? e.message : "Could not load users"));
  }, [load]);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = storage.getAccessToken();
    if (!token) {
      setError("Admin session expired");
      return;
    }

    setCreating(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
        serviceAreas: form.role === "TECHNICIAN"
          ? form.serviceAreas.split(",").map(value => value.trim()).filter(Boolean)
          : undefined,
        specializations: form.role === "TECHNICIAN"
          ? form.specializations.split(",").map(value => value.trim()).filter(Boolean)
          : undefined,
      };

      const result = await fetchApi<{ success: boolean; user: User }>(
        "/auth/admin/users",
        {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        }
      );

      setMessage(
        `${result.user.firstName} ${result.user.lastName} was created as a ${result.user.role.toLowerCase()} account.`
      );
      setForm(emptyForm);
      setShowCreate(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Account creation failed");
    } finally {
      setCreating(false);
    }
  }

  async function change(user: User) {
    const token = storage.getAccessToken();
    if (!token) return;
    setBusy(user.id);
    setError("");
    setMessage("");
    try {
      await fetchApi(`/auth/admin/users/${user.id}/status`, {
        method: "POST",
        token,
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Account status update failed");
    } finally {
      setBusy("");
    }
  }

  const list = data.filter(user =>
    `${user.firstName} ${user.lastName} ${user.email} ${user.role} ${user.phone || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function updateForm<K extends keyof CreateForm>(key: K, value: CreateForm[K]) {
    setForm(previous => ({ ...previous, [key]: value }));
  }

  return (
    <main className="space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="mt-2 text-sm text-gray-600">
            Create Customer and Technician accounts, search the directory and manage account access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreate(value => !value);
            setError("");
            setMessage("");
          }}
          className="rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          {showCreate ? "Close form" : "Create account"}
        </button>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">{message}</p>}

      {showCreate && (
        <section className="rounded-2xl border bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Create a new account</h2>
          <p className="mt-1 text-sm text-gray-600">
            Admin can create Customer or Technician accounts. Admin privileges are only assigned through the secure owner setup.
          </p>

          <form onSubmit={createAccount} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              First name
              <input
                required
                minLength={2}
                maxLength={80}
                value={form.firstName}
                onChange={event => updateForm("firstName", event.target.value)}
                className="mt-1 w-full rounded-xl border p-3"
                autoComplete="given-name"
              />
            </label>
            <label className="block text-sm font-medium">
              Last name
              <input
                required
                minLength={2}
                maxLength={80}
                value={form.lastName}
                onChange={event => updateForm("lastName", event.target.value)}
                className="mt-1 w-full rounded-xl border p-3"
                autoComplete="family-name"
              />
            </label>
            <label className="block text-sm font-medium">
              Email
              <input
                required
                type="email"
                maxLength={180}
                value={form.email}
                onChange={event => updateForm("email", event.target.value)}
                className="mt-1 w-full rounded-xl border p-3"
                autoComplete="email"
              />
            </label>
            <label className="block text-sm font-medium">
              Mobile number
              <input
                required
                type="tel"
                value={form.phone}
                onChange={event => updateForm("phone", event.target.value)}
                placeholder="01XXXXXXXXX"
                className="mt-1 w-full rounded-xl border p-3"
                autoComplete="tel"
              />
            </label>
            <label className="block text-sm font-medium">
              Temporary password
              <input
                required
                type="password"
                minLength={8}
                maxLength={128}
                value={form.password}
                onChange={event => updateForm("password", event.target.value)}
                className="mt-1 w-full rounded-xl border p-3"
                autoComplete="new-password"
              />
              <span className="mt-1 block text-xs text-gray-500">
                Use uppercase, lowercase and at least one number.
              </span>
            </label>
            <label className="block text-sm font-medium">
              Account type
              <select
                value={form.role}
                onChange={event => updateForm("role", event.target.value as AccountRole)}
                className="mt-1 w-full rounded-xl border bg-white p-3"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="TECHNICIAN">Technician</option>
              </select>
            </label>

            {form.role === "TECHNICIAN" && (
              <>
                <label className="block text-sm font-medium sm:col-span-2">
                  Service areas (comma separated)
                  <input
                    value={form.serviceAreas}
                    onChange={event => updateForm("serviceAreas", event.target.value)}
                    placeholder="Dhaka, Uttara, Mirpur"
                    className="mt-1 w-full rounded-xl border p-3"
                  />
                </label>
                <label className="block text-sm font-medium sm:col-span-2">
                  Skills / specializations (comma separated)
                  <input
                    value={form.specializations}
                    onChange={event => updateForm("specializations", event.target.value)}
                    placeholder="Electrical, Plumbing, AC repair"
                    className="mt-1 w-full rounded-xl border p-3"
                  />
                </label>
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
                  The Technician can sign in after account creation. Their profile remains pending verification and cannot accept jobs until an Admin verifies it.
                </p>
              </>
            )}

            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create account"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setForm(emptyForm);
                }}
                className="rounded-xl border px-6 py-3 font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <input
        className="w-full max-w-lg rounded-xl border p-3"
        aria-label="Search users"
        placeholder="Search users by email, name, phone or role"
        value={search}
        onChange={event => setSearch(event.target.value)}
      />

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {["Name", "Email / phone", "Role", "Created", "Status", "Action"].map(label => (
                <th key={label} className="p-3 text-left">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map(user => (
              <tr key={user.id} className="border-t">
                <td className="p-3 font-medium">{user.firstName} {user.lastName}</td>
                <td className="p-3">
                  {user.email}
                  <br />
                  <span className="text-gray-500">{user.phone || "—"}</span>
                </td>
                <td className="p-3">{user.role}</td>
                <td className="p-3 text-gray-600">
                  {new Date(user.createdAt).toLocaleDateString()}
                </td>
                <td className="p-3">{user.isActive ? "Active" : "Suspended"}</td>
                <td className="p-3">
                  <button
                    disabled={busy === user.id}
                    onClick={() => void change(user)}
                    className={`rounded-lg px-3 py-2 ${user.isActive ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}
                  >
                    {busy === user.id ? "Saving..." : user.isActive ? "Suspend" : "Reactivate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="p-8 text-gray-500">No matching users</div>}
      </div>
    </main>
  );
}
