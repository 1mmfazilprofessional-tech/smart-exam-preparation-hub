from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / "index.html").read_text(encoding="utf-8")
js = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")
css = (ROOT / "assets/css/style.css").read_text(encoding="utf-8")
worker = (ROOT / "cloudflare-image-worker/worker.js").read_text(encoding="utf-8")

class PageCheck(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.errors = []
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            self.ids.append(values["id"])
    def error(self, message):
        self.errors.append(message)

parser = PageCheck()
parser.feed(html)
parser.close()
duplicates = sorted({x for x in parser.ids if parser.ids.count(x) > 1})
required = {
    "chat-form", "chat-input", "messages", "voice-input-btn",
    "attach-file-btn", "camera-input-btn", "file-input", "camera-input",
    "attachment-list", "clear-history", "send-btn", "stop-btn",
}
missing = sorted(required - set(parser.ids))
if duplicates:
    print("Duplicate HTML IDs:", ", ".join(duplicates))
if missing:
    print("Missing required controls:", ", ".join(missing))
if parser.errors:
    print("HTML parser errors:", parser.errors)
checks = {
    "study planner button prompt and click wiring": 'class="study-action" data-prompt="Create a complete, usable 7-day study planner' in html and 'document.querySelectorAll(".study-action").forEach' in js,
    "practice quiz button prompt": 'Create a complete 10-question multiple-choice practice quiz' in html,
    "flashcards button prompt": 'Create a complete set of 15 exam-focused flashcards' in html,
    "understand topic button prompt": 'Teach the exact topic from our conversation' in html,
    "all four study actions submit through chat": 'document.querySelectorAll(".study-action").forEach(b=>b.addEventListener("click"' in js,
    "latest frontend cache version": 'assets/js/app.js?v=20261206-3' in html,
    "nested Workers AI response extraction": "result?.result?.choices?.[0]?.message?.content" in worker,
    "per-chat deletion": "function deleteThread(" in js,
    "clear-all confirmation": "function clearAllHistory(" in js and "Delete ALL saved conversations?" in js,
    "answer feedback": "function addFeedback(" in js,
    "voice input": "function toggleVoiceInput(" in js,
    "document/image extraction": "async function extractUpload(" in js,
    "camera input wiring": '$("#camera-input-btn").addEventListener' in js,
"image generation": "async function appendImageGenerationNotice(" in js,
    "automatic hosted AI": "async function connectAIBackend(" in js and 'AI_WORKER_URL+"/chat"' in js,
    "no visitor Ollama setup": "127.0.0.1:8787" not in js and "load-model" not in html,
    "built-in image endpoint": 'AI_WORKER_URL+"/image"' in js,
    "exam-focused visual guidance": "valid Mermaid fenced code block" in js and "do not substitute a text diagram" in js,
    "flowchart and image requests routed separately": "function classifyVisualRequest(" in js and "explicitGenerate" in js and "explicitSearch" in js,
    "responsive viewport support": '<meta name="viewport"' in html and "@media(max-width:760px)" in css,
    "ten-minute chat timeout": "600000" in js and "10-minute response limit" in js,
    "professional exam answer guidance": "one header row" in js and "same number of cells in every row" in js,
    "consistent marks-based answer guidance": "for 2 marks give a concise definition" in js and "for 10 marks give a fuller structured answer" in js,
    "fast primary chat model configured": 'const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash"' in worker,
    "secondary model fallback configured": 'const CHAT_FALLBACK_MODEL = "@cf/google/gemma-4-26b-a4b-it"' in worker,
    "empty and alternate model response handling": "function extractAnswer(result)" in worker and "result?.choices?.[0]?.text" in worker,
    "reasoning disabled for faster chat": "enable_thinking: false" in worker,
}
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " " + name)
failed = [name for name, ok in checks.items() if not ok]
if duplicates or missing or parser.errors or failed:
    sys.exit(1)
print("PASS HTML structure and required feature smoke checks")
