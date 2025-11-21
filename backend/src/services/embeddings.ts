import { openai } from '../config/openai';

function localEmbed(text: string, dim = 128): number[] {
  const vec = new Array(dim).fill(0) as number[];
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\+\#\.]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const w of words) {
    let hash = 0;
    for (let i = 0; i < w.length; i++) {
      hash = (hash * 31 + w.charCodeAt(i)) >>> 0;
    }
    const idx = hash % dim;
    vec[idx] += 1;
  }

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map(v => v / norm);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];

  try {
    const response = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: texts,
    });
    return response.data.map(d => d.embedding);
  } catch (err) {
    console.error('Embedding API failed, using local fallback embeddings instead.', err);
    return texts.map(t => localEmbed(t));
  }
}
