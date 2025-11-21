# Architecture Overview

This document describes the architecture of the **Resume RAG Screening Tool**: high-level design, module responsibilities, and the RAG (Retrieval-Augmented Generation) pipeline.

---

## 1. High-Level Design

The application is split into two main layers:

- **Backend (Node.js + Express + TypeScript)** – All business logic, RAG pipeline, parsing, scoring, and chat API.
- **Frontend (React + TypeScript)** – Single-page app for uploading files, viewing match analysis, and interacting with the chat.

They communicate over HTTP:

```text
React (http://localhost:3000)
   │
   ├─ POST /api/upload  → Backend: upload & analysis
   └─ POST /api/chat    → Backend: RAG Q&A

Node/Express backend (http://localhost:4000)
   ├─ /api/upload
   └─ /api/chat
```

The backend maintains **in-memory sessions** keyed by `sessionId` (no database required for this assessment).

---

## 2. Backend Architecture

### 2.1. Express App (`backend/src/index.ts`)

Responsibilities:

- Configure middleware:
  - `cors` – allow cross-origin requests from frontend.
  - `express.json()` – parse JSON bodies.
  - `multer` (memory storage) – handle file uploads.
- Endpoints:
  - `GET /` – simple health check.
  - `POST /api/upload` – main entry point for resume/JD upload & analysis.
  - `POST /api/chat` – RAG-powered Q&A endpoint using existing session data.

### 2.2. Config (`backend/src/config/openai.ts`)

- Loads environment variables via `dotenv`.
- Initializes the OpenAI client.
- Throws if `OPENAI_API_KEY` is missing at startup, to surface config issues early.

### 2.3. Services

All core logic is organized into service modules under `backend/src/services`:

#### 2.3.1. `parser.ts`

- `extractTextFromFile(buffer, mimeType?, originalName?)`:
  - Detects PDF via MIME type or `.pdf` extension.
  - If PDF:
    - Uses `pdf-parse` when available.
    - If `pdf-parse` is not callable, gracefully falls back to treating the file as plain text.
  - If not PDF:
    - Returns `buffer.toString('utf-8')`.

#### 2.3.2. `chunker.ts`

- `chunkText(text, maxCharsPerChunk = 800, overlapChars = 200)`:
  - Normalizes whitespace and splits by newlines.
  - Builds overlapping chunks to preserve context between segments.
  - Output: array of string chunks used for embeddings & retrieval.

#### 2.3.3. `embeddings.ts`

- `embedTexts(texts: string[]): Promise<number[][]>`:
  - **Primary path:**
    - Calls `openai.embeddings.create` with `text-embedding-3-small`.
  - **Fallback path:**
    - If any error (e.g. `429 insufficient_quota`):
      - Logs a warning.
      - Uses `localEmbed(text)` – a deterministic hash-based embedding:
        - Tokenizes text.
        - Hashes words into a fixed-size vector.
        - Normalizes vector (L2 norm).
  - This ensures the RAG pipeline still works even when OpenAI quota is exhausted.

#### 2.3.4. `vectorStore.ts`

- Maintains an **in-memory vector store**:
  - `saveSessionChunks(sessionId, chunks)` – store chunks and embeddings per session.
  - `getSessionChunks(sessionId)` – retrieve all chunks for a session.
  - `searchChunks(sessionId, queryEmbedding, topK)` – cosine similarity search.
- Uses a simple cosine similarity implementation over plain JS arrays.

#### 2.3.5. `matchScoring.ts`

- `computeMatch(resumeText, jdText)`:
  - Extracts lowercased alphanumeric keywords from JD.
  - Checks presence of JD keywords in resume text.
  - Computes `matchScore` as `(present / total) * 100`.
  - Produces:
    - `strengths`: top keywords found.
    - `gaps`: top keywords missing.
    - `insights`: one or more narrative insights.
    - `summary`: qualitative summary string (strong / moderate / weak match).

#### 2.3.6. `rag.ts`

- Maintains **session data** in memory:
  - `SessionData` includes resume chunks, texts, analysis, and chat history.
  - `saveSession(session)` / `getSession(sessionId)`.

- `ragAnswer(sessionId, question)` implements the chat RAG flow:

  1. **Load session** by `sessionId`.
  2. **Embed question** with `embedTexts` (OpenAI or local fallback).
  3. **Retrieve top chunks** using `searchChunks`.
  4. **Sanitize & truncate context** to avoid binary output.
  5. **Chat completion attempt**:
     - Try OpenAI Chat (`gpt-4o`) with system + history + context + question.
     - On failure (quota, network, etc.), return a **fallback answer** containing the most relevant sanitized context.
  6. **Update chat history** on session.

---

## 3. RAG Flow Details

This section traces the full RAG pipeline for both **upload** and **chat**.

### 3.1. Upload Flow (`POST /api/upload`)

1. **Receive files**
   - `multer` reads `resume` and `jobDescription` into memory as buffers.

2. **Parse text**
   - `extractTextFromFile` extracts text from both files.

3. **Chunk resume**
   - `chunkText(resumeText)` → array of chunks.

4. **Embed chunks**
   - `embedTexts(chunks)` → 2D array of embeddings.
   - Uses OpenAI or local fallback as needed.

5. **Create chunks with embeddings**
   - For each chunk: `{ id, text, embedding }`.
   - Saved via `saveSessionChunks(sessionId, chunks)`.

6. **Compute match score & insights**
   - `computeMatch(resumeText, jdText)` → `{ matchScore, strengths, gaps, insights, summary }`.

7. **Persist session**
   - Create `SessionData` object and store it via `saveSession`.

8. **Respond to client**
   - Return JSON with `sessionId` and analysis fields.

### 3.2. Chat Flow (`POST /api/chat`)

1. **Validate request**
   - Ensure `sessionId` and `question` are present.
   - Ensure `sessionId` points to an existing `SessionData`.

2. **Embed question**
   - `embedTexts([question])` to get query embedding.

3. **Retrieve relevant chunks**
   - `searchChunks(sessionId, queryEmbedding, topK=6)`.

4. **Prepare context for LLM**
   - Concatenate retrieved chunk texts.
   - Sanitize and truncate to avoid binary characters / overlong prompts.

5. **Call LLM (best-effort)**
   - Try `openai.chat.completions.create`.
   - On error (notably 429 insufficient quota):
     - Log error.
     - Produce a fallback answer summarizing the retrieved context.

6. **Return answer**
   - Save chat history.
   - Respond with `{ answer }` for the frontend to display.

---

## 4. Frontend Architecture

The frontend is a standard Create React App TypeScript project.

### 4.1. Entry (`frontend/src/index.tsx`)

- Renders `<App />` into `#root`.

### 4.2. App Component (`frontend/src/App.tsx`)

The UI is split into three conceptual areas:

1. **Header** – title and one-line description.
2. **Upload + Analysis** – handles file selection and shows match results.
3. **Chat** – conversation UI for questions.

State managed in `App.tsx`:

- `resumeFile` / `jdFile`: selected files.
- `analysis`: result of `/api/upload` (including `sessionId`).
- `loadingAnalysis` / `error`.
- `chatHistory`: list of `{ role, content }` messages.
- `question` / `chatLoading`.

Key functions:

- `handleUpload()`:
  - Builds `FormData` with `resume` and `jobDescription`.
  - Calls `POST {API_BASE}/api/upload`.
  - On success, saves `analysis` and clears `chatHistory`.

- `handleAsk()`:
  - Validates that `analysis.sessionId` and `question` are set.
  - Appends the user message to `chatHistory`.
  - Calls `POST {API_BASE}/api/chat` with `{ sessionId, question }`.
  - Appends the assistant answer to `chatHistory`.

### 4.3. Styling (`frontend/src/App.css`)

- Implements a modern, clean layout:
  - Dark header bar.
  - Cards for upload, analysis, and chat.
  - Responsive design for smaller screens.
- Chat bubbles differentiate between user (blue) and AI (gray) messages.

---

## 5. Non-Functional Considerations

### 5.1. Scalability

- Current implementation keeps **all session data in memory**.
  - Suitable for demo and small usage.
  - For production, sessions and vectors should be moved to persistent storage (database + vector DB).

### 5.2. Reliability & Fallbacks

- OpenAI API failures (quota, network) are **handled gracefully**:
  - Embeddings fall back to deterministic local vectors.
  - Chat falls back to contextual answers instead of failing.

### 5.3. Security

- No authentication or authorization.
- `.env` and API keys are ignored by Git.
- For production, add:
  - Auth layer.
  - Rate limiting & logging.
  - HTTPS termination.

---

## 6. Possible Extensions

- Swap in a production-grade vector DB (Pinecone, pgvector, Chroma, etc.).
- Improve matching algorithm using semantic similarity or LLM-extracted structured features.
- Add recruiter accounts, saved sessions, and audit logs.
- Deploy backend + frontend (Render/Netlify/Vercel) for external access.
