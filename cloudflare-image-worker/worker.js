/**
 * Smart Exam Prep — Cloudflare Workers AI gateway.
 * Requires the existing Workers AI binding named "AI".
 * Routes: GET /health, POST /chat, POST /image (POST / remains image-compatible).
 */
const CHAT_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const DEFAULT_ORIGIN = "https://1mmfazilprofessional-tech.github.io";

const corsHeaders = (origin, allowed) => ({
  "Access-Control-Allow-Origin": origin === allowed ? allowed : "null",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
const json = (data, status, headers) => Response.json(data, { status, headers });

async function rateLimit(request, route, seconds) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = new Request("https://smart-exam-prep-rate-limit.invalid/" + route + "/" + encodeURIComponent(ip));
  const cache = caches.default;
  if (await cache.match(key)) return false;
  await cache.put(key, new Response("1", { headers: { "Cache-Control": "public, max-age=" + seconds } }));
  return true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    const headers = corsHeaders(origin, allowed);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (request.method === "GET" && (path === "/" || path === "/health")) {
      return json({
        ok: true,
        service: "Smart Exam Preparation Hub",
        chatModel: CHAT_MODEL,
        imageModel: IMAGE_MODEL,
        chatReady: Boolean(env.AI && typeof env.AI.run === "function")
      }, 200, headers);
    }

    if (origin !== allowed) return json({ error: "Origin not allowed. Check ALLOWED_ORIGIN." }, 403, headers);
    if (request.method !== "POST") return json({ error: "Use POST for AI requests." }, 405, headers);
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ error: 'Workers AI binding "AI" is missing. Add it in Worker Settings > Bindings.' }, 503, headers);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > 40000) return json({ error: "Request is too large." }, 413, headers);

    try {
      const body = await request.json();

      if (path === "/chat") {
        if (!Array.isArray(body?.messages) || body.messages.length < 1 || body.messages.length > 14) {
          return json({ error: "Send between 1 and 14 chat messages." }, 400, headers);
        }
        const messages = body.messages.map(message => {
          const role = ["system", "user", "assistant"].includes(message?.role) ? message.role : "user";
          return { role, content: String(message?.content || "").slice(0, 12000) };
        });
        if (!messages.some(message => message.role === "user" && message.content.trim())) {
          return json({ error: "A user question is required." }, 400, headers);
        }
        if (!await rateLimit(request, "chat", 2)) {
          return json({ error: "Please wait a moment before sending another question." }, 429, { ...headers, "Retry-After": "2" });
        }
        const result = await env.AI.run(CHAT_MODEL, {
          messages,
          max_tokens: 1800,
          temperature: 0.35
        });
        const answer = result?.response || result?.choices?.[0]?.message?.content || "";
        if (!answer) return json({ error: "The AI model returned an empty answer. Please try again." }, 502, headers);
        return json({ response: String(answer) }, 200, headers);
      }

      if (path === "/image" || path === "/") {
        const prompt = String(body?.prompt || "").trim();
        if (!prompt) return json({ error: "A prompt is required." }, 400, headers);
        if (prompt.length > 2048) return json({ error: "Prompt must be 2,048 characters or fewer." }, 400, headers);
        if (!await rateLimit(request, "image", 20)) {
          return json({ error: "Please wait 20 seconds before generating another image." }, 429, { ...headers, "Retry-After": "20" });
        }
        const result = await env.AI.run(IMAGE_MODEL, { prompt, steps: 4 });
        if (!result?.image || typeof result.image !== "string") {
          return json({ error: "The image model returned no image. Check Workers AI availability and usage." }, 502, headers);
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
      }

      return json({ error: "Unknown endpoint. Use /chat or /image." }, 404, headers);
    } catch (error) {
      const message = String(error?.message || error).slice(0, 240);
      return json({ error: message }, 502, headers);
    }
  }
};
