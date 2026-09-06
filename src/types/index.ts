import * as vscode from 'vscode';

/**
 * Everything Decipher needs to explain a piece of code.
 * Built from the active editor at the moment a command fires or a selection-change event
 * clears the debounce timer.
 */

export interface SelectionContext {
    // Selected text itself or the full document text when no selection.
    selectedText: string;

    // Range that was selected (empty for whole file requests).
    range: vscode.Range;

    // Language identifier reported by VS Code (e.g. "typescript", "python").
    languageId: string;

    // Absolute path to the file on disk
    filePath: string;

    // Lines immediately before the selection
    precedingLines: string[];

    // Lines immediately after the selection
    followingLines: string[];

    // Zero-based line number where the selection begins
    startLine: number;

    // Zero-based line number where the selection ends
    endLine: number;
}

export interface ExplainSelectionPayload {
    context: SelectionContext;
}

export interface ExplainFilePayload {
    filePath:string;
    languageId: string;
    fullText: string;
}

export interface AskQuestionPayload {
    question: string;
    context?: SelectionContext;
}

/**
 * Emitted by SelectionListener after the debounce timer fires.
 * Consumers (UI, pipeline) subscribe via the EventEmitter
 */
export interface SelectionChangedEvent {
    context: SelectionContext;

    // Timestamp (Date.now()) when the debounced event fired.
    timestamp: number;
}

export type DecipherState = "idle" | "queued" | "running" | "speaking" | "error";

export interface ExtentionState {
    pipelineState: DecipherState;
    lastContext: SelectionContext | null;
    lastQuestion: string | null;
}

export interface DecipherConfig {
    selectionDebounceMs: number;
    autoPreviewOnSelect: boolean;
    minSelectionLines: number;
}
