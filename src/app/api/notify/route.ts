import { NextResponse } from "next/server";
import * as webpush from "web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PushRow = { id: string; endpoint: string; p256dh: string; auth: string };

/**
 * Invia una notifica push a tutti i dispositivi abbonati.
 *
 * - `POST /api/notify`  → invio manuale, protetto da `x-notify-token: <NOTIFY_TOKEN>`
 * - `GET  /api/notify`  → invio automatico, chiamato dal trigger del database
 *                         (`?token=<NOTIFY_TOKEN>&title=...&body=...&url=...`)
 *
 * Variabili d'ambiente richieste: VAPID_PUBLIC_KEY (o NEXT_PUBLIC_VAPID_PUBLIC_KEY),
 * VAPID_PRIVATE_KEY, VAPID_SUBJECT, NOTIFY_TOKEN, SUPABASE_SERVICE_ROLE_KEY,
 * NEXT_PUBLIC_SUPABASE_URL.
 */

function config() {
  const publicKey = process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  return {
    token: process.env.NOTIFY_TOKEN,
    publicKey,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT ?? "mailto:seminario@example.org",
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

function missing(): string | null {
  const c = config();
  if (!c.token) return "Manca NOTIFY_TOKEN.";
  if (!c.publicKey || !c.privateKey) return "Mancano le chiavi VAPID.";
  if (!c.url || !c.serviceKey) return "Manca SUPABASE_SERVICE_ROLE_KEY.";
  return null;
}

async function invia(payload: { title?: string; body?: string; url?: string }) {
  const problema = missing();
  if (problema) return NextResponse.json({ ok: false, error: problema }, { status: 503 });

  const c = config();
  webpush.setVapidDetails(c.subject, c.publicKey as string, c.privateKey as string);

  const res = await fetch(`${c.url}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth`, {
    headers: { apikey: c.serviceKey as string, Authorization: `Bearer ${c.serviceKey}` },
    cache: "no-store",
  });
  if (!res.ok) {
    // Diagnostica: dice se il problema è la chiave, la tabella o i permessi
    const dettaglio = await res.text().catch(() => "");
    const chiave = c.serviceKey ?? "";
    return NextResponse.json(
      {
        ok: false,
        error: "Lettura abbonamenti non riuscita.",
        http: res.status,
        dettaglio: dettaglio.slice(0, 300),
        chiave: {
          lunghezza: chiave.length,
          tipo: chiave.startsWith("sb_secret_")
            ? "secret (nuova)"
            : chiave.startsWith("eyJ")
              ? "service_role (legacy JWT)"
              : "sconosciuta",
        },
      },
      { status: 502 },
    );
  }
  const subs = (await res.json()) as PushRow[];

  const message = JSON.stringify({
    title: payload.title?.trim() || "Nuovo avviso · Seminario 2.0",
    body: payload.body?.trim() || "È stata pubblicata una nuova comunicazione.",
    url: payload.url || "/comunicazione",
  });

  let inviate = 0;
  const scaduti: string[] = [];
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, message);
        inviate++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) scaduti.push(sub.id);
      }
    }),
  );

  if (scaduti.length > 0) {
    await fetch(`${c.url}/rest/v1/push_subscriptions?id=in.(${scaduti.join(",")})`, {
      method: "DELETE",
      headers: { apikey: c.serviceKey as string, Authorization: `Bearer ${c.serviceKey}` },
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, inviate, totali: subs.length, rimosse: scaduti.length });
}

export async function POST(request: Request) {
  const problema = missing();
  if (problema) return NextResponse.json({ ok: false, error: `Notifiche non configurate: ${problema}` }, { status: 503 });
  if (request.headers.get("x-notify-token") !== config().token) {
    return NextResponse.json({ ok: false, error: "Non autorizzato." }, { status: 401 });
  }

  let payload: { title?: string; body?: string; url?: string } = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }
  return invia(payload);
}

export async function GET(request: Request) {
  const problema = missing();
  if (problema) return NextResponse.json({ ok: false, error: `Notifiche non configurate: ${problema}` }, { status: 503 });

  const params = new URL(request.url).searchParams;
  if (params.get("token") !== config().token) {
    return NextResponse.json({ ok: false, error: "Non autorizzato." }, { status: 401 });
  }

  return invia({
    title: params.get("title") ?? undefined,
    body: params.get("body") ?? undefined,
    url: params.get("url") ?? undefined,
  });
}
