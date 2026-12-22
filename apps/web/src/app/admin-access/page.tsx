import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin Access | FixBari",
  description: "FixBari administrator account access",
};

export default function AdminAccessPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <Link href="/register" className="text-sm font-medium text-teal-700">
        ← Back to account types
      </Link>
      <h1 className="mt-8 text-3xl font-bold text-gray-900">FixBari Admin Access</h1>
      <p className="mt-4 text-gray-700">
        Admin accounts are restricted to authorized staff. Public Customer or
        Technician registration cannot grant Admin permissions, even when an email
        matches the owner address.
      </p>

      <div className="mt-8 rounded-2xl border border-teal-200 bg-teal-50 p-6">
        <h2 className="font-semibold">Owner Admin account</h2>
        <p className="mt-2 text-sm text-gray-700">
          The owner account uses the configured owner email and password. Normal
          Admin sign-in does not require email OTP or an authenticator code.
        </p>
        <p className="mt-3 text-sm text-gray-700">
          Initial setup is a separate one-time process protected by a private
          backend OWNER_SETUP_SECRET. That setup secret is not required for later
          logins.
        </p>
        <p className="mt-3 text-sm text-gray-700">
          The Admin Portal is deployed independently of the Customer Website.
          Customer and Technician accounts cannot open Admin pages or APIs.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-5">
        <Link href="/owner-setup" className="font-semibold text-teal-800 underline">
          Initialize owner (one-time setup)
        </Link>
        <a href="https://fixbari-admin.vercel.app/login" className="font-semibold text-teal-800 underline">
          Admin Login
        </a>
        <Link href="/login" className="text-teal-800 underline">
          Customer login
        </Link>
      </div>
    </main>
  );
}
