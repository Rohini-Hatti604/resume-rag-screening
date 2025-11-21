import { embedTexts } from './embeddings';
import { searchChunks } from './vectorStore';
import { openai } from '../config/openai';
import { SessionData } from '../types';

const sessions = new Map<string, SessionData>();

export function saveSession(session: SessionData) {
  sessions.set(session.id, session);
}

export function getSession(sessionId: string): SessionData | undefined {
  return sessions.get(sessionId);
}

export async function ragAnswer(
  sessionId: string,
  question: string
): Promise<string> {
  const session = getSession(sessionId);
  if (!session) {
    throw new Error('Session not found');
  }

  const [queryEmbedding] = await embedTexts([question]);
  const topChunks = searchChunks(sessionId, queryEmbedding, 6);
  const sanitize = (text: string) =>
    text
      .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const contextTextRaw = topChunks.map(c => c.text).join('\n---\n');
  const contextText = sanitize(contextTextRaw).slice(0, 1500);

  const messages = [
    {
      role: 'system' as const,
      content:
        'You are an AI assistant helping a recruiter analyze a single candidate resume. ' +
        'Answer only based on the provided resume context. If the answer is not in the resume, say you cannot infer it.',
    },
    ...(session.chatHistory || []),
    {
      role: 'user' as const,
      content: `Context:\n${contextText}\n\nQuestion: ${question}`,
    },
  ];

  let answer: string;

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages,
    });
    answer = completion.choices[0]?.message?.content || '';
  } catch (err) {
    console.error('Chat completion failed, using fallback answer based on context.', err);
    answer = `Due to an issue calling the language model API, here is the most relevant resume context for your question:\n\n${contextText}`;
  }

  session.chatHistory.push({ role: 'user', content: question });
  session.chatHistory.push({ role: 'assistant', content: answer });
  sessions.set(sessionId, session);

  return answer;
}
