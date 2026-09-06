import * as vscode from 'vscode';
import { SelectionContext } from '../types';

const CONTEXT_LINES = 20; // surrounding code lines to capture

/**
 * Builds SelectionContext from the currently active editor and its primary selection.
 * Returns null if there is no active editor or the document doesn't exists.
 * @param editor 
 * @returns The SelectionContext or null
 */
export const buildSelectionContext = (editor: vscode.TextEditor): SelectionContext | null  => {
    const document = editor.document;
    const selection = editor.selection;

    const filePath = document.uri.fsPath;
    if (!filePath) {
        return null;
    }

    const range = selection.isEmpty ? new vscode.Range(0, 0, document.lineCount - 1, 0)
                  : new vscode.Range(selection.start, selection.end);
    const selectedText = document.getText(range);
    if (!selectedText.trim()) {
        return null;
    }

    const startLine = range.start.line;
    const endLine = range.end.line;

    const precedingStart = Math.max(0, startLine - CONTEXT_LINES);
    const precedingLines: string[] = [];
    for (let i = precedingStart; i < startLine; i++) {
        precedingLines.push(document.lineAt(i).text);
    }

    const followingEnd = Math.min(document.lineCount - 1, endLine + CONTEXT_LINES);
    const followingLines: string[] = [];
    for (let i = endLine + 1; i <= followingEnd; i++) {
        followingLines.push(document.lineAt(i).text);
    }

    return {
        selectedText,
        range,
        languageId: document.languageId,
        filePath,
        precedingLines,
        followingLines,
        startLine,
        endLine
    };
};

/**
 * Returns true when the selection spans at least `minLines` full lines.
 * @param selection
 * @param minLines
 * @returns true if the selected lines are at least `minLines` otherwise false.
 */
export const selectionMeetsMinLines = (
    selection: vscode.Selection,
    minLines: number
): boolean => {
    return selection.end.line - selection.start.line + 1 >= minLines;
};