export type OutputMode = 'panel' | 'notification' | 'both';

export type LlmProvider = 'anthropic' | 'openai' | 'google';

export interface LlmSettings {
    model: string;
    apiKey: string;
    maxTokens: number;
    outputMode: OutputMode;
    provider: LlmProvider;
}

export type SettingsResult =
    | { ok: true; settings: LlmSettings }
    | { ok: false; reason: 'missing-api-key' | 'unknown-provider'; model?: string };

export interface RawLlmSettings {
    model: unknown;
    apiKey: unknown;
    maxTokens: unknown;
    outputMode: unknown;
}

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const DEFAULT_MAX_TOKENS = 1024;
const MIN_MAX_TOKENS = 256;
const MAX_MAX_TOKENS = 4096;

const OUTPUT_MODES: readonly OutputMode[] = ['panel', 'notification', 'both'];

const isOutputMode = (value: string): value is OutputMode => {
    return OUTPUT_MODES.includes(value as OutputMode);
};

const providerForModel = (model: string): LlmProvider | undefined => {
    if (model.startsWith('claude')) {
        return 'anthropic';
    }
    if (model.startsWith('gpt-')) {
        return 'openai';
    }
    if (model.startsWith('gemini-')) {
        return 'google';
    }
    return undefined;
};

const clampMaxTokens = (value: unknown): number => {
    const numeric = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_MAX_TOKENS;
    return Math.min(MAX_MAX_TOKENS, Math.max(MIN_MAX_TOKENS, numeric));
};

export const parseLlmSettings = (raw: RawLlmSettings): SettingsResult => {
    const model = typeof raw.model === 'string' ? raw.model.trim() : '';
    const resolvedModel = model.length > 0 ? model : DEFAULT_MODEL;
    const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
    if (apiKey.length === 0) {
        return { ok: false, reason: 'missing-api-key' };
    }
    const provider = providerForModel(resolvedModel);
    if (!provider) {
        return { ok: false, reason: 'unknown-provider', model: resolvedModel };
    }
    const outputMode = typeof raw.outputMode === 'string' && isOutputMode(raw.outputMode)
        ? raw.outputMode
        : 'panel';
    return {
        ok: true,
        settings: {
            model: resolvedModel,
            apiKey,
            maxTokens: clampMaxTokens(raw.maxTokens),
            outputMode,
            provider,
        },
    };
};
