import * as vscode from 'vscode';
import {
    ApiKeySlot,
    LLM_SECRET_KEY,
    STT_SECRET_KEY,
    TTS_SECRET_KEY,
    normalizeApiKey,
} from './apiKeyPolicy';

interface SlotSpec {
    secretKey: string;
    title: string;
    prompt: string;
    saved: string;
    removed: string;
}

const SAVE_FAILED = 'Decipher: Could not save the API key to the credential store.';

const SLOTS: Record<ApiKeySlot, SlotSpec> = {
    llm: {
        secretKey: LLM_SECRET_KEY,
        title: 'Decipher: Set LLM API Key',
        prompt: 'Key for the company that hosts the selected model. Decipher stores it in the operating system credential store.',
        saved: 'Decipher: LLM API key saved.',
        removed: 'Decipher: LLM API key removed.',
    },
    stt: {
        secretKey: STT_SECRET_KEY,
        title: 'Decipher: Set Speech-to-Text API Key',
        prompt: 'Key for the company that hosts the selected speech-to-text model. Decipher stores it in the operating system credential store.',
        saved: 'Decipher: Speech-to-text API key saved.',
        removed: 'Decipher: Speech-to-text API key removed.',
    },
    tts: {
        secretKey: TTS_SECRET_KEY,
        title: 'Decipher: Set Text-to-Speech API Key',
        prompt: 'Key for the company that hosts the selected text-to-speech model. Decipher stores it in the operating system credential store.',
        saved: 'Decipher: Text-to-speech API key saved.',
        removed: 'Decipher: Text-to-speech API key removed.',
    },
};

export const promptForApiKey = async (
    secrets: vscode.SecretStorage,
    slot: ApiKeySlot
): Promise<string | undefined> => {
    const spec = SLOTS[slot];
    const value = await vscode.window.showInputBox({
        title: spec.title,
        prompt: spec.prompt,
        password: true,
        ignoreFocusOut: true,
    });
    if (value === undefined) {
        return undefined;
    }
    const normalized = normalizeApiKey(value);
    try {
        if (!normalized) {
            await secrets.delete(spec.secretKey);
            vscode.window.showInformationMessage(spec.removed);
            return undefined;
        }
        await secrets.store(spec.secretKey, normalized);
        vscode.window.showInformationMessage(spec.saved);
        return normalized;
    } catch {
        vscode.window.showWarningMessage(SAVE_FAILED);
        return undefined;
    }
};
