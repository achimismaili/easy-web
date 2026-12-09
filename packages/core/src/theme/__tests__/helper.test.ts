import { afterEach, describe, it, expect, vi } from 'vitest';
import { noFlashScript, getActiveTheme, getPreferredTheme } from '../helper.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('noFlashScript', () => {
  it('is a non-empty string', () => {
    expect(typeof noFlashScript).toBe('string');
    expect(noFlashScript.length).toBeGreaterThan(0);
  });
  it('contains IIFE pattern', () => {
    expect(noFlashScript).toContain('(function()');
  });
  it('references ew-theme storage key', () => {
    expect(noFlashScript).toContain('ew-theme');
  });
  it('sets data-theme attribute', () => {
    expect(noFlashScript).toContain('dataset');
  });
});

describe('getPreferredTheme', () => {
  it('returns system when no window (SSR/Node)', () => {
    const result = getPreferredTheme();
    expect(result).toBe('system');
  });
});

describe('getActiveTheme', () => {
  it.each([
    { stored: null, systemDark: true, expected: 'dark' },
    { stored: null, systemDark: false, expected: 'light' },
    { stored: 'light', systemDark: true, expected: 'light' },
    { stored: 'dark', systemDark: false, expected: 'dark' },
  ] as const)(
    'resolves stored=$stored with systemDark=$systemDark to $expected',
    ({ stored, systemDark, expected }) => {
      vi.stubGlobal('window', { matchMedia: () => ({ matches: systemDark }) });
      vi.stubGlobal('localStorage', { getItem: () => stored });

      expect(getActiveTheme()).toBe(expected);
    },
  );
});
