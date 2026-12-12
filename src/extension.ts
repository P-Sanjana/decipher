/**
 * Decipher's entry point
 * 1. Creates the shared OutputChannel used for debug logging across the extension.
 * 2. Registers the three commands.
 * 3. Pushes every Disposable into context.subscriptions so VS Code can tear them down cleanly
 * on extension deactivation.
 */

import * as vscode from 'vscode';
import { explainSelectionCommand } from './commands/explainSelection';
import { explainFileCommand } from './commands/explainFile';
import { askQuestionCommand } from './commands/askQuestion';

export const activate = (context: vscode.ExtensionContext): void => {
    const outputChannel = vscode.window.createOutputChannel('Decipher');

    context.subscriptions.push(
        outputChannel,
        vscode.commands.registerCommand('decipher.explainSelection', () =>
            explainSelectionCommand(outputChannel)
        ),
        vscode.commands.registerCommand('decipher.explainFile', () =>
            explainFileCommand(outputChannel)
        ),
        vscode.commands.registerCommand('decipher.askQuestion', () =>
            askQuestionCommand(outputChannel)
        )
    );
};

export const deactivate = (): void => {};
