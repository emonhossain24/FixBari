import { NextRequest, NextResponse } from "next/server";

// The Admin portal proxies only to its configured authentication backend.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ path: string[] }> };

function unavailable(reason: "config" | "starting" | "network" = "network") {
  return NextResponse.json(
    {
      code: reason === "config"
        ? "AUTH_NOT_CONFIGURED"
        : reason === "starting"
          ? "AUTH_SERVICE_STARTING"
          : "AUTH_SERVICE_UNREACHABLE",
      message: reason === "config"
        ? "FixBari Admin authentication is not configured. Contact the website administrator."
        : reason === "starting"
          ? "The authentication server is starting. Please retry shortly."
          : "The authentication server is temporarily unreachable. Please retry shortly.",
    },
    {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "5" },
    }
  );
}

function backendUrl(segments: string[], search: string): URL | null {
  const configured = (
    process.env.AUTH_SERVICE_ORIGIN || process.env.API_GATEWAY_ORIGIN || ""
  ).trim();
  if (!configured) return null;

  let base: URL;
  try {
    base = new URL(configured);
  } catch {
    return null;
  }

  const loopback =
    process.env.NODE_ENV !== "production" &&
    (base.hostname === "localhost" || base.hostname === "127.0.0.1");
  if (base.protocol !== "https:" && !(loopback && base.protocol === "http:")) {
    return null;
  }
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  ) return null;
  if (
    !segments.length ||
    segments.some(segment => !/^[A-Za-z0-9_-]{1,128}$/.test(segment))
  ) return null;

  const target = new URL(`/api/auth/${segments.join("/")}`, base);
  target.search = search;
  return target;
}

async function pause(ms: number) {
  await new Promise(resolve => setTimeout(resolve, ms));
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const target = backendUrl(path, request.nextUrl.search);
  if (!target) return unavailable("config");

  const method = request.method;
  const hasBody = method !== "GET" && method !== "HEAD";
  const isHealthCheck = method === "GET" && path.length === 1 && path[0] === "health";
  const maxAttempts = isHealthCheck ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const headers = new Headers({ Accept: "application/json" });
      const contentType = request.headers.get("content-type");
      if (contentType) headers.set("Content-Type", contentType);
      const authorization = request.headers.get("authorization");
      if (authorization) headers.set("Authorization", authorization);

      const upstream = await fetch(target.toString(), {
        method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(isHealthCheck ? 18000 : 30000),
      });

      const type = upstream.headers.get("content-type") || "";
      const isJson = type.toLowerCase().includes("application/json");
      const isRedirect = upstream.status >= 300 && upstream.status < 400;

      // Never retry a rate-limited response or replay a credential submission.
      if (upstream.status === 429 && isJson) {
        return new NextResponse(await upstream.text(), {
          status: 429,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": upstream.headers.get("retry-after") || "60",
          },
        });
      }

      const retryHealth =
        isHealthCheck &&
        attempt < maxAttempts &&
        (upstream.status >= 500 || isRedirect || !isJson);
      if (retryHealth) {
        await pause(4000);
        continue;
      }

      if (isRedirect || !isJson) {
        return NextResponse.json(
          {
            code: "AUTH_GATEWAY_ERROR",
            message: "The authentication service did not return a valid API response. Please try again later.",
            upstreamStatus: upstream.status,
          },
          { status: 502, headers: { "Cache-Control": "no-store" } }
        );
      }

      return new NextResponse(await upstream.text(), {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      if (isHealthCheck && attempt < maxAttempts) {
        await pause(4000);
        continue;
      }
      // Do not log credentials, exception details, or private backend addresses.
      return unavailable("starting");
    }
  }

  return unavailable("starting");
}

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}
