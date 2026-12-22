import Link from "next/link";
import { Logo } from "./logo";

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen flex-col bg-white px-4 py-8 sm:px-6 sm:py-10">
      <div className="my-auto mx-auto w-full max-w-lg">
        <div className="mb-7 flex justify-center">
          <Link href="/" aria-label="FixBari home" className="inline-flex">
            <Logo size="lg" />
          </Link>
        </div>

        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <header className="mb-8 text-center">
            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-2 text-sm leading-6 text-gray-600 sm:text-base">
                {subtitle}
              </p>
            )}
          </header>

          {children}
        </section>
      </div>
    </main>
  );
}
