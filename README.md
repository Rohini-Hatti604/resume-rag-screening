# Resume RAG Screening Tool

AI-powered resume screening tool built with **Node.js + Express + TypeScript** (backend) and **React + TypeScript** (frontend), implementing a real **RAG (Retrieval-Augmented Generation)** pipeline.

Recruiters can:

- Upload **1 resume** (PDF/TXT) and **1 job description** (PDF/TXT).
- Get a **match score**, strengths, gaps, and key insights.
- Ask **free-form questions** about the candidate in a chat UI.

> Note: When the OpenAI quota is exhausted, the app falls back to local embeddings and a context-based answer instead of full LLM-generated sentences, but the RAG retrieval flow remains intact.

---

## 1. Tech Stack

### Backend

- Node.js 18+
- Express.js
- TypeScript
- Multer (file uploads, in-memory)
- pdf-parse (PDF → text)
- OpenAI SDK (embeddings + chat, with graceful fallbacks)
- In-memory vector store (cosine similarity)

### Frontend

- React 18 (Create React App, TypeScript template)
- Fetch API for HTTP calls
- Simple custom UI (no external UI lib dependency)

---

## 2. Project Structure

```text
resume-rag-screening/
  backend/
    src/
      config/
        openai.ts          # OpenAI client + env loading
      services/
        parser.ts          # PDF/TXT parsing → plain text
        chunker.ts         # Text chunking with overlap
        embeddings.ts      # Embeddings (OpenAI + local fallback)
        vectorStore.ts     # In-memory vector DB (per-session)
        matchScoring.ts    # JD vs resume keyword-based scoring
        rag.ts             # RAG retrieval + chat answer (with fallback)
      types.ts             # Shared backend types
      index.ts             # Express app (upload + chat endpoints)
    package.json
    tsconfig.json
    .env                   # Local only, NOT committed

  frontend/
    src/
      App.tsx             # Main UI: upload, analysis, chat
      App.css             # Styling for the tool
      index.tsx, etc.     # CRA boilerplate
    package.json
    tsconfig.json

  .gitignore
  README.md               # This file
  package.json            # Root (optional / meta)
```

---

## 3. Backend Setup

### 3.1. Install dependencies

```bash
cd backend
npm install
```

### 3.2. Environment variables

Create `backend/.env`:

```env
PORT=4000
OPENAI_API_KEY=sk-...your-key-here...
```

- `PORT`: Backend HTTP port (default `4000`).
- `OPENAI_API_KEY`: Your OpenAI API key.
  - If quota is exceeded or the key is invalid, backend will automatically fall back to local embeddings and context-based answers (no crash).

> **Important:** Never commit `.env`. It is ignored by `.gitignore`.

### 3.3. Run backend in dev mode

```bash
cd backend
npm run dev
```

You should see:

```text
Server listening on http://localhost:4000
```

Quick health check (in browser or curl):

- `GET http://localhost:4000/` → `{ "message": "Server listening on http://localhost:4000" }`

---

## 4. Frontend Setup

### 4.1. Install dependencies

```bash
cd frontend
npm install
```

### 4.2. Start the React dev server

```bash
cd frontend
npm start
```

Open `http://localhost:3000`.

The app expects the backend at `http://localhost:4000` (configured via `API_BASE` in `frontend/src/App.tsx`).

---

## 5. End-to-End Workflow

1. **Start backend**: `npm run dev` in `backend`.
2. **Start frontend**: `npm start` in `frontend`.
3. Open `http://localhost:3000`.
4. Under **"1. Upload Resume & Job Description"**:
   - Upload a resume (`.pdf` or `.txt`).
   - Upload a job description (`.pdf` or `.txt`).
   - Click **Analyze Match**.
5. View **Match Analysis**:
   - Match percentage.
   - Strengths (skills/keywords present in resume that match JD).
   - Gaps (JD keywords not clearly present in resume).
   - Key insights and overall summary.
6. Under **"3. Ask Questions About This Candidate"**:
   - Ask questions like:
     - "Does this candidate have a degree from a state university?"
     - "What is their experience with PostgreSQL?"
     - "Can they lead a backend team?"
   - The backend:
     - Embeds question.
     - Retrieves top-matching resume chunks.
     - Calls LLM to answer **or** falls back to the retrieved context if LLM is unavailable.

---

## 6. RAG Architecture

### 6.1. Document processing

When `/api/upload` is called with `resume` and `jobDescription` files:

1. **Parsing**
   - `parser.ts`:
     - If MIME type or file extension indicates PDF → use `pdf-parse` to extract text.
     - Otherwise → treat as UTF-8 text.

2. **Chunking** (resume only, for retrieval)
   - `chunker.ts`:
     - Splits resume text into chunks (~800 chars) with overlap to preserve context.

3. **Embeddings & Vector Store**
   - `embeddings.ts`:
     - Tries to call OpenAI `text-embedding-3-small`.
     - On any error (e.g. `429 insufficient_quota`), uses a **local hash-based embedding** instead.
   - `vectorStore.ts`:
     - Stores chunks + embeddings under a `sessionId`.
     - Provides `searchChunks` using cosine similarity.

4. **Match Scoring**
   - `matchScoring.ts`:
     - Extracts normalized keyword set from the JD.
     - Checks which keywords appear in the resume.
     - Computes a simple `matchScore` = present / total JD keywords.
     - Builds:
       - `strengths`: present keywords.
       - `gaps`: missing keywords.
       - `insights`: textual summary.
       - `summary`: overall qualitative assessment.

5. **Session Storage**
   - `rag.ts` and `index.ts`:
     - Store a `SessionData` object keyed by `sessionId` in memory (acceptable for this assessment).

The `/api/upload` response contains:

```jsonc
{
  "sessionId": "...",
  "matchScore": 75,
  "strengths": ["Has experience with \"node\"", "..."] ,
  "gaps": ["Missing or unclear experience with \"kubernetes\""],
  "insights": ["The candidate matches approximately 75% of the textual requirements in the job description."],
  "summary": "Strong match for the role."
}
```

### 6.2. Retrieval-Augmented Generation (Chat)

When `/api/chat` is called with `sessionId` and `question`:

1. **Validation**
   - Ensure `sessionId` exists and `question` is non-empty.

2. **Question Embedding & Retrieval**
   - `embedTexts([question])` → vector (OpenAI or local fallback).
   - `searchChunks(sessionId, queryEmbedding, topK=6)` → top relevant resume chunks.

3. **Context Construction**
   - Concatenate chunk texts.
   - Sanitize non-printable characters and truncate to avoid huge payload.

4. **Answer Generation**
   - Try OpenAI Chat Completion (`gpt-4o`) with system + history + context + question.
   - On failure (e.g., quota exceeded):

     - Return a fallback answer:

       > "Due to an issue calling the language model API, here is the most relevant resume context for your question: ..."

5. **Conversation Memory**
   - Append user question + assistant answer to `chatHistory` for that session.

---

## 7. API Reference

### 7.1. `POST /api/upload`

**Description:**
Upload a resume and job description, run analysis, and initialize a RAG session.

**Request (multipart/form-data):**

- `resume`: file (PDF or TXT), required.
- `jobDescription`: file (PDF or TXT), required.

**Response (200 OK):**

```jsonc
{
  "sessionId": "string",         // use this for subsequent chat calls
  "matchScore": 72,               // 0–100
  "strengths": ["string"],
  "gaps": ["string"],
  "insights": ["string"],
  "summary": "string"
}
```

**Possible errors:**

- `400` – Missing files: `{ "error": "resume and jobDescription are required" }`
- `500` – Internal error (should be rare; logged on server).

---

### 7.2. `POST /api/chat`

**Description:**
Ask questions about the resume within a given session using RAG.

**Request (JSON):**

```jsonc
{
  "sessionId": "string",        // from /api/upload
  "question": "string"          // user question
}
```

**Response (200 OK):**

```jsonc
{
  "answer": "string"           // natural-language answer OR fallback context
}
```

**Possible errors:**

- `400` – Missing fields: `{ "error": "sessionId and question are required" }`
- `404` – Session not found: `{ "error": "Session not found" }`
- `500` – Unexpected server error (logged on server).

---

## 8. How to Demo (Video Outline)

For the assessment demo (3–5 minutes):

1. **Intro (10–20s)**
   - Briefly explain: Node/Express + React + RAG + OpenAI/local fallback.

2. **Start Servers (20–30s)**
   - Show terminal windows running:
     - `npm run dev` in `backend`.
     - `npm start` in `frontend`.

3. **Upload & Analysis (1–2 min)**
   - Show uploading a sample resume + JD.
   - Highlight:
     - Match percentage.
     - Strengths.
     - Gaps.
     - Key insights / summary.

4. **Chat Q&A (1–2 min)**
   - Ask several questions:
     - Degree/university.
     - Backend / architecture skills.
     - Database experience.
     - Eligibility, etc.
   - Mention that, if OpenAI quota is exceeded, the app falls back to showing the most relevant resume context instead, but still follows the RAG pipeline.

5. **Architecture Overview (optional 30–60s)**
   - Show `index.ts` + `services/` briefly and explain:
     - Upload → parse → chunk → embed → store.
     - Chat → embed question → vector search → retrieved context → LLM (or fallback).

---

## 9. Notes & Limitations

- **In-memory store**: Sessions, chunks, and embeddings are kept in memory (process-level). This is fine for this assignment but not production-ready.
- **Simple match scoring**: Keyword-based, not semantic. It can be improved by using semantic similarity between JD and resume phrases.
- **OpenAI quota**: When exhausted, the app still works using:
  - Local embeddings for retrieval.
  - Fallback text-based answers that expose the retrieved context.
- **Security**: No authentication or rate limiting is implemented. For real-world use, these must be added.

---

## 10. Scripts Summary

### Backend (`backend/package.json`)

- `npm run dev` – Run Express server with ts-node-dev (hot reload).
- `npm run build` – Compile TypeScript to `dist/`.
- `npm start` – Run compiled JS from `dist/`.

### Frontend (`frontend/package.json`)

- `npm start` – Start React dev server on port 3000.
- `npm run build` – Production build to `build/`.
- `npm test` – CRA test runner.

---

## 11. How to Extend

- Swap in a real vector DB (e.g., Pinecone, pgvector, or Chroma) by replacing `vectorStore.ts` implementation.
- Improve scoring:
  - Extract structured skills/experience/education using an LLM and compute weighted scores.
- Add authentication for recruiters.
- Persist sessions in a database.
- Deploy backend (e.g., Render, Railway, or similar) and frontend (Netlify/Vercel) for a fully hosted demo.
