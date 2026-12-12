import * as path from 'path';
import * as vscode from 'vscode';
import { ExplainFilePayload } from '../types';

/**
 * Explains the entire active file at a high level - architecture, purpose, key imports and
 * relationships to the rest of the codebase.
 * Validates the state, logs the paylaod and sends it to the pipeline for processing.
 */

export const explainFileCommand = async (
    outputChannel: vscode.OutputChannel
): Promise<void> => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage(
            "Decipher: Open a file to explain it."
        );
        return;
    }

    const document = editor.document;
    const filePath = document.uri.fsPath;
    if (document.isUntitled || document.uri.scheme !== 'file') {
        vscode.window.showWarningMessage(
            "Decipher: No file exists on disk with given file path. Save the file to disk before explaining it."
        );
        return;
    }

    const fullText = document.getText();
    if (!fullText.trim()) {
        vscode.window.showWarningMessage(
            "Decipher: Nothing to explain, the file appears to be empty."
        );
        return;
    }
    const payload: ExplainFilePayload = {
        filePath,
        languageId: document.languageId,
        fullText
    };
    outputChannel.appendLine(
        `[explainFile] LanguageId: ${document.languageId}, filePath: ${filePath}, 
        length: ${fullText.length} chars.`
    );
    outputChannel.appendLine(
        JSON.stringify({...payload, fullText: `<${fullText.length} chars>`}, null, 2)
    );

    // TODO: send the paylaod to pipeline
    vscode.window.showInformationMessage(
        `Decipher: Queued Explanation for ${path.basename(filePath)}.`
    );
};