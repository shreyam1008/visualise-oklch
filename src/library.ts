import type { ExtensionContext } from 'vscode';
import { parseOklch } from './color';

export interface Library {
  favorites: string[];
  recent: string[];
  remember: boolean;
}

// Persist only bounded, validated color literals in this workspace.
export async function saveLibrary(context: ExtensionContext, data: object): Promise<void> {
  const { favorites, recent, remember } = data as Partial<Library>;
  const valid = (list: unknown): list is string[] => Array.isArray(list) && list.length <= 12 &&
    list.every(value => typeof value === 'string' && value.length <= 160 && parseOklch(value));
  if (valid(favorites) && valid(recent) && typeof remember === 'boolean') {
    await context.workspaceState.update('library', { favorites, recent: remember ? recent : [], remember });
  }
}
