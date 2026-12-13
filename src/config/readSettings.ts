import * as vscode from 'vscode';
import { LLM_SECRET_KEY } from '../secrets/apiKeyPolicy';
import { SettingsResult, parseLlmSettings } from './parseSettings';

export const readLlmSettings = async (secrets: vscode.SecretStorage): Promise<SettingsResult> => {
    const config = vscode.workspace.getConfiguration('decipher');
    const apiKey = await secrets.get(LLM_SECRET_KEY);
    return parseLlmSettings({
        model: config.get('LLM Model'),
        apiKey: apiKey ?? '',
        maxTokens: config.get('LLM Max Tokens'),
        outputMode: config.get('Output Channel'),
    });
};
