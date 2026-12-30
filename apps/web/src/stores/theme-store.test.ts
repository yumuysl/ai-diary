import { beforeEach, describe, expect, it } from 'vitest';
import { applyThemeToDocument, resolveTheme, useThemeStore } from './theme-store';

describe('theme-store', () => {
  beforeEach(() => {
    localStorage.clear();
    useThemeStore.setState({ theme: 'dark', reduceMotion: false });
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.reduceMotion;
  });

  it('resolves explicit and system themes', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('applies theme and reduced motion flags to the document', () => {
    expect(applyThemeToDocument('light', true, true)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.reduceMotion).toBe('true');

    applyThemeToDocument('system', false, true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.reduceMotion).toBeUndefined();
  });

  it('updates state through the Zustand store and persists theme preferences', () => {
    useThemeStore.getState().setTheme('light');
    useThemeStore.getState().setReduceMotion(true);
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().reduceMotion).toBe(true);

    const persisted = localStorage.getItem('ai-diary-ui');
    expect(persisted).toBeTruthy();
    expect(persisted).toContain('"theme":"light"');
    expect(persisted).toContain('"reduceMotion":true');
  });
});
