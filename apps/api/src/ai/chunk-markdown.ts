export interface ChunkMarkdownOptions {
  targetSize?: number;
  overlap?: number;
  maxSize?: number;
}

function splitByLength(text: string, limit: number): string[] {
  const pieces: string[] = [];
  let current = '';
  for (const char of Array.from(text)) {
    if (current.length >= limit) {
      pieces.push(current);
      current = '';
    }
    current += char;
  }
  if (current) pieces.push(current);
  return pieces;
}

function splitBySentence(text: string, limit: number): string[] {
  const sentences = text.split(/(?<=[。！？!?；;])/u).filter((part) => part.length > 0);
  const pieces: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const parts = sentence.length > limit ? splitByLength(sentence, limit) : [sentence];
    for (const part of parts) {
      if (current && current.length + part.length > limit) {
        pieces.push(current);
        current = part;
      } else {
        current += part;
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

function splitLongBlock(block: string, limit: number): string[] {
  const lines = block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const units: string[] = [];
  let buffer = '';

  for (const line of lines) {
    const lineParts = line.length > limit ? splitBySentence(line, limit) : [line];
    for (const part of lineParts) {
      const separator = buffer ? '\n' : '';
      if (buffer && buffer.length + separator.length + part.length > limit) {
        units.push(buffer);
        buffer = part;
      } else {
        buffer = buffer ? `${buffer}${separator}${part}` : part;
      }
    }
  }
  if (buffer) units.push(buffer);
  return units.length > 0 ? units : splitByLength(block, limit);
}

/**
 * 将 Markdown 文本切分为适合 Embedding 的片段：
 * - 优先按空行/标题/段落边界切分；
 * - 基础片段约 targetSize - overlap 字符，再拼接上一片段的尾部 overlap 字符；
 * - 任何片段均不超过 maxSize 字符。
 */
export function chunkMarkdown(source: string, options: ChunkMarkdownOptions = {}): string[] {
  const targetSize = options.targetSize ?? 800;
  const overlap = options.overlap ?? 100;
  const maxSize = options.maxSize ?? 1500;
  const baseLimit = Math.max(100, targetSize - overlap);

  const normalized = source
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const block of blocks) {
    if (block.length <= baseLimit) {
      units.push(block);
    } else {
      units.push(...splitLongBlock(block, baseLimit));
    }
  }

  const safeUnits: string[] = [];
  for (const unit of units) {
    if (unit.length <= baseLimit) safeUnits.push(unit);
    else safeUnits.push(...splitByLength(unit, baseLimit));
  }

  const baseChunks: string[] = [];
  let current = '';
  for (const unit of safeUnits) {
    const separator = current ? '\n\n' : '';
    if (current && current.length + separator.length + unit.length > baseLimit) {
      baseChunks.push(current);
      current = unit;
    } else {
      current = current ? `${current}${separator}${unit}` : unit;
    }
  }
  if (current) baseChunks.push(current);

  const finalChunks: string[] = [];
  for (let index = 0; index < baseChunks.length; index += 1) {
    let text = baseChunks[index];
    if (index > 0 && overlap > 0) {
      const tail = baseChunks[index - 1].slice(-overlap);
      if (tail) text = `${tail}\n\n${text}`;
    }
    if (text.length > maxSize) {
      finalChunks.push(...splitByLength(text, maxSize));
    } else {
      finalChunks.push(text.trim());
    }
  }

  return finalChunks.filter((chunk) => chunk.length > 0);
}
