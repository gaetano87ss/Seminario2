import { NextResponse } from "next/server";
import * as webpush from "web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Invia una notifica push a tutti i dispositivi abbonati.
 *
 * POST /api/notify
 * Header: x-notify-token: <NOTIFY_TOKEN>
 * Body:   { "title": "...", "body": "...", "url": "/comunicazione" }
 *
 * Le chiavi VAPID (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT) e
 * NOTIFY_TOKEN sono variabili d'ambiente del progetto su Vercel.
 */
export async function POST(request: Request) {
  const token = process.env.NOTIFY_TOKEN;
  const publicKey = process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:seminario@example.org";

  if (!token || !publicKey || !privateKey) {
    return NextResponse.json(
      { ok: false, error: "Notifiche non configurate: mancano NOTIFY_TOKEN o le chiavi VAPID." },
      { status: 503 },
    );
  }
  if (request.headers.get("x-notify-token") !== token) {
    return NextResponse.json({ ok: false, error: "Non autorizzato." }, { status: 401 });
  }

  let payload: { title?: string; body?: string; url?: string } = {};
  try {
    payload = await request.json();
  } catch {
    payload = {};
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: "Manca SUPABASE_SERVICE_ROLE_KEY per leggere gli abbonamenti." },
      { status: 503 },
    );
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  // Abbonamenti letti con la chiave di servizio (tabella protetta da RLS)
  const res = await fetch(`${url}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    cache: "no-store",
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: "Lettura abbonamenti non riuscita." }, { status: 502 });
  }
  const subs = (await res.json()) as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;

  const message = JSON.stringify({
    title: payload.title ?? "Nuovo avviso · Seminario 2.0",
    body: payload.body ?? "È stata pubblicata una nuova comunicazione.",
    url: payload.url ?? "/comunicazione",
  });

  let sent = 0;
  const scaduti: string[] = [];
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        message,
      );
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) scaduti.push(sub.id);
    }
  }

  if (scaduti.length > 0) {
    await fetch(`${url}/rest/v1/push_subscriptions?id=in.(${scaduti.join(",")})`, {
      method: "DELETE",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, inviate: sent, totali: subs.length, rimosse: scaduti.length });
}
