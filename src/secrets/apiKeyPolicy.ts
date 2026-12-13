export const LLM_SECRET_KEY = 'decipher.llmApiKey';
export const STT_SECRET_KEY = 'decipher.sttApiKey';
export const TTS_SECRET_KEY = 'decipher.ttsApiKey';

export type ApiKeySlot = 'llm' | 'stt' | 'tts';

export const normalizeApiKey = (value: string | undefined): string | undefined => {
    if (typeof value !== 'string') {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
};
