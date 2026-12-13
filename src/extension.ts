/**
 * Decipher's entry point.
 * Registers commands, the transcript panel, and the status bar item.
 */

import * as vscode from 'vscode';
import { explainSelectionCommand } from './commands/explainSelection';
import { explainFileCommand } from './commands/explainFile';
import { askQuestionCommand } from './commands/askQuestion';
import { createTranscriptPanel } from './panel/explanationPanel';
import { promptForApiKey } from './secrets/apiKeyStore';
import { createDecipherStatus } from './status/statusItem';

export const activate = (context: vscode.ExtensionContext): void => {
    const outputChannel = vscode.window.createOutputChannel('Decipher');
    const transcript = createTranscriptPanel();
    const status = createDecipherStatus();
    const secrets = context.secrets;

    context.subscriptions.push(
        outputChannel,
        transcript,
        status,
        vscode.commands.registerCommand('decipher.explainSelection', () =>
            explainSelectionCommand(outputChannel, secrets)
        ),
        vscode.commands.registerCommand('decipher.explainFile', () =>
            explainFileCommand(outputChannel, secrets)
        ),
        vscode.commands.registerCommand('decipher.askQuestion', () =>
            askQuestionCommand(outputChannel, secrets)
        ),
        vscode.commands.registerCommand('decipher.showTranscript', () => {
            transcript.reveal();
        }),
        vscode.commands.registerCommand('decipher.setLlmApiKey', () =>
            promptForApiKey(secrets, 'llm')
        ),
        vscode.commands.registerCommand('decipher.setSttApiKey', () =>
            promptForApiKey(secrets, 'stt')
        ),
        vscode.commands.registerCommand('decipher.setTtsApiKey', () =>
            promptForApiKey(secrets, 'tts')
        )
    );
};

export const deactivate = (): void => {};
