import { describe, expect, test } from 'bun:test';

import { scanOklchFunctions } from '../src/scanner';

describe('scanOklchFunctions', () => {
  test('finds multiple matches and preserves the original source', () => {
    const source = 'background: oklch(62.8% 0.258 29.23); color: OKLCH(98% 0.01 255 / 96%);';
    const matches = scanOklchFunctions(source);

    expect(matches.map((match) => match.raw)).toEqual([
      'oklch(62.8% 0.258 29.23)',
      'OKLCH(98% 0.01 255 / 96%)',
    ]);
    expect(matches[0]?.start).toBe(source.indexOf('oklch('));
  });

  test('ignores identifier-prefixed false positives', () => {
    expect(scanOklchFunctions('const broken = prefixoklch(62.8% 0.258 29.23);')).toHaveLength(0);
  });

  test('supports multiline functions', () => {
    const source = '--hero: oklch(\n  72%\n  0.22\n  145\n);';
    const matches = scanOklchFunctions(source);

    expect(matches).toHaveLength(1);
    expect(matches[0]?.raw).toContain('\n  0.22\n');
  });

  test('keeps scanning after an incomplete earlier candidate', () => {
    const source = 'oklch(62.8% 0.258 29.23 color: oklch(100% 0 0);';
    const matches = scanOklchFunctions(source);

    expect(matches).toHaveLength(1);
    expect(matches[0]?.raw).toBe('oklch(100% 0 0)');
  });
});

test('keeps UTF-16 offsets when earlier Unicode changes length under case folding', () => {
  const prefix = '/* İ i̇ 😀 */ ';
  const value = 'OkLCh(60% 0.1 45)';
  expect(scanOklchFunctions(prefix + value, 11)).toEqual([{
    raw: value, start: prefix.length + 11, end: prefix.length + value.length + 11,
  }]);
});

test('recovers from many unfinished calls and preserves nested, balanced spans', () => {
  const first = 'oklch(from oklch(60% .2 100) l c h / var(--a))';
  const second = 'OKLCH(10% 0 0)';
  const text = 'oklch('.repeat(1500) + first + ' broken( ' + second;
  expect(scanOklchFunctions(text).map(({ raw }) => raw)).toEqual([first, second]);
  expect(scanOklchFunctions(text, 0, 1).map(({ raw }) => raw)).toEqual([first]);
  expect(scanOklchFunctions(text, 0, 0)).toEqual([]);
});

test('repeated balanced literals retain their own positions across changes and malformed text', () => {
  const a = 'oklch(70% .2 30)';
  const b = 'OKLCH(70% .2 300)';
  const text = [a,a,b,b,'oklch(',a,a].join(';');
  const matches = scanOklchFunctions(text, 42);
  expect(matches.map(match => match.raw)).toEqual([a,a,b,b,a,a]);
  for (const match of matches) expect(text.slice(match.start - 42, match.end - 42)).toBe(match.raw);
});
