export interface Chunk {
  id: string;
  text: string;
  embedding: number[];
}

export interface SessionData {
  id: string;
  resumeChunks: Chunk[];
  resumeText: string;
  jobDescriptionText: string;
  analysis: {
    matchScore: number;
    strengths: string[];
    gaps: string[];
    insights: string[];
    summary: string;
  };
  chatHistory: { role: 'user' | 'assistant'; content: string }[];
}
