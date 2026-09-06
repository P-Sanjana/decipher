import * as vscode from 'vscode';
import { buildSelectionContext } from '../utils/selectionContext';
import { ExplainSelectionPayload } from '../types';

/**
 * Fires when the user explicitly asks the Decipher to explain the highlighted code.
 * Validates the selection, logs the payload and sends it to the pipeline for processing.
 * @param outputChannel to send the payload to
 * @returns Promise that resolves when the payload is sent
 */
export const explainSelectionCommand = async (outputChannel: vscode.OutputChannel): Promise<void> => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage(
            "Decipher: Open a file and select some code first."
        );
        return;
    }
    if (editor.selection.isEmpty) {
        vscode.window.showWarningMessage(
            "Decipher: Select a function, class or block fo code to explain."
        );
        return;
    }

    const context = buildSelectionContext(editor);
    if (!context) {
        vscode.window.showWarningMessage(
            "Decipher: Nothing to explain, the selection appears to be empty."
        );
        return;
    }
    const payload: ExplainSelectionPayload = { context };
    outputChannel.appendLine(
        `[explainSelection] Language: ${context.languageId}, Range: ${context.startLine + 1}-
        ${context.endLine+ 1}, Length: ${context.selectedText.length} chars`
    );
    outputChannel.appendLine(JSON.stringify(payload, replacer, 2));

    // TODO: send the paylaod to pipeline

    vscode.window.showInformationMessage(`Decipher: Queued explanation for ${context.startLine + 1}-
        ${context.endLine + 1}.`);
};

/**
 * Strip vscode.Range from JSON, so it serialises cleanly for debug output.
 * @param, _key (not used)
 * @param value in the payload
 * @returns value in the payload, if value is a vscode.Range, it formats it as a string.
 */

const replacer = (_key: string, value: unknown): unknown => {
    if (value instanceof vscode.Range) {
        return `Range(${value.start.line}:${value.start.character} -> ${value.end.line}:${value.end.character})`;
    }
    return value;
};
