/**
 * Payment reminders on WhatsApp for the seller console
 * (web-console-erp migration 20261227000000_statements_and_reminders.sql).
 *
 * Two callers:
 *   - pg_cron, with header x-cron-secret = PAYMENT_REMINDERS_SECRET: queues today's
 *     scheduled reminders (erp_schedule_payment_reminders) and sends queued ones for
 *     every seller.
 *   - a signed-in seller (Authorization: Bearer <user JWT>, from "Send reminder" in the
 *     console): sends that seller's queued reminders now.
 *
 * Each reminder is claimed (erp_claim_payment_reminders) and re-checked at that moment:
 * still owing, not opted out, no open dispute, no promise in date, a valid mobile.
 * Messages go only between 09:00 and 20:00 IST; outside that they stay queued.
 * A send that times out is recorded as 'unknown' and never retried automatically, so a
 * customer is never messaged twice by accident.
 *
 * Message: WhatsApp template PAYMENT_REMINDER (whatsapp_template_config), approved in
 * MSG91; until msg91_template_name is set nothing is sent and reminders stay queued.
 * Variables: {{1}} customer, {{2}} seller, {{3}} amount due, {{4}} overdue, {{5}} seller phone.
 *
 * Secrets: MSG91_AUTH_KEY, MSG91_WHATSAPP_NUMBER (already set for the platform),
 * PAYMENT_REMINDERS_SECRET (cron), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 * Deploy with --no-verify-jwt (the cron call has no JWT; this function checks callers).
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { timingSafeEqual } from "node:crypto";

const TEMPLATE_KEY = "PAYMENT_REMINDER";
const SEND_FROM_HOUR = 9;   // IST
const SEND_UNTIL_HOUR = 20; // IST, exclusive
const MSG91_URL = "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    },
  });
}

function cronSecretOk(req: Request): boolean {
  const expected = Deno.env.get("PAYMENT_REMINDERS_SECRET") ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  if (!expected || !got) return false;
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Hour of day in India (UTC+5:30, no DST). */
export function istHour(now = new Date()): number {
  return new Date(now.getTime() + 330 * 60_000).getUTCHours();
}

export function rupees(n: unknown): string {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}

type Sent = { status: "sent"; id?: string; raw: string } | { status: "failed" | "unknown"; error: string };

async function sendTemplate(mobile10: string, template: Record<string, unknown>, values: string[]): Promise<Sent> {
  const authKey = Deno.env.get("MSG91_AUTH_KEY") ?? "";
  const number = (Deno.env.get("MSG91_WHATSAPP_NUMBER") ?? "").replace(/\D/g, "");
  const name = String(template["msg91_template_name"] ?? "").trim();
  if (!authKey || !number) return { status: "failed", error: "MSG91 WhatsApp not configured" };
  const components: Record<string, { type: "text"; value: string }> = {};
  values.forEach((v, i) => { components[`body_${i + 1}`] = { type: "text", value: v.slice(0, 200) }; });
  const body = {
    integrated_number: number,
    content_type: "template",
    payload: {
      messaging_product: "whatsapp",
      type: "template",
      template: {
        name,
        language: { code: String(template["msg91_template_language"] ?? "en") || "en", policy: "deterministic" },
        namespace: (Deno.env.get("MSG91_WHATSAPP_NAMESPACE") ?? "").trim() || null,
        to_and_components: [{ to: [`91${mobile10}`], components }],
      },
    },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(MSG91_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", authkey: authKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    // The request may or may not have reached MSG91: do not resend blindly.
    return { status: "unknown", error: `no answer from MSG91: ${String((e as Error)?.message ?? e).slice(0, 120)}` };
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); } catch { /* not JSON */ }
  const ok = res.ok && parsed && String(parsed.status ?? "").toLowerCase() === "success" && !parsed.hasError;
  if (ok) {
    const id = parsed.request_id ?? parsed.requestId ?? (typeof parsed.data === "string" ? parsed.data : undefined);
    return { status: "sent", id: id ? String(id) : undefined, raw: text.slice(0, 500) };
  }
  if (res.status >= 500) return { status: "unknown", error: `MSG91 http ${res.status}: ${text.slice(0, 200)}` };
  const reason = parsed?.errors ?? parsed?.message ?? parsed?.data ?? `http ${res.status}`;
  return { status: "failed", error: String(typeof reason === "string" ? reason : JSON.stringify(reason)).slice(0, 300) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  if (req.method !== "POST") return json({ error: "Only POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Who is calling: the cron job (all sellers) or one signed-in seller.
  let sellerId: string | null = null;
  const isCron = cronSecretOk(req);
  if (!isCron) {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Unauthorized" }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user?.id) return json({ error: "Unauthorized" }, 401);
    sellerId = data.user.id;
  }

  let body: { limit?: number } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const limit = Math.min(200, Math.max(1, Number(body.limit ?? 50) || 50));

  let scheduled = 0;
  if (isCron) {
    const { data, error } = await admin.rpc("erp_schedule_payment_reminders");
    if (error) return json({ error: `schedule: ${error.message}` }, 500);
    scheduled = Number(data) || 0;
  }

  const hour = istHour();
  if (hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) {
    return json({ scheduled, sent: 0, waiting: "Reminders go out between 9 am and 8 pm; they stay queued until then." });
  }

  const { data: template } = await admin.from("whatsapp_template_config").select("*")
    .eq("template_key", TEMPLATE_KEY).limit(1).maybeSingle();
  if (!template || template.is_enabled === false || !String(template.msg91_template_name ?? "").trim()) {
    return json({ scheduled, sent: 0, waiting: "The WhatsApp reminder template is not approved yet; reminders stay queued." });
  }

  const { data: rows, error: claimError } = await admin.rpc("erp_claim_payment_reminders", {
    p_limit: limit, p_seller_id: sellerId,
  });
  if (claimError) return json({ error: `claim: ${claimError.message}` }, 500);

  const results = { scheduled, sent: 0, failed: 0, unknown: 0 };
  for (const r of (rows ?? []) as any[]) {
    const values = [
      String(r.customer_name || "Customer"),
      String(r.seller_name || "Your supplier"),
      rupees(r.amount_due),
      rupees(r.overdue_amount),
      String(r.seller_phone || "-"),
    ];
    const out = await sendTemplate(String(r.phone), template, values);
    const status = out.status;
    results[status] += 1;
    await admin.rpc("erp_finish_payment_reminder", {
      p_reminder_id: r.reminder_id,
      p_status: status,
      p_message_id: out.status === "sent" ? out.id ?? null : null,
      p_response: out.status === "sent" ? out.raw : out.error,
    });
    // Same log the platform's other WhatsApp messages use (admin console).
    await admin.from("whatsapp_template_sends").insert({
      template_key: TEMPLATE_KEY,
      phone_number: String(r.phone),
      variables_used: values,
      language_used: String(template.msg91_template_language ?? "en"),
      status: status === "sent" ? "sent" : "failed",
      authkey_response: out.status === "sent" ? { request_id: out.id ?? null } : null,
      error_message: out.status === "sent" ? null : out.error,
    }).then(() => undefined, () => undefined);
  }
  return json(results);
});
