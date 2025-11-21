export function chunkText(
  text: string,
  maxCharsPerChunk = 800,
  overlapChars = 200
): string[] {
  const cleaned = text.replace(/\r/g, ' ').replace(/\t/g, ' ');
  const parts = cleaned.split(/\n+/);
  const chunks: string[] = [];

  let current = '';

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed.length) {
      chunks.push(trimmed);
    }
  };

  for (const part of parts) {
    const candidate = (current + ' ' + part).trim();
    if (candidate.length > maxCharsPerChunk && current.length > 0) {
      pushCurrent();
      const overlap =
        current.length > overlapChars
          ? current.slice(current.length - overlapChars)
          : current;
      current = overlap + ' ' + part;
    } else {
      current = candidate;
    }
  }

  pushCurrent();
  return chunks;
}
