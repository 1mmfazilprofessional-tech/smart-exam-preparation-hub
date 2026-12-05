# Smart Exam Preparation AI

A local-first study and general-assistant workspace with structured answers, code help, exam preparation, rendered diagrams/charts, reference-image search, and an optional original-image generation endpoint.

## AI engines

- **Preferred text engine:** local Ollama through the DevStation bridge at `http://127.0.0.1:8787`, using `llama3.1:8b`.
- **Optional browser fallback:** Llama 3.2 3B through WebLLM and WebGPU. It is opt-in because it can use substantial RAM and GPU memory.
- **No cloud text API key is required.** GitHub Pages cannot access the developer's local Ollama process; visitors need their own supported local setup or the browser fallback.

## Visual output

- Mermaid fenced code blocks are rendered as diagrams.
- Fenced `chart` JSON blocks are rendered with Chart.js.
- Image search uses Wikimedia Commons and links to source/licensing information.
- Original image generation uses a separately deployed Cloudflare Worker with Workers AI and FLUX.1 [schnell].

## Cloudflare image-generation setup

The source is in `cloudflare-image-worker/`. The Worker uses the Cloudflare Workers AI binding, so **do not put an API token in browser JavaScript or GitHub Pages**.

1. In Cloudflare Dashboard, open **Workers & Pages** and create a Worker.
2. Give it the name `smart-exam-prep-image`.
3. Open **Edit code** and replace the starter code with `cloudflare-image-worker/worker.js`.
4. In the Worker settings, add a **Workers AI** binding named exactly `AI`.
5. Add a plain-text environment variable named `ALLOWED_ORIGIN` with value `https://1mmfazilprofessional-tech.github.io`.
6. Deploy the Worker. Its URL will look like `https://smart-exam-prep-image.<your-account-subdomain>.workers.dev`.
7. Open that Worker URL in a browser. A JSON response with `ok: true` confirms that the Worker is deployed and the health route responds. This does not yet prove model inference works.
8. Open the GitHub Pages chatbot, select **Settings (⚙)**, paste the full Worker URL into **Image Generation Worker URL**, and leave the field to save it in that browser.
9. Test with: `Create an image of a red sports car parked beside a modern glass building at sunset.`

The Worker has a best-effort 20-second per-IP cooldown. CORS is restricted to the GitHub Pages origin, but CORS is not authentication and does not prevent direct non-browser requests. Monitor Cloudflare AI usage and billing. Workers AI has a daily free allocation, **not unlimited free generation**; do not enable paid usage or upgrade if the project must remain at zero budget. Requests may stop or require a billing change after free usage is exhausted, depending on the account plan.

## Worker deployment using Wrangler (alternative)

From the repository root, install Wrangler and authenticate to your own Cloudflare account:

```bash
npm install --save-dev wrangler
npx wrangler login
npx wrangler deploy cloudflare-image-worker/worker.js --config cloudflare-image-worker/wrangler.toml
```

Then set the `ALLOWED_ORIGIN` variable in Worker settings if needed, and confirm the Workers AI binding named `AI` is present. Never commit Cloudflare API tokens.

## Existing local development setup

The local bridge exposes `GET /health` and `POST /api/ollama`. It checks that Ollama is reachable and that `llama3.1:8b` is installed. This works only on the developer's computer where Ollama and the bridge are running.

## GitHub Pages

Publish the `main` branch from the repository root. The expected project URL is:

`https://1mmfazilprofessional-tech.github.io/smart-exam-preparation-hub/`

