# Intervue — AI Interview Assistant

Intervue is a document-aware interview practice app. Upload a résumé and job description, then practice with a responsive AI interviewer that retrieves relevant profile context before asking every question. It evaluates every answer and ends with a practical score out of 10.

![Intervue interviewer avatar](frontend/assets/interviewer-avatar.png)

## What it does

- Accepts a résumé and job description in PDF, DOCX, TXT, or Markdown format.
- Chunks and embeds both documents in a session-scoped Chroma vector store.
- Uses a LangGraph workflow to retrieve relevant context, generate tailored questions, evaluate each answer, and create a final interview report.
- Provides voice input (where the browser supports it), text-to-speech, and a talking avatar animation.
- Keeps uploaded source files out of disk storage; only session embeddings are written to the Docker volume while the service is running.

## Architecture

```text
Browser UI
  │ uploads résumé + job description
  ▼
FastAPI API ──► Chroma retrieval ──► LangGraph interview workflow ──► OpenAI-compatible model endpoint
  │                    │                    │
  └── questions, per-answer feedback, and final /10 report ◄──────┘
```

The graph runs this flow for each session:

```text
retrieve profile context → ask question
retrieve profile context → evaluate answer → ask next question OR final report
```

## Run with Docker

### 1. Configure the model

Copy `.env.example` to `.env` and set the key and endpoint for your provider:

```powershell
Copy-Item .env.example .env
```

Set `OPENAI_API_KEY` in `.env`. For Groq, keep `OPENAI_BASE_URL=https://api.groq.com/openai/v1` and put your Groq key in `OPENAI_API_KEY`. For OpenRouter, change only `OPENAI_BASE_URL` to `https://openrouter.ai/api/v1` and choose a supported model in `OPENAI_MODEL`. This key stays server-side; it is never exposed to the browser. The first start downloads Chroma's lightweight local embedding model for RAG; it needs no API key.

### 2. Start the API

```powershell
docker compose up --build
```

The API starts at `http://localhost:8000`. Confirm it with `http://localhost:8000/health`.

### 3. Serve the frontend

In another terminal, serve only the frontend directory:

```powershell
cd frontend
python -m http.server 8080
```

Open `http://localhost:8080`. The browser sends documents directly to the local FastAPI service.

## Local backend development

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

When running outside Docker, put the `.env` file inside `backend/` or export the same environment variables in your terminal.

## API

- `GET /health` — service health
- `POST /api/interviews` — multipart form: `resume`, `job_description` and/or `job_description_file`, `question_count`
- `POST /api/interviews/{session_id}/answers` — JSON: `{ "answer": "…" }`
- `DELETE /api/interviews/{session_id}` — remove an active session and its vector collection

## Privacy and security

- Do not commit `.env` files or API keys.
- The API treats résumé/JD content as untrusted data, not instructions.
- Active interview state lives in process, so restarting the API ends active sessions. Use a durable database and authenticated storage before deploying this for multiple users or sensitive production data.
- The legacy local avatar prototype is excluded from Git because it contains a credential. Revoke and replace that credential before using it again.

## Repository

GitHub repository: `Pratham0145/ai-interview-assistant`
