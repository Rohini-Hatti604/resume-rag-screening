import { Chunk } from '../types';

const sessionChunks = new Map<string, Chunk[]>();

export function saveSessionChunks(sessionId: string, chunks: Chunk[]) {
  sessionChunks.set(sessionId, chunks);
}

export function getSessionChunks(sessionId: string): Chunk[] {
  return sessionChunks.get(sessionId) || [];
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const len = Math.min(a.length, b.length);

  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }

  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function searchChunks(
  sessionId: string,
  queryEmbedding: number[],
  topK = 5
): Chunk[] {
  const chunks = getSessionChunks(sessionId);
  const scored = chunks.map(chunk => ({
    chunk,
    score: cosineSimilarity(chunk.embedding, queryEmbedding),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(s => s.chunk);
}
