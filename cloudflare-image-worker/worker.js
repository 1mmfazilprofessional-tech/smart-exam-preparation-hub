/**
 * Smart Exam Prep AI — Cloudflare Workers AI image endpoint.
 * Bind Workers AI as "AI" and set ALLOWED_ORIGIN to the GitHub Pages origin.
 * Model: FLUX.1 [schnell]. No client-side API token is used.
 */
const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const DEFAULT_ORIGIN = "https://1mmfazilprofessional-tech.github.io";
const corsHeaders = (origin, allowed) => ({
  "Access-Control-Allow-Origin": origin === allowed ? allowed : "null",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
const json = (data, status, headers) => Response.json(data, { status, headers });

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    const headers = corsHeaders(origin, allowed);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    // Lightweight deployment check; does not call the image model.
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({ ok: true, service: "Smart Exam Prep image generation", model: MODEL }, 200, headers);
    }

    if (origin !== allowed) return json({ error: "Origin not allowed. Check ALLOWED_ORIGIN." }, 403, headers);
    if (request.method !== "POST") return json({ error: "Use POST to generate an image." }, 405, headers);
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ error: 'Workers AI binding "AI" is missing. Add it in Worker Settings > Bindings.' }, 503, headers);
    }

    try {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > 12000) return json({ error: "Request is too large." }, 413, headers);

      const body = await request.json();
      const prompt = String(body?.prompt || "").trim();
      if (!prompt) return json({ error: "A prompt is required." }, 400, headers);
      if (prompt.length > 2048) return json({ error: "Prompt must be 2,048 characters or fewer." }, 400, headers);

      // Best-effort per-IP cooldown to protect the free daily allowance.
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const rateKey = new Request("https://smart-exam-prep-rate-limit.invalid/" + encodeURIComponent(clientIp));
      const cache = caches.default;
      if (await cache.match(rateKey)) {
        return json({ error: "Please wait 20 seconds before generating another image." }, 429, { ...headers, "Retry-After": "20" });
      }
      await cache.put(rateKey, new Response("1", { headers: { "Cache-Control": "public, max-age=20" } }));

      const result = await env.AI.run(MODEL, { prompt, steps: 4 });
      if (!result?.image || typeof result.image !== "string") {
        return json({ error: "FLUX returned no base64 image. Check Workers AI model availability and usage." }, 502, headers);
      }

      const binary = atob(result.image);
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      return new Response(bytes, {
        status: 200,
        headers: {
          ...headers,
          "Content-Type": "image/jpeg",
          "Content-Length": String(bytes.byteLength),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    } catch (error) {
      const message = String(error?.message || error).slice(0, 240);
      return json({ error: message }, 502, headers);
    }
  }
};
