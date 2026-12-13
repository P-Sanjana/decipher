import * as vscode from 'vscode';
import { runExplanation } from '../pipeline/runExplanation';
import { buildSelectionContext } from '../utils/selectionContext';
import { AskQuestionPayload } from '../types';

/**
 * Opens a VS Code QuickInput so the user can type a natural-language question.
 * If code is selected when the question is submitted, that code is attached as context.
 * A selection made after the box opens is included. The question is logged and will be
 * sent to the pipeline for processing.
 * @param outputChannel to send the payload to
 * @returns Promise that resolves when the payload is sent
 */

const readSelectionContext = (): AskQuestionPayload['context'] => {
    const editor = vscode.window.activeTextEditor;
    return editor ? buildSelectionContext(editor) ?? undefined : undefined;
};

const placeholderFor = (context: AskQuestionPayload['context']): string => {
    return context
        ? `Ask about lines ${context.startLine + 1}-${context.endLine + 1}, or anything about this codebase`
        : 'Ask anything about this codebase';
};

export const askQuestionCommand = async (
    outputChannel: vscode.OutputChannel,
    secrets: vscode.SecretStorage
): Promise<void> => {
    let context = readSelectionContext();

    const voiceButton: vscode.QuickInputButton = {
        iconPath: new vscode.ThemeIcon('mic'),
        tooltip: 'Ask with voice'
    };
    const input = vscode.window.createInputBox();
    input.prompt = 'Decipher - Ask a question';
    input.placeholder = placeholderFor(context);
    input.ignoreFocusOut = true;
    input.buttons = [voiceButton];

    const selectionSub = vscode.window.onDidChangeTextEditorSelection(() => {
        context = readSelectionContext();
        input.placeholder = placeholderFor(context);
    });

    const question = await new Promise<string | undefined>((resolve) => {
        let settled = false;
        const finish = (value: string | undefined): void => {
            if (settled) {
                return;
            }
            settled = true;
            selectionSub.dispose();
            input.dispose();
            resolve(value);
        };
        input.onDidTriggerButton(() => {
            vscode.window.showInformationMessage(
                'Decipher: Voice questions are not available yet.'
            );
        });
        input.onDidAccept(() => {
            const value = input.value.trim();
            if (!value) {
                input.validationMessage = 'Please enter a question';
                return;
            }
            if (value.length < 4) {
                input.validationMessage = 'Question is too short - try to be a bit more specific';
                return;
            }
            context = readSelectionContext();
            finish(value);
        });
        input.onDidHide(() => finish(undefined));
        input.show();
    });
    if (!question) {
        return;
    }
    await submitQuestion(outputChannel, secrets, question, context);
};

export const submitQuestion = async (
    outputChannel: vscode.OutputChannel,
    secrets: vscode.SecretStorage,
    question: string,
    context?: AskQuestionPayload['context']
): Promise<void> => {
    const trimmed = question.trim();
    if (trimmed.length < 4) {
        vscode.window.showWarningMessage(
            'Decipher: Question is too short - try to be a bit more specific'
        );
        return;
    }
    const payload: AskQuestionPayload = {
        question: trimmed,
        context
    };
    outputChannel.appendLine(`[askQuestion] "${payload.question}"`);
    if (context) {
        outputChannel.appendLine(
            `with context: Language: ${context.languageId}, Range: ${context.startLine + 1} - ${context.endLine + 1}`
        );
    }
    await runExplanation(outputChannel, secrets, payload);
};