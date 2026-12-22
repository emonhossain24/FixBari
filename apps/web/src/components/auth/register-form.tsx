"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { Button, Input } from "@local-services/ui";
import { registerSchema, type RegisterFormData } from "@/lib/validations/auth";
import { useAuth } from "@/contexts/auth-context";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";

export function RegisterForm() {
  const [error, setError] = useState<string | null>(null);
  const [authAvailability, setAuthAvailability] = useState<"checking" | "ready" | "offline">("checking");
  const [healthCheckAttempt, setHealthCheckAttempt] = useState(0);
  const { register: registerUser } = useAuth();

  useEffect(() => {
    const controller = new AbortController();
    setAuthAvailability("checking");

    fetch("/api/auth/health", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(response => {
        if (!controller.signal.aborted) {
          setAuthAvailability(response.ok ? "ready" : "offline");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setAuthAvailability("offline");
      });

    return () => controller.abort();
  }, [healthCheckAttempt]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      confirmPassword: "",
      phone: "",
      role: "CUSTOMER",
      acceptTerms: false,
    },
  });

  const selectedRole = watch("role");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("role") === "technician") {
      setValue("role", "TECHNICIAN");
    }
  }, [setValue]);

  const onSubmit = async (data: RegisterFormData) => {
    try {
      setError(null);
      // A health-check failure must not block the real registration request.
      // Only the authentication API can confirm whether the account was created.
      await registerUser({
        email: data.email,
        password: data.password,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        role: data.role,
        serviceAreas: data.role === "TECHNICIAN"
          ? (data.serviceAreas || "").split(",").map(value => value.trim()).filter(Boolean)
          : undefined,
        specializations: data.role === "TECHNICIAN"
          ? (data.specializations || "").split(",").map(value => value.trim()).filter(Boolean)
          : undefined,
        experience: data.role === "TECHNICIAN" ? data.experience : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {authAvailability === "offline" && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>
            The connection check could not reach the account service. You can still try to create
            your account; the server response will confirm whether registration succeeds.
          </p>
          <button
            type="button"
            onClick={() => setHealthCheckAttempt(attempt => attempt + 1)}
            className="mt-3 rounded-full bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800"
          >
            Check connection again
          </button>
        </div>
      )}
      {authAvailability === "checking" && (
        <p role="status" className="text-sm text-gray-500">
          Checking the account service. You can continue filling out the form.
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error.toLowerCase().includes("reserved for administrative onboarding") ? (
            <div className="space-y-2">
              <p className="font-semibold">This email is reserved for the FixBari Owner Admin account.</p>
              <p>Admin accounts cannot be created from Customer or Technician signup.</p>
              <Link href="/admin-access" className="inline-block font-semibold text-teal-800 underline underline-offset-2">
                Go to Admin Access
              </Link>
            </div>
          ) : (
            error
          )}
        </div>
      )}

      <fieldset className="space-y-3">
        <legend className="font-semibold text-gray-900">Choose your account type</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            aria-pressed={selectedRole === "CUSTOMER"}
            onClick={() => {
              setValue("role", "CUSTOMER");
              setError(null);
            }}
            className={`rounded-xl border-2 p-3 text-left text-sm transition ${selectedRole === "CUSTOMER" ? "border-teal-700 bg-teal-50" : "border-gray-200 bg-white hover:border-gray-300"}`}
          >
            <strong className="block">Customer</strong>
            <span className="text-gray-600">Book services</span>
          </button>
          <button
            type="button"
            aria-pressed={selectedRole === "TECHNICIAN"}
            onClick={() => {
              setValue("role", "TECHNICIAN");
              setError(null);
            }}
            className={`rounded-xl border-2 p-3 text-left text-sm transition ${selectedRole === "TECHNICIAN" ? "border-teal-700 bg-teal-50" : "border-gray-200 bg-white hover:border-gray-300"}`}
          >
            <strong className="block">Technician</strong>
            <span className="text-gray-600">Apply for approval</span>
          </button>
          <Link
            href="/admin-access"
            className="rounded-xl border-2 border-gray-200 bg-white p-3 text-left text-sm transition hover:border-teal-700"
          >
            <strong className="block">Admin</strong>
            <span className="text-gray-600">Owner access</span>
          </Link>
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <FormField label="First Name" error={errors.firstName?.message}>
          <Input placeholder="First name" autoComplete="given-name" {...register("firstName")} className="h-12 border-gray-200 bg-white" />
        </FormField>
        <FormField label="Last Name" error={errors.lastName?.message}>
          <Input placeholder="Last name" autoComplete="family-name" {...register("lastName")} className="h-12 border-gray-200 bg-white" />
        </FormField>
      </div>

      <FormField label="Email" error={errors.email?.message}>
        <Input type="email" placeholder="Enter your email" autoComplete="email" {...register("email")} className="h-12 border-gray-200 bg-white" />
      </FormField>

      <FormField label="Mobile Number (Required)" error={errors.phone?.message}>
        <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" {...register("phone")} className="h-12 border-gray-200 bg-white" />
      </FormField>

      <FormField label="Password" error={errors.password?.message}>
        <PasswordInput placeholder="Create a password" autoComplete="new-password" {...register("password")} className="h-12 border-gray-200 bg-white" />
      </FormField>

      <FormField label="Confirm Password" error={errors.confirmPassword?.message}>
        <PasswordInput placeholder="Confirm your password" autoComplete="new-password" {...register("confirmPassword")} className="h-12 border-gray-200 bg-white" />
      </FormField>

      {selectedRole === "TECHNICIAN" && (
        <div className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
          <p className="font-semibold">Technician Application — Admin approval required</p>
          <FormField label="Service Areas (comma separated)" error={errors.serviceAreas?.message}>
            <Input {...register("serviceAreas")} placeholder="Dhaka, Uttara, Mirpur" className="h-12 bg-white" />
          </FormField>
          <FormField label="Skills (comma separated)" error={errors.specializations?.message}>
            <Input {...register("specializations")} placeholder="Electrician, Plumbing" className="h-12 bg-white" />
          </FormField>
          <FormField label="Experience" error={errors.experience?.message}>
            <textarea
              {...register("experience")}
              rows={3}
              maxLength={1000}
              className="w-full rounded-xl border border-gray-200 bg-white p-3"
              placeholder="Describe relevant work experience and qualifications"
            />
          </FormField>
          <p className="text-xs text-gray-600">
            You can create the application without email verification. Admin approval is still required before technician access and job assignments.
          </p>
        </div>
      )}

      <input type="hidden" {...register("role")} />
      <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
        No Google account or email OTP is required for password-based signup. Technician applicants must still be approved by an Admin.
      </p>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" {...register("acceptTerms")} className="mt-1 rounded border-gray-300 text-primary focus:ring-primary" />
          <span className="text-sm text-gray-600">
            I agree to the{" "}
            <Link href="/terms" className="font-semibold text-primary hover:underline">Terms of Service</Link>
            {" "}and{" "}
            <Link href="/privacy" className="font-semibold text-primary hover:underline">Privacy Policy</Link>
          </span>
        </label>
        {errors.acceptTerms && <p className="text-sm text-destructive">{errors.acceptTerms.message}</p>}
      </div>

      <Button type="submit" className="h-12 w-full rounded-full text-base font-semibold" disabled={isSubmitting}>
        {isSubmitting
          ? "Creating account..."
          : selectedRole === "TECHNICIAN"
            ? "Submit technician application"
            : "Create customer account"}
      </Button>

      <p className="text-center text-sm text-gray-600">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
