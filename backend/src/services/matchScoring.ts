function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\+\#\.]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);

  return Array.from(new Set(words));
}

export function computeMatch(
  resumeText: string,
  jdText: string
): {
  matchScore: number;
  strengths: string[];
  gaps: string[];
  insights: string[];
  summary: string;
} {
  const jdKeywords = extractKeywords(jdText);
  const resumeLower = resumeText.toLowerCase();

  const present: string[] = [];
  const missing: string[] = [];

  for (const kw of jdKeywords) {
    if (resumeLower.includes(kw)) {
      present.push(kw);
    } else {
      missing.push(kw);
    }
  }

  const matchScore =
    jdKeywords.length === 0
      ? 0
      : Math.round((present.length / jdKeywords.length) * 100);

  const strengths = present.slice(0, 10).map(k => `Has experience with "${k}"`);
  const gaps = missing.slice(0, 10).map(k => `Missing or unclear experience with "${k}"`);

  const insights = [
    `The candidate matches approximately ${matchScore}% of the textual requirements in the job description.`,
  ];

  const summary =
    matchScore >= 75
      ? 'Strong match for the role.'
      : matchScore >= 50
      ? 'Moderate match with some gaps.'
      : 'Weak match; several important gaps vs the job description.';

  return { matchScore, strengths, gaps, insights, summary };
}
