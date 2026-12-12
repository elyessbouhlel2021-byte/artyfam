// Uploads a product image to Google Drive through a private Apps Script web app
// and returns the Drive file id. Only a signed-in admin can call it (public.is_admin()).
import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...CORS,
        "Access-Control-Allow-Headers":
          req.headers.get("access-control-request-headers") ?? "authorization, apikey, content-type, x-client-info",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  // 1) Only signed-in admins.
  const authHeader = req.headers.get("Authorization");
  const apikey = req.headers.get("apikey");
  if (!authHeader || !apikey) return json({ error: "unauthorized" }, 401);
  const userDb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: isAdmin, error: adminErr } = await userDb.rpc("is_admin");
  if (adminErr || isAdmin !== true) return json({ error: "forbidden" }, 403);

  const scriptUrl = Deno.env.get("DRIVE_SCRIPT_URL");
  const scriptSecret = Deno.env.get("DRIVE_SCRIPT_SECRET");
  if (!scriptUrl || !scriptSecret) return json({ error: "drive not configured" }, 500);

  // 2) Validate the file.
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "bad request" }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "file missing" }, 400);
  if (!ALLOWED.includes(file.type)) return json({ error: "format refuse (JPEG, PNG ou WebP)" }, 415);
  if (file.size > MAX_BYTES) return json({ error: "image trop lourde (10 Mo maximum)" }, 413);

  // 3) Hand it to the Apps Script, which saves it in Drive (folder famelio-products).
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const bytes = new Uint8Array(await file.arrayBuffer());
  let res: Response;
  try {
    res = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: scriptSecret,
        type: file.type,
        name: `${crypto.randomUUID()}.${ext}`,
        data: toBase64(bytes),
      }),
    });
  } catch {
    return json({ error: "drive unreachable" }, 502);
  }
  const text = await res.text();
  let out: { id?: string; error?: string };
  try {
    out = JSON.parse(text);
  } catch {
    return json({ error: `drive bad response (${res.status})` }, 502);
  }
  if (!out.id) return json({ error: out.error ?? "drive upload failed" }, 502);
  return json({ id: out.id });
});