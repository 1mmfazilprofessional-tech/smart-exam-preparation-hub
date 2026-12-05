# Smart Exam Preparation AI

Local-first AI study and general-assistant workspace with conversation history, code help, exam answers and rendered learning visuals.

## AI engines
- Preferred local engine: Ollama through the DevStation bridge at http://127.0.0.1:8787, using llama3.1:8b.
- Browser fallback: Llama 3.2 3B through WebLLM and WebGPU.
- No cloud AI API key is required.

The local bridge must expose GET /health and POST /api/ollama, forwarding JSON generation requests to Ollama's /api/generate. This is available only on a computer where Ollama and the bridge are installed and running. GitHub Pages visitors cannot use the developer's local Ollama process.

## Visuals
- Mermaid fenced code blocks are rendered as diagrams.
- JSON fenced code blocks labelled chart are rendered as Chart.js graphs.
- The assistant is instructed to provide these formats when appropriate.

## Existing PC setup
The developer's Windows PC has Ollama, Llama 3.1 8B and Qwen 2.5 Coder 7B installed. Start Ollama and the DevStation bridge before opening the hosted page to use the local 8B model.

## Limits
Local model quality and speed depend on hardware and quantization. The browser fallback is smaller. Image generation is not yet integrated: it requires a separate local image-generation runtime and model. With 6 GB VRAM, Stable Diffusion 1.5 using low-VRAM settings is a more realistic local option than SDXL. This requires a separate installation on the PC and is not installed by a GitHub Pages commit.

Publish the main branch from the repository root for GitHub Pages.
