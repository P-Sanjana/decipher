import * as vscode from 'vscode';
import { parseLlmSettings } from '../config/parseSettings';
import { readLlmSettings } from '../config/readSettings';
import { ExplanationError } from '../llm/errors';
import { createTranscriptPanel } from '../panel/explanationPanel';
import { promptForApiKey } from '../secrets/apiKeyStore';
import { setDecipherState } from '../status/statusItem';
import { explainPayload } from './explainPayload';
import { ExplanationPayload } from './prompt';
import { shouldNotify, shouldShowFailure, summaryLine } from './present';

const TIMEOUT_MS = 60_000;
const TIMEOUT_MESSAGE = 'The model provider did not respond within 60 seconds.';

let activeController: AbortController | undefined;
let activeRun = 0;

const pipelineLog = (
    outputChannel: vscode.OutputChannel,
    provider: string,
    model: string,
    result: string,
    started: number
): void => {
    outputChannel.appendLine(
        `[pipeline] provider=${provider} model=${model} result=${result} ms=${Date.now() - started}`
    );
};

export const runExplanation = async (
    outputChannel: vscode.OutputChannel,
    secrets: vscode.SecretStorage,
    payload: ExplanationPayload
): Promise<void> => {
    if (activeController) {
        activeController.abort();
    }
    const controller = new AbortController();
    activeController = controller;
    const runId = ++activeRun;
    let cause: 'user' | 'timeout' | null = null;
    const started = Date.now();
    setDecipherState('running');

    let settingsResult = await readLlmSettings(secrets);
    if (!settingsResult.ok && settingsResult.reason === 'missing-api-key') {
        const key = await promptForApiKey(secrets, 'llm');
        if (!key) {
            if (runId === activeRun) {
                setDecipherState('idle');
            }
            return;
        }
        const config = vscode.workspace.getConfiguration('decipher');
        settingsResult = parseLlmSettings({
            model: config.get('LLM Model'),
            apiKey: key,
            maxTokens: config.get('LLM Max Tokens'),
            outputMode: config.get('Output Channel'),
        });
    }

    if (!settingsResult.ok) {
        const message = `Decipher: "${settingsResult.model ?? ''}" is not a Claude, GPT, or Gemini model.`;
        createTranscriptPanel().show({ title: 'Decipher', body: message, isError: true });
        vscode.window.showWarningMessage(message);
        if (runId === activeRun) {
            setDecipherState('error', message);
        }
        return;
    }

    const settings = settingsResult.settings;
    const timeout = setTimeout(() => {
        cause = 'timeout';
        controller.abort();
    }, TIMEOUT_MS);

    const isCurrent = (): boolean => {
        return runId === activeRun;
    };

    try {
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Decipher is explaining…',
            cancellable: true,
        }, async (_progress, token) => {
            const cancel = token.onCancellationRequested(() => {
                cause = 'user';
                controller.abort();
            });
            try {
                const result = await explainPayload({
                    settings,
                    payload,
                    signal: controller.signal,
                });
                createTranscriptPanel().show({
                    title: result.title,
                    body: result.text,
                    isError: false,
                });
                if (isCurrent()) {
                    setDecipherState('idle');
                }
                if (shouldNotify(settings.outputMode)) {
                    vscode.window.showInformationMessage(`Decipher: ${summaryLine(result.text)}`);
                }
                pipelineLog(outputChannel, settings.provider, settings.model, 'ok', started);
            } finally {
                cancel.dispose();
            }
        });
    } catch (error) {
        const explanation = error instanceof ExplanationError
            ? error
            : new ExplanationError('network', 'Decipher could not reach the model provider.');
        pipelineLog(outputChannel, settings.provider, settings.model, explanation.kind, started);
        if (!shouldShowFailure(explanation.kind, cause)) {
            if (isCurrent()) {
                setDecipherState('idle');
            }
            return;
        }
        const message = cause === 'timeout' ? TIMEOUT_MESSAGE : explanation.message;
        createTranscriptPanel().show({ title: 'Decipher', body: message, isError: true });
        vscode.window.showWarningMessage(`Decipher: ${message}`);
        if (isCurrent()) {
            setDecipherState('error', message);
        }
    } finally {
        clearTimeout(timeout);
        if (activeController === controller) {
            activeController = undefined;
        }
    }
};
