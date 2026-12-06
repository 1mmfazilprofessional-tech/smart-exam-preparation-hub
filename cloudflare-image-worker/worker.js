/**
 * Smart Exam Prep — Cloudflare Workers AI gateway.
 * Keep this source in sync with the deployed Worker.
 * Requires the Workers AI binding named "AI".
 * Routes: GET /health, POST /chat, POST /image.
 */
const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash";
const CHAT_FALLBACK_MODEL = "@cf/google/gemma-4-26b-a4b-it";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const ALLOWED_ORIGINS = ["https://1mmfazilprofessional-tech.github.io"];

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, headers) {
  return Response.json(data, { status, headers });
}
async function rateLimit(request, route, seconds) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = new Request("https://smart-exam-prep-rate-limit.invalid/" + route + "/" + encodeURIComponent(ip));
  const cache = caches.default;
  if (await cache.match(key)) return false;
  await cache.put(key, new Response("1", { headers: { "Cache-Control": "public, max-age=" + seconds } }));
  return true;
}
function extractAnswer(result) {
  // Workers AI responses may be direct, legacy { response }, or nested under
  // { result: { choices: [...] } }. Check every supported shape for real text.
  const candidates = [
    result?.choices?.[0]?.message?.content,
    result?.result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.text,
    result?.result?.choices?.[0]?.text,
    result?.response,
    result?.result?.response,
    result?.output_text,
    result?.result?.output_text,
    result?.output,
    result?.result?.output
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    if (Array.isArray(candidate)) {
      const text = candidate.map(part =>
        typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""
      ).join("\n").trim();
      if (text) return text;
    }
    if (candidate && typeof candidate === "object" && typeof candidate.text === "string" && candidate.text.trim()) {
      return candidate.text.trim();
    }
  }
  return "";
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (request.method === "GET" && (path === "/" || path === "/health")) {
      return json({
        ok: true,
        service: "Smart Exam Preparation Hub",
        build: "2026-12-06-four-tools-response-v3",
        model: IMAGE_MODEL,
        chatModel: CHAT_MODEL,
        chatReady: Boolean(env.AI && typeof env.AI.run === "function")
      }, 200, headers);
    }

    if (!ALLOWED_ORIGINS.includes(origin)) {
      return json({ error: "Origin not allowed." }, 403, headers);
    }
    if (request.method !== "POST") return json({ error: "Use POST for AI requests." }, 405, headers);
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ error: 'Workers AI binding "AI" is missing.' }, 503, headers);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > 40000) return json({ error: "Request is too large." }, 413, headers);

    try {
      const body = await request.json();

      if (path === "/chat") {
        const incoming = Array.isArray(body?.messages) ? body.messages : [];
        if (incoming.length > 12) {
          return json({ error: "Send no more than 12 chat messages." }, 400, headers);
        }
        const messages = incoming.map(message => ({
          role: ["system", "user", "assistant"].includes(message?.role) ? message.role : "user",
          content: String(message?.content || "").slice(0, 12000)
        }));
        // Accept an explicit question as a compatibility fallback for older frontends.
        const explicitQuestion = String(body?.question || body?.prompt || "").trim().slice(0, 12000);
        if (explicitQuestion) {
          const lastUser = [...messages].reverse().find(message => message.role === "user");
          // Always make the explicit latest question the final user turn. This prevents
          // stale conversation history from replacing the question the visitor just sent.
          if (!lastUser || lastUser.content.trim() !== explicitQuestion) {
            messages.push({ role: "user", content: explicitQuestion });
          }
        }
        if (!messages.some(message => message.role === "user" && message.content.trim())) {
          return json({ error: "A user question is required. The request contained no non-empty user message or question field." }, 400, headers);
        }
        if (!await rateLimit(request, "chat", 3)) {
          return json({ error: "Please wait a moment before sending another question." }, 429, {
            ...headers, "Retry-After": "3"
          });
        }
        const options = {
          messages,
          max_completion_tokens: 3072,
          temperature: 0.4,
          reasoning_effort: "low",
          chat_template_kwargs: { enable_thinking: false }
        };
        let answer = "";
        let modelUsed = CHAT_MODEL;
        let primaryError = "";
        try {
          const primary = await env.AI.run(CHAT_MODEL, options);
          answer = extractAnswer(primary);
        } catch (error) {
          primaryError = String(error?.message || error).slice(0, 180);
        }

        // One automatic fallback handles transient model errors/empty payloads.
        // It cannot bypass Cloudflare account quotas or an unavailable AI binding.
        if (!answer) {
          modelUsed = CHAT_FALLBACK_MODEL;
          try {
            const fallback = await env.AI.run(CHAT_FALLBACK_MODEL, options);
            answer = extractAnswer(fallback);
          } catch (error) {
            const fallbackError = String(error?.message || error).slice(0, 180);
            console.error("Both chat models failed", { primaryError, fallbackError });
            return json({
              error: "Both hosted AI models are temporarily unavailable. Please try again later.",
              detail: fallbackError || primaryError || "Empty response from both models."
            }, 503, headers);
          }
        }
        if (!answer) {
          console.error("Both chat models returned empty responses", { primaryError });
          return json({
            error: "Both hosted AI models returned an empty answer. The service may be at its usage limit; please try again later."
          }, 503, headers);
        }
        return json({ response: answer, model: modelUsed }, 200, headers);
      }

      if (path === "/image") {
        const prompt = String(body?.prompt || "").trim();
        if (!prompt) return json({ error: "An image prompt is required." }, 400, headers);
        if (prompt.length > 2048) return json({ error: "Prompt must be 2,048 characters or fewer." }, 400, headers);
        if (!await rateLimit(request, "image", 20)) {
          return json({ error: "Please wait 20 seconds before generating another image." }, 429, {
            ...headers, "Retry-After": "20"
          });
        }
        const result = await env.AI.run(IMAGE_MODEL, { prompt, steps: 4 });
        if (!result?.image || typeof result.image !== "string") {
          return json({ error: "The image model returned no image." }, 502, headers);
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
      return json({ error: String(error?.message || error).slice(0, 240) }, 502, headers);
    }
  }
};
