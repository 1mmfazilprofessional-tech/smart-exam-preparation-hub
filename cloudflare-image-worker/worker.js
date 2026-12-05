/**
 * Smart Exam Prep AI — Cloudflare Workers AI image endpoint
 * Deploy as a Cloudflare Worker and bind Workers AI as "AI".
 * Set ALLOWED_ORIGIN to the exact GitHub Pages origin.
 */
const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const cors = (origin, allowed) => ({
  "Access-Control-Allow-Origin": origin === allowed ? allowed : "null",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "https://1mmfazilprofessional-tech.github.io";
    const headers = cors(origin, allowed);
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (origin !== allowed) return new Response("Origin not allowed", { status: 403, headers });
    if (request.method !== "POST") return new Response("Use POST", { status: 405, headers });
    try {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const rateKey = new Request("https://image-rate-limit.invalid/" + encodeURIComponent(clientIp));
      const cache = caches.default;
      if (await cache.match(rateKey)) return Response.json({ error: "Please wait 20 seconds before generating another image." }, { status: 429, headers });
      await cache.put(rateKey, new Response("1", { headers: { "Cache-Control": "max-age=20" } }));
      const body = await request.json();
      const prompt = String(body.prompt || "").trim().slice(0, 1200);
      if (!prompt) return Response.json({ error: "A prompt is required." }, { status: 400, headers });
      const result = await env.AI.run(MODEL, { prompt, steps: 4 });
      if (!result?.image) return Response.json({ error: "The model returned no image data." }, { status: 502, headers });
      const binary = atob(result.image);
      const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      return new Response(bytes, { headers: { ...headers, "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    } catch (error) {
      return Response.json({ error: String(error?.message || error).slice(0, 240) }, { status: 502, headers });
    }
  }
};
