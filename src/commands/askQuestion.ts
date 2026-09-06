import * as vscode from 'vscode';
import { buildSelectionContext } from '../utils/selectionContext';
import { AskQuestionPayload } from '../types';

/**
 * Opens a VS Code QuickInput so the user can type a natural-language question.
 * If the code is selected, that code is attached as context so the answer can reference specific
 * lines. It captures the input, logs the payload and will pipe the question + context
 * to the pipeline for processing.
 * @param outputChannel to send the payload to
 * @returns Promise that resolves when the payload is sent
 */

export const askQuestionCommand = async (outputChannel: vscode.OutputChannel): Promise<void> => {
    const editor = vscode.window.activeTextEditor;
    const context = editor ? buildSelectionContext(editor) ?? undefined : undefined;

    const placeholder = context ? `Ask about lines ${context.startLine + 1} - ${context.endLine + 1}
    or anything about this codebase` : "Ask anything about thsi codebase";

    const question = await vscode.window.showInputBox({
        prompt: "Decipher - Ask a question",
        placeHolder: placeholder,
        ignoreFocusOut: true,
        validateInput: (value) => {
            value = value.trim();
            if (!value) {
                return "Please enter a question";
            }
            if (value.length < 4) {
                return "Question is too short - try to be a bit more specific";
            }
            return null;
        },
    });
    if (!question) {
        // User cancelled
        return;
    }
    const payload: AskQuestionPayload = {
        question: question.trim(),
        context
    };
    outputChannel.appendLine(`[askQuestion] "${payload.question}"`);
    if (context) {
        outputChannel.appendLine(
            `with context: Languagae: ${context.languageId}, Range: ${context.startLine + 1} - ${context.endLine + 1}`
        );
    }
    // TODO: send the payload to pipeline
    vscode.window.showInformationMessage(
        `Decipher: Got it - answering "${payload.question.slice(0, 60)}${payload.question.length > 60 ? '...' : ''}"`
    );
};