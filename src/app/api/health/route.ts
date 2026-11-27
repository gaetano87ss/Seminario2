import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Endpoint anti-pausa di Seminario 2.0.
 *
 * - Esegue una query di lettura minima su Supabase (RPC `registra_health`),
 *   che restituisce 200 OK con timestamp e registra il battito in `system_health`.
 * - Accetta anche `POST` (GitHub Actions / UptimeRobot / cron esterni).
 * - Se `HEALTH_TOKEN` è impostata, richiede `?token=...` oppure l'header
 *   `x-health-token`; senza token la rotta resta pubblica ma non scrive nulla
 *   (utile per un semplice controllo di liveness).
 */
async function handle(request: Request) {
  const started = Date.now();
  const url = new URL(request.url);
  const expectedToken = process.env.HEALTH_TOKEN;
  const provided = url.searchParams.get("token") ?? request.headers.get("x-health-token") ?? "";
  const authorized = !expectedToken || provided === expectedToken;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return NextResponse.json(
      {
        status: "not_configured",
        app: "Seminario 2.0",
        timestamp: new Date().toISOString(),
        message: "Supabase non configurato: imposta NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      },
      { status: 503 },
    );
  }

  if (!authorized) {
    return NextResponse.json(
      { status: "unauthorized", timestamp: new Date().toISOString(), message: "Token anti-pausa non valido." },
      { status: 401 },
    );
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/registra_health`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      body: JSON.stringify({ p_source: url.searchParams.get("source") ?? "api-health" }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);

    const latency = Date.now() - started;

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return NextResponse.json(
        {
          status: "degraded",
          app: "Seminario 2.0",
          timestamp: new Date().toISOString(),
          latency_ms: latency,
          database: `HTTP ${response.status}`,
          detail: text.slice(0, 300),
        },
        { status: 502 },
      );
    }

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    return NextResponse.json(
      {
        status: "ok",
        app: "Seminario 2.0",
        timestamp: new Date().toISOString(),
        latency_ms: latency,
        database: { ok: true, checked_at: data.checked_at ?? new Date().toISOString(), profiles: data.profiles ?? null },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const latency = Date.now() - started;
    return NextResponse.json(
      {
        status: "error",
        app: "Seminario 2.0",
        timestamp: new Date().toISOString(),
        latency_ms: latency,
        message: error instanceof Error ? error.message : "Errore sconosciuto",
      },
      { status: 503 },
    );
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

export async function HEAD() {
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}
