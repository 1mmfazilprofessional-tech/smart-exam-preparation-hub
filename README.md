# Smart Exam Preparation AI

A polished, browser-based academic learning workspace built with HTML, CSS and vanilla JavaScript.

## Features
- Local study assistant with a curated, transparent knowledge pack
- Structured exam answer builder
- Multiple-choice knowledge checks with explanations
- Revision flashcards
- Daily study planner
- Concept visualizer with simple flow diagrams
- Browser-local learning statistics
- Responsive blue, graphite and white interface

## No API keys required
This project does not call Gemini, OpenAI, or another hosted AI API. The assistant currently retrieves and formats information from `assets/js/knowledge-base.js`. It is an offline-first rule-based learning assistant, not an unrestricted generative AI model. When a topic is not covered, it says so rather than fabricating an answer.

## Run locally
Open `index.html` in a modern browser, or use a simple static server:
```bash
python -m http.server 8000
```
Then visit http://localhost:8000.

## Deploy
The repository can be published using GitHub Pages. In repository settings, select **Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save.

## Project
Created by Mohamed Fazil · Smart Exam Preparation AI