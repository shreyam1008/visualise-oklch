import { setImmediate as yieldToHost } from 'node:timers/promises';
import * as vscode from 'vscode';

import { oklchToSrgb, parseOklch, resolveSwatch, type ResolvedSwatch } from './color';
import { CONFIG_NAMESPACE, getConfig, type ExtensionConfig } from './config';
import { buildColorPresentationEntries } from './picker';
import { buildDecorationRenderOptions } from './render';
import { scanOklchFunctions, visitOklchFunctions } from './scanner';
import { shouldUseCustomDecorations } from './strategy';
import { provideOklchHover, registerOklchEditor } from './oklchEditor';

interface AppliedDecorationState {
  appliedKeys: Set<string>;
  renderKey: string;
}

interface DecorationEntry {
  decorationType: vscode.TextEditorDecorationType;
}

interface ResolvedRangeMatch {
  range: vscode.Range;
  source: string;
  swatch: ResolvedSwatch;
}

const SUPPORTED_LANGUAGE_IDS = new Set([
  'astro',
  'css',
  'html',
  'javascript',
  'javascriptreact',
  'json',
  'jsonc',
  'less',
  'markdown',
  'mdx',
  'php',
  'postcss',
  'sass',
  'scss',
  'svelte',
  'tailwindcss',
  'typescript',
  'typescriptreact',
  'vue',
]);

const SUPPORTED_DOCUMENT_SELECTOR = Array.from(SUPPORTED_LANGUAGE_IDS);

class LruCache<K, V> {
  readonly #limit: number;
  readonly #store = new Map<K, V>();

  constructor(limit: number) {
    this.#limit = limit;
  }

  clear(): void {
    this.#store.clear();
  }

  get(key: K): V | undefined {
    const value = this.#store.get(key);
    if (value === undefined) {
      return undefined;
    }

    this.#store.delete(key);
    this.#store.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.#store.has(key)) {
      this.#store.delete(key);
    }

    this.#store.set(key, value);
    if (this.#store.size <= this.#limit) {
      return;
    }

    const oldestKey = this.#store.keys().next().value as K | undefined;
    if (oldestKey !== undefined) {
      this.#store.delete(oldestKey);
    }
  }
}

interface CachedDocumentColors {
  colors: vscode.ColorInformation[];
  version: number;
  independent: boolean;
  firstDirty: number;
  lastDirty: number;
}

class OklchDocumentColorProvider implements vscode.DocumentColorProvider {
  readonly #cache = new WeakMap<vscode.TextDocument, CachedDocumentColors>();

  constructor(context: vscode.ExtensionContext) {
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      const state = this.#cache.get(document);
      if (!state || contentChanges.length === 0) return;
      // Only local edits keep every other line's editor coordinates intact.
      if (!state.independent || document.version !== state.version + 1) {
        this.#cache.delete(document);
        return;
      }
      for (const { range, text } of contentChanges) {
        if (range.start.line !== range.end.line || /[\r\n]/.test(text)) {
          this.#cache.delete(document);
          return;
        }
        state.firstDirty = Math.min(state.firstDirty, range.start.line);
        state.lastDirty = Math.max(state.lastDirty, range.start.line);
      }
      state.version = document.version;
    }));
  }

  provideColorPresentations(
    color: vscode.Color,
    context: { document: vscode.TextDocument; range: vscode.Range },
    token: vscode.CancellationToken,
  ): vscode.ProviderResult<vscode.ColorPresentation[]> {
    if (token.isCancellationRequested || !SUPPORTED_LANGUAGE_IDS.has(context.document.languageId) || !getConfig().enabled) {
      return [];
    }

    return buildColorPresentationEntries({
      alpha: color.alpha,
      blue: color.blue,
      green: color.green,
      red: color.red,
    }, context.document.getText(context.range)).map((entry) => {
      const presentation = new vscode.ColorPresentation(entry.label);
      presentation.textEdit = new vscode.TextEdit(context.range, entry.text);
      return presentation;
    });
  }

  async provideDocumentColors(
    document: vscode.TextDocument,
    token: vscode.CancellationToken,
  ): Promise<vscode.ColorInformation[]> {
    if (token.isCancellationRequested || !SUPPORTED_LANGUAGE_IDS.has(document.languageId) || !getConfig().enabled) {
      return [];
    }

    const version = document.version;
    const cached = this.#cache.get(document);
    let patch = cached?.version === version ? cached : undefined;
    if (patch && patch.lastDirty < 0) return patch.colors;

    const range = patch && new vscode.Range(
      new vscode.Position(patch.firstDirty, 0), document.lineAt(patch.lastDirty).range.end,
    );
    let text = document.getText(range);
    // A nested or unclosed call may consume colors on later lines. Fall
    // back to scanning the full document even when that call is invalid.
    const independent = !/oklch\([^()\r\n]*(?:\(|$)/im.test(text);
    if (patch && !independent) {
      patch = undefined;
      text = document.getText();
    }
    const offset = patch && range ? document.offsetAt(range.start) : 0;
    const colors = patch ? patch.colors.filter(c => c.range.start.line < patch.firstDirty) : [];
    const candidates = scanOklchFunctions(text, offset);
    const literals = new Map<string, vscode.Color | null>();
    for (let i = 0; i < candidates.length; i += 1) {
      if (i > 0 && i % 512 === 0) {
        // Yield to the extension host so cancellation and edits can arrive.
        await yieldToHost();
        if (token.isCancellationRequested || document.version !== version || document.isClosed) return [];
      }
      const { raw, start, end } = candidates[i]!;
      let color = literals.get(raw);
      if (color === undefined) {
        const parsed = parseOklch(raw);
        const rgb = parsed && oklchToSrgb(parsed);
        color = rgb && new vscode.Color(rgb.red, rgb.green, rgb.blue, rgb.alpha);
        if (literals.size < 1024) literals.set(raw, color);
      }
      if (color) {
        const location = new vscode.Range(document.positionAt(start), document.positionAt(end));
        colors.push(new vscode.ColorInformation(location, color));
      }
    }
    if (patch) {
      for (const color of patch.colors) {
        if (color.range.start.line > patch.lastDirty) colors.push(color);
      }
    }
    this.#cache.set(document, { colors, version, independent, firstDirty: Infinity, lastDirty: -1 });
    return colors;
  }
}

class OklchDecorationController implements vscode.Disposable {
  readonly #configChangeDisposable: vscode.Disposable;
  readonly #decorationEntries = new Map<string, DecorationEntry>();
  readonly #editorState = new WeakMap<vscode.TextEditor, AppliedDecorationState>();
  readonly #literalCache = new LruCache<string, ResolvedSwatch | null>(1_024);
  readonly #timers = new Map<vscode.TextEditor, NodeJS.Timeout>();
  readonly #visibleEditors = new Set<vscode.TextEditor>();

  #config: ExtensionConfig = getConfig();
  #configVersion = 0;
  #nativeColorDecoratorsEnabled = vscode.workspace.getConfiguration('editor').get<boolean>('colorDecorators', true);

  constructor(context: vscode.ExtensionContext) {
    context.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (editor) {
          this.#visibleEditors.add(editor);
          this.schedule(editor, 0);
        }
      }),
      vscode.window.onDidChangeVisibleTextEditors((editors) => {
        const nextVisibleEditors = new Set(editors);
        for (const editor of this.#visibleEditors) {
          if (!nextVisibleEditors.has(editor)) {
            this.clearEditor(editor);
            this.#visibleEditors.delete(editor);
          }
        }

        for (const editor of editors) {
          this.#visibleEditors.add(editor);
          this.schedule(editor, 0);
        }
      }),
      vscode.window.onDidChangeTextEditorVisibleRanges((event) => {
        this.#visibleEditors.add(event.textEditor);
        this.schedule(event.textEditor, 0);
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        for (const editor of vscode.window.visibleTextEditors) {
          if (editor.document === event.document) {
            this.#visibleEditors.add(editor);
            this.schedule(editor, this.#config.updateDelayMs);
          }
        }
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        for (const editor of this.#visibleEditors) {
          if (editor.document === document) {
            this.clearEditor(editor);
          }
        }
      }),
      vscode.commands.registerCommand(`${CONFIG_NAMESPACE}.refresh`, () => {
        for (const editor of vscode.window.visibleTextEditors) {
          this.#visibleEditors.add(editor);
          this.schedule(editor, 0);
        }
      }),
      this,
    );

    this.#configChangeDisposable = vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration(CONFIG_NAMESPACE) && !event.affectsConfiguration('editor.colorDecorators')) {
        return;
      }

      this.#config = getConfig();
      this.#nativeColorDecoratorsEnabled = vscode.workspace.getConfiguration('editor').get<boolean>('colorDecorators', true);
      this.#configVersion += 1;
      this.#literalCache.clear();

      for (const editor of vscode.window.visibleTextEditors) {
        this.clearEditor(editor);
        this.#visibleEditors.add(editor);
        this.schedule(editor, 0);
      }
    });

    context.subscriptions.push(this.#configChangeDisposable);

    for (const editor of vscode.window.visibleTextEditors) {
      this.#visibleEditors.add(editor);
      this.schedule(editor, 0);
    }
  }

  dispose(): void {
    for (const timer of this.#timers.values()) {
      clearTimeout(timer);
    }

    for (const editor of this.#visibleEditors) {
      this.clearEditor(editor);
    }

    for (const { decorationType } of this.#decorationEntries.values()) {
      decorationType.dispose();
    }

    this.#timers.clear();
    this.#visibleEditors.clear();
    this.#decorationEntries.clear();
    this.#configChangeDisposable.dispose();
  }

  private buildHoverMessage(match: ResolvedRangeMatch): vscode.MarkdownString {
    const hover = new vscode.MarkdownString(undefined, true);
    hover.appendMarkdown(`**${match.swatch.hex.toUpperCase()}**\n\n`);
    hover.appendCodeblock(match.source, 'css');
    hover.appendMarkdown(`\nNormalized: \`${match.swatch.normalized}\``);
    return hover;
  }

  private canRenderCustomDecorations(document: vscode.TextDocument): boolean {
    return SUPPORTED_LANGUAGE_IDS.has(document.languageId)
      && shouldUseCustomDecorations(this.#config.enabled, this.#nativeColorDecoratorsEnabled);
  }

  private clearEditor(editor: vscode.TextEditor): void {
    const state = this.#editorState.get(editor);
    if (state) {
      for (const key of state.appliedKeys) {
        const entry = this.#decorationEntries.get(key);
        if (entry) {
          editor.setDecorations(entry.decorationType, []);
        }
      }
    }

    this.#editorState.delete(editor);
    const timer = this.#timers.get(editor);
    if (timer) {
      clearTimeout(timer);
      this.#timers.delete(editor);
    }

    this.pruneDecorationEntries();
  }

  private collectMatches(editor: vscode.TextEditor, scanRanges: vscode.Range[]): ResolvedRangeMatch[] {
    const document = editor.document;
    const matches: ResolvedRangeMatch[] = [];
    const limit = this.#config.maxVisibleMatches;
    const collect = (source: string, start: number, end: number) => {
      const swatch = this.resolveLiteral(source);
      if (swatch) {
        matches.push({
          range: new vscode.Range(document.positionAt(start), document.positionAt(end)),
          source,
          swatch,
        });
      }
      return matches.length < limit;
    };

    for (const range of scanRanges) {
      visitOklchFunctions(document.getText(range), document.offsetAt(range.start), collect);
      if (matches.length >= limit) { break; }
    }

    return matches;
  }

  private createDecorationType(swatch: ResolvedSwatch): vscode.TextEditorDecorationType {
    return vscode.window.createTextEditorDecorationType({
      ...buildDecorationRenderOptions(swatch),
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    });
  }

  private getDecorationEntry(swatch: ResolvedSwatch): DecorationEntry {
    const existing = this.#decorationEntries.get(swatch.hex);
    if (existing) {
      return existing;
    }

    const entry = {
      decorationType: this.createDecorationType(swatch),
    };
    this.#decorationEntries.set(swatch.hex, entry);
    return entry;
  }

  private getDocumentCharacterCount(document: vscode.TextDocument): number {
    const lastLine = document.lineAt(Math.max(document.lineCount - 1, 0));
    return document.offsetAt(lastLine.range.end);
  }

  private getScanRanges(editor: vscode.TextEditor): vscode.Range[] {
    const document = editor.document;
    const lastLine = document.lineAt(Math.max(document.lineCount - 1, 0));
    const fullDocumentRange = new vscode.Range(new vscode.Position(0, 0), lastLine.range.end);

    if (editor.visibleRanges.length === 0 || this.getDocumentCharacterCount(document) <= this.#config.fullScanMaxChars) {
      return [fullDocumentRange];
    }

    const expandedRanges = editor.visibleRanges
      .map((range) => {
        const startLine = Math.max(0, range.start.line - this.#config.linePadding);
        const endLine = Math.min(document.lineCount - 1, range.end.line + this.#config.linePadding);
        return new vscode.Range(new vscode.Position(startLine, 0), document.lineAt(endLine).range.end);
      })
      .toSorted((left, right) => {
        const lineDelta = left.start.line - right.start.line;
        return lineDelta === 0 ? left.start.character - right.start.character : lineDelta;
      });

    const mergedRanges: vscode.Range[] = [];
    for (const range of expandedRanges) {
      const previous = mergedRanges.at(-1);
      if (!previous || previous.end.isBefore(range.start)) {
        mergedRanges.push(range);
        continue;
      }

      mergedRanges[mergedRanges.length - 1] = previous.union(range);
    }

    return mergedRanges.length > 0 ? mergedRanges : [fullDocumentRange];
  }

  private render(editor: vscode.TextEditor): void {
    if (!this.canRenderCustomDecorations(editor.document)) {
      this.clearEditor(editor);
      return;
    }

    const scanRanges = this.getScanRanges(editor);
    const rangeKey = scanRanges
      .map((range) => `${range.start.line}:${range.start.character}-${range.end.line}:${range.end.character}`)
      .join('|');
    const renderKey = `${this.#configVersion}:${editor.document.version}:${rangeKey}`;
    const previousState = this.#editorState.get(editor);
    if (previousState?.renderKey === renderKey) {
      return;
    }

    const groupedDecorations = new Map<string, vscode.DecorationOptions[]>();
    for (const match of this.collectMatches(editor, scanRanges)) {
      const current = groupedDecorations.get(match.swatch.hex);
      const decoration: vscode.DecorationOptions = {
        hoverMessage: this.buildHoverMessage(match),
        range: match.range,
      };

      if (current) {
        current.push(decoration);
      } else {
        // Literal and decoration caches have independent lifetimes.
        this.getDecorationEntry(match.swatch);
        groupedDecorations.set(match.swatch.hex, [decoration]);
      }
    }

    for (const [hex, options] of groupedDecorations) {
      const entry = this.#decorationEntries.get(hex);
      if (entry) {
        editor.setDecorations(entry.decorationType, options);
      }
    }

    for (const key of previousState?.appliedKeys ?? []) {
      if (!groupedDecorations.has(key)) {
        const entry = this.#decorationEntries.get(key);
        if (entry) {
          editor.setDecorations(entry.decorationType, []);
        }
      }
    }

    this.#editorState.set(editor, {
      appliedKeys: new Set(groupedDecorations.keys()),
      renderKey,
    });

    this.pruneDecorationEntries();
  }

  private resolveLiteral(source: string): ResolvedSwatch | null {
    const cached = this.#literalCache.get(source);
    if (cached !== undefined) {
      return cached;
    }

    const resolved = resolveSwatch(source);
    this.#literalCache.set(source, resolved);
    return resolved;
  }

  private schedule(editor: vscode.TextEditor, delay: number): void {
    if (!this.canRenderCustomDecorations(editor.document)) {
      this.clearEditor(editor);
      return;
    }

    const existing = this.#timers.get(editor);
    if (existing) {
      clearTimeout(existing);
    }

    const timer = setTimeout(() => {
      this.#timers.delete(editor);
      this.render(editor);
    }, delay);
    this.#timers.set(editor, timer);
  }

  private pruneDecorationEntries(): void {
    if (this.#decorationEntries.size <= 768) {
      return;
    }

    const activeKeys = new Set<string>();
    for (const editor of this.#visibleEditors) {
      const state = this.#editorState.get(editor);
      if (!state) {
        continue;
      }

      for (const key of state.appliedKeys) {
        activeKeys.add(key);
      }
    }

    for (const [key, entry] of this.#decorationEntries) {
      if (activeKeys.has(key)) {
        continue;
      }

      entry.decorationType.dispose();
      this.#decorationEntries.delete(key);
      if (this.#decorationEntries.size <= 768) {
        return;
      }
    }
  }
}

let controller: OklchDecorationController | undefined;

export const activate = (context: vscode.ExtensionContext): void => {
  controller = new OklchDecorationController(context);
  context.subscriptions.push(vscode.languages.registerColorProvider(SUPPORTED_DOCUMENT_SELECTOR, new OklchDocumentColorProvider(context)));
  context.subscriptions.push(registerOklchEditor(context));
  context.subscriptions.push(vscode.languages.registerHoverProvider(SUPPORTED_DOCUMENT_SELECTOR, { provideHover: provideOklchHover }));
};

export const deactivate = (): void => {
  controller?.dispose();
  controller = undefined;
};
