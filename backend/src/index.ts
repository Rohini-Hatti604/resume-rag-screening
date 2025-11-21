import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import crypto from 'crypto';

import { extractTextFromFile } from './services/parser';
import { chunkText } from './services/chunker';
import { embedTexts } from './services/embeddings';
import { saveSessionChunks } from './services/vectorStore';
import { computeMatch } from './services/matchScoring';
import { saveSession, getSession, ragAnswer } from './services/rag';
import { Chunk, SessionData } from './types';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.get('/', (_req, res) => {
  res.json({ message: 'Server listening on http://localhost:4000' });
});

app.post(
  '/api/upload',
  upload.fields([
    { name: 'resume', maxCount: 1 },
    { name: 'jobDescription', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const resumeFile = (req.files as any)?.resume?.[0];
      const jdFile = (req.files as any)?.jobDescription?.[0];

      if (!resumeFile || !jdFile) {
        return res.status(400).json({ error: 'resume and jobDescription are required' });
      }

      const resumeText = await extractTextFromFile(
        resumeFile.buffer,
        resumeFile.mimetype,
        resumeFile.originalname
      );

      const jdText = await extractTextFromFile(
        jdFile.buffer,
        jdFile.mimetype,
        jdFile.originalname
      );

      const resumeChunksText = chunkText(resumeText);
      const embeddings = await embedTexts(resumeChunksText);

      const sessionId = crypto.randomUUID();
      const chunks: Chunk[] = resumeChunksText.map((text, idx) => ({
        id: `${sessionId}-${idx}`,
        text,
        embedding: embeddings[idx],
      }));

      saveSessionChunks(sessionId, chunks);

      const match = computeMatch(resumeText, jdText);

      const session: SessionData = {
        id: sessionId,
        resumeChunks: chunks,
        resumeText,
        jobDescriptionText: jdText,
        analysis: match,
        chatHistory: [],
      };

      saveSession(session);

      res.json({
        sessionId,
        matchScore: match.matchScore,
        strengths: match.strengths,
        gaps: match.gaps,
        insights: match.insights,
        summary: match.summary,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId, question } = req.body as {
      sessionId?: string;
      question?: string;
    };

    if (!sessionId || !question) {
      return res.status(400).json({ error: 'sessionId and question are required' });
    }

    const session = getSession(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const answer = await ragAnswer(sessionId, question);
    res.json({ answer });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
