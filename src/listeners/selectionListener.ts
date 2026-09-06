import * as vscode from 'vscode';
import { EventEmitter } from 'events';
import { buildSelectionContext, selectionMeetsMinLines } from '../utils/selectionContext';
import { getConfig } from '../utils/config';
import { SelectionChangedEvent } from '../types';

/**
 * Watched VS Code's onDidChangeTexEditorSelection and emits a debounced 'selectionChanged' event
 * when a meaningful selection settles.
 * "Meaningful" means:
 * - The selections is not empty
 * - It spans at least `minSelectionLines` lines (from config)
 * - It hasn't changed again within `selectionDebounceMs` (from config)
 * 
 * Status bar items shows line count while selecting.
 * It previews tooltip and triggers voice pipeline if opted-in.
 */

export class SelectionListener extends EventEmitter implements vscode.Disposable {
    private readonly _disposables: vscode.Disposable[] = [];
    private _debounceTimer: ReturnType<typeof setTimeout> | null = null;
    private _lastEventText = ""; // deduplicate identical selections

    constructor(private readonly outputChannel: vscode.OutputChannel) {
        super();
        const sub = vscode.window.onDidChangeTextEditorSelection(
            this._onSelectionChange,
            this
        );
        this._disposables.push(sub);
    }

    private _onSelectionChange = (
        event: vscode.TextEditorSelectionChangeEvent
    ): void => {
        // Clears any pending debounce, selection is still moving
        if (this._debounceTimer !== null) {
            clearTimeout(this._debounceTimer);
            this._debounceTimer = null;
        }
        const editor = event.textEditor;
        const selection = editor.selection;
        const config = getConfig();

        // Ignore empty selections like cursor placements, not a code selection etc.
        if (selection.isEmpty) {
            return;
        }

        // Ignore selections that don't meet the line-count threshold.
        if (!selectionMeetsMinLines(selection, config.minSelectionLines)) {
            return;
        }

        // Debounce - wait for selection to settle before doing any real work.
        this._debounceTimer = setTimeout(() => {
            this._debounceTimer = null;
            this._handleSettledSelection(editor);
        }, config.selectionDebounceMs);
    };

    private _handleSettledSelection = (editor: vscode.TextEditor): void => {
        const context = buildSelectionContext(editor);
        if (!context) {
            return;
        }

        // Skip if the selection text hasn't actually changed (e.g. cursor nudge that keeps the 
        // same highlighted region).
        const eventKey = [context.filePath, context.startLine, context.endLine, context.selectedText].join(':');
        if (eventKey === this._lastEventText) {
            return;
        }
        this._lastEventText = eventKey;

        const event: SelectionChangedEvent = {
            context,
            timestamp: Date.now()
        };
        this.outputChannel.appendLine(
            `[selectionListener] settled, LanguageId: ${context.languageId}, Range: ${context.startLine + 1} - 
            ${context.endLine + 1}, Length: ${context.selectedText.length} chars`
        );
        this.emit('selectionChanged', event);
    };

    dispose(): void {
        if (this._debounceTimer !== null) {
            clearTimeout(this._debounceTimer);
        }
        this._disposables.forEach((d) => d.dispose());
        this.removeAllListeners();
    }
}