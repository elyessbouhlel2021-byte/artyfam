// Sends pending rows of public.notification_outbox by email (Resend),
// then deletes old rows so the table never grows forever.
// Called by a Supabase Database Webhook on INSERT into notification_outbox.
// It ignores the webhook payload and only processes pending rows
// (sent_at is null and to_email is set), so calling it twice is harmless.
import { createClient } from "npm:@supabase/supabase-js@2";

const FROM = Deno.env.get("NOTIFY_FROM") ?? "FAMELIO SHOP <onboarding@resend.dev>";
const RETENTION_DAYS = 30;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Legacy service_role key today; the new secret keys once the legacy ones are retired.
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const dict = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (dict) {
    try {
      const keys = JSON.parse(dict) as Record<string, string>;
      return keys["default"] ?? Object.values(keys)[0] ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

Deno.serve(async () => {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return json({ error: "RESEND_API_KEY missing" }, 500);
  const key = serviceKey();
  if (!key) return json({ error: "service key missing" }, 500);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, key, {
    auth: { persistSession: false },
  });

  const { data: rows, error } = await db
    .from("notification_outbox")
    .select("id, to_email, subject, body, body_html")
    .is("sent_at", null)
    .not("to_email", "is", null)
    .order("created_at", { ascending: true })
    .limit(20);
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  const failed: string[] = [];
  for (const r of rows ?? []) {
    // Claim the row first so two parallel calls cannot send it twice.
    const { data: claimed } = await db
      .from("notification_outbox")
      .update({ sent_at: new Date().toISOString() })
      .eq("id", r.id)
      .is("sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) continue;

    const to = String(r.to_email)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to,
        subject: r.subject,
        text: r.body,
        ...(r.body_html ? { html: r.body_html } : {}),
      }),
    });
    if (res.ok) {
      sent++;
    } else {
      failed.push(`${r.id}: HTTP ${res.status}`);
      // Release the claim so a later call retries it.
      await db.from("notification_outbox").update({ sent_at: null }).eq("id", r.id);
    }
  }

  // Housekeeping: keep the outbox small. Unsent rows that have an address are kept for retry.
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 3600 * 1000).toISOString();
  const { error: e1 } = await db.from("notification_outbox").delete().lt("sent_at", cutoff);
  const { error: e2 } = await db
    .from("notification_outbox")
    .delete()
    .is("to_email", null)
    .lt("created_at", cutoff);

  return json({ sent, failed, purgeError: e1?.message ?? e2?.message ?? null });
});