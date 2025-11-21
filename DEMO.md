# Demo Script (3–5 Minutes)

This guide outlines a concise flow to demonstrate the **Resume RAG Screening Tool** for the assessment.

Use this as a script while recording your Loom/YouTube video.

---

## 1. Intro (10–20 seconds)

- Introduce yourself and the project:
  - "This is my implementation of the Resume Screening Tool using Node.js, Express, React, TypeScript, and a RAG pipeline."
  - Mention that it supports:
    - Uploading a resume and job description.
    - Automatic match scoring and insights.
    - RAG-powered Q&A about the candidate.

---

## 2. Start Servers (20–30 seconds)

Show two terminals:

1. **Backend**

```bash
cd backend
npm run dev
```

- Point out the log: `Server listening on http://localhost:4000`.

2. **Frontend**

```bash
cd frontend
npm start
```

- Open `http://localhost:3000` in the browser.

Mention briefly:
- Frontend talks to backend via `/api/upload` and `/api/chat`.

---

## 3. Upload & Match Analysis (1–2 minutes)

On `http://localhost:3000`:

1. **Upload files**
   - Choose a sample resume PDF/TXT.
   - Choose a sample job description PDF/TXT.
   - Click **Analyze Match**.

2. **Explain what happens on the backend** (while the UI loads results):
   - The backend:
     - Parses both files (PDF → text via `pdf-parse` or raw text).
     - Chunks the resume into overlapping segments.
     - Generates embeddings for each chunk.
     - Stores them in an in-memory vector store keyed by `sessionId`.
     - Compares JD keywords vs resume content to compute a match score.

3. **Walk through the resulting analysis**
   - **Match score** – highlight the percentage and what it means.
   - **Strengths** – show a few lines and relate them to the JD.
   - **Gaps** – point out missing skills or experience.
   - **Key insights + summary** – read the summary and explain how it gives a quick overview.

If OpenAI quota is exhausted, you can mention:
- Embeddings/LLM calls fall back to local logic so the app continues to function.

---

## 4. Chat Q&A (1–2 minutes)

Scroll to **"3. Ask Questions About This Candidate"**.

Demonstrate several questions, for example:

1. "What is this candidate's experience with PostgreSQL?"
2. "Can they handle backend architecture or lead a backend team?"
3. "Do they have a degree from a state university?"

Explain the flow for a question:

- Frontend:
  - Sends `{ sessionId, question }` to `/api/chat`.
- Backend:
  - Embeds the question (OpenAI or local fallback).
  - Searches the in-memory vector store for the most relevant resume chunks.
  - Builds a context string from those chunks.
  - Calls OpenAI Chat with that context **or**, if quota is exceeded, returns a fallback answer containing the most relevant context.

If your OpenAI account is out of quota, call this out explicitly:
- "Because my OpenAI quota is exhausted, you will see a fallback answer that exposes the retrieved resume context instead of a fully generated sentence. The retrieval step is still happening correctly (question → embedding → vector search → context)."

---

## 5. Quick Architecture Tour (30–60 seconds)

Briefly switch to your IDE to show the structure:

1. **Backend**
   - `backend/src/index.ts` – endpoints `/api/upload` and `/api/chat`.
   - `backend/src/services/` – modules for parsing, chunking, embeddings, vector store, scoring, and RAG.
   - Explain that sessions are stored in memory keyed by `sessionId`.

2. **Frontend**
   - `frontend/src/App.tsx` – upload + analysis + chat UI.

Mention that this separation makes it easy to:
- Swap the in-memory vector store with Pinecone/pgvector.
- Deploy backend and frontend separately.

---

## 6. Wrap-Up (10–20 seconds)

Close by summarizing:

- Features:
  - Resume + JD upload.
  - Match scoring with strengths/gaps/insights.
  - RAG-driven Q&A about the candidate.
- Tech stack: Node/Express + React + TypeScript + RAG + OpenAI (with fallbacks).

Optionally mention possible next steps:
- Persisting sessions in a DB.
- Using a managed vector DB.
- Adding authentication and a more advanced scoring model.
