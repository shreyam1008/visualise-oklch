export interface OklchCandidate {
  end: number;
  raw: string;
  start: number;
}

const findEnd = (text: string, start: number): number => {
  let depth = 1;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === '(') { depth += 1; }
    if (text[index] === ')') {
      depth -= 1;
      if (depth === 0) { return index + 1; }
    }
  }
  return -1;
};

// Only needed after an unclosed function. Pair the rest of the parentheses
// once, so thousands of incomplete calls cannot each rescan the entire suffix.
const recoverEnds = (text: string, start: number): Map<number, number> => {
  const ends = new Map<number, number>();
  const stack: number[] = [];
  for (let index = text.length - 1; index >= start; index -= 1) {
    if (text[index] === ')') { stack.push(index + 1); }
    if (text[index] === '(' && stack.length > 0) {
      ends.set(index + 1, stack.pop()!);
    }
  }
  return ends;
};

export const visitOklchFunctions = (
  text: string,
  baseOffset: number,
  visit: (raw: string, start: number, end: number) => boolean | void,
): void => {
  // Match the original UTF-16 string. Lowercasing can shift offsets (e.g. İ).
  const opening = /(?<![\w-])oklch\(/gi;
  let ends: Map<number, number> | undefined;
  let previous = '';
  while (opening.test(text)) {
    const body = opening.lastIndex;
    const start = body - 6;
    // A previously balanced token has the same closing offset when repeated.
    // Reuse the original string so color caches can skip rehashing its slice.
    const repeat = !ends && previous !== '' && text.startsWith(previous, start);
    const end = repeat ? start + previous.length : ends ? ends.get(body) : findEnd(text, body);
    if (end === -1) {
      ends = recoverEnds(text, body);
      continue;
    }
    if (end === undefined) { continue; }
    if (!repeat) previous = text.slice(start, end);
    if (visit(previous, baseOffset + start, baseOffset + end) === false) { return; }
    opening.lastIndex = end;
  }
};

export const scanOklchFunctions = (text: string, baseOffset = 0, maxMatches = Number.POSITIVE_INFINITY): OklchCandidate[] => {
  const matches: OklchCandidate[] = [];
  if (maxMatches > 0) {
    visitOklchFunctions(text, baseOffset, (raw, start, end) => {
      matches.push({ end, raw, start });
      return matches.length < maxMatches;
    });
  }
  return matches;
};
