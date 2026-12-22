import { NextRequest, NextResponse } from "next/server";

// The public Next.js application is not the Auth service. Requests are proxied
// only to an explicitly configured, trusted backend origin. Never create mock
// accounts or accept passwords when persistent authentication is unavailable.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A free Render instance can take about a minute to wake after inactivity.
// Keep this health-check invocation alive long enough for the bounded retries.
export const maxDuration = 115;

type RouteContext = { params: Promise<{ path: string[] }> };

function unavailable() {
  return NextResponse.json(
    {
      code: "AUTH_SERVICE_UNAVAILABLE",
      message:
        "Account registration and sign-in are temporarily unavailable. The FixBari authentication server is not connected. Please try again after service is restored.",
    },
    {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "20" },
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

  // In production all credentials must travel over HTTPS.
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
  ) {
    return null;
  }
  if (
    !segments.length ||
    segments.some(segment => !/^[A-Za-z0-9_-]{1,128}$/.test(segment))
  ) {
    return null;
  }

  const target = new URL(`/api/auth/${segments.join("/")}`, base);
  target.search = search;
  return target;
}

async function waitBeforeRetry() {
  await new Promise(resolve => setTimeout(resolve, 20_000));
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const target = backendUrl(path, request.nextUrl.search);

  if (!target) return unavailable();

  const method = request.method;
  const hasBody = method !== "GET" && method !== "HEAD";
  const isHealthCheck =
    method === "GET" && path.length === 1 && path[0] === "health";
  const maxAttempts = isHealthCheck ? 4 : 1;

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
        signal: AbortSignal.timeout(12_000),
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        return NextResponse.json(
          {
            code: "AUTH_GATEWAY_ERROR",
            message:
              "The authentication service returned an unexpected redirect.",
          },
          { status: 502, headers: { "Cache-Control": "no-store" } }
        );
      }

      const type = upstream.headers.get("content-type") || "";
      const isJson = type.toLowerCase().includes("application/json");
      const renderHasNoRunningInstance =
        upstream.headers.get("x-render-routing") === "no-server";
      const shouldRetryHealthCheck =
        isHealthCheck &&
        attempt < maxAttempts &&
        (upstream.status >= 500 ||
          renderHasNoRunningInstance ||
          (!isJson && upstream.status === 200));

      // Render's free-tier wake-up page is HTML, not the JSON health response.
      // Retry only safe GET health checks; never replay a registration or login.
      if (shouldRetryHealthCheck) {
        await waitBeforeRetry();
        continue;
      }

      if (!isJson) {
        return NextResponse.json(
          {
            code: "AUTH_GATEWAY_ERROR",
            message:
              "The authentication service did not return a valid API response. Please try again later.",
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
        await waitBeforeRetry();
        continue;
      }

      // No exception details, submitted credentials, or internal hosts are logged.
      return unavailable();
    }
  }

  return unavailable();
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
