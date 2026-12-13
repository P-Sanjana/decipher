import { LlmProvider, LlmSettings } from '../config/parseSettings';
import { ExplanationError } from './errors';

export interface ChatRequest {
    settings: LlmSettings;
    system: string;
    user: string;
    signal: AbortSignal;
}

export interface ChatResult {
    text: string;
}

export interface ProviderHttpRequest {
    url: string;
    headers: Record<string, string>;
    body: string;
}

const AUTH_MESSAGE = 'The API key was rejected. Check the key for this model\'s provider.';
const RATE_LIMIT_MESSAGE = 'The model provider rate-limited the request.';
const UNREADABLE_MESSAGE = 'The model provider returned an unreadable response.';
const EMPTY_MESSAGE = 'The model returned an empty explanation.';

const SECRET_MARKERS = ['sk-', 'sk-ant-', 'AIza', 'Bearer ', 'x-api-key'];

export const buildProviderRequest = (request: ChatRequest): ProviderHttpRequest => {
    const { settings, system, user } = request;
    if (settings.provider === 'anthropic') {
        return {
            url: 'https://api.anthropic.com/v1/messages',
            headers: {
                'x-api-key': settings.apiKey,
                'anthropic-version': '2023-06-01',
                'content-type': 'application/json',
            },
            body: JSON.stringify({
                model: settings.model,
                max_tokens: settings.maxTokens,
                system,
                messages: [{ role: 'user', content: user }],
            }),
        };
    }
    if (settings.provider === 'openai') {
        return {
            url: 'https://api.openai.com/v1/chat/completions',
            headers: {
                Authorization: `Bearer ${settings.apiKey}`,
                'content-type': 'application/json',
            },
            body: JSON.stringify({
                model: settings.model,
                max_completion_tokens: settings.maxTokens,
                messages: [
                    { role: 'system', content: system },
                    { role: 'user', content: user },
                ],
            }),
        };
    }
    return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`,
        headers: {
            'x-goog-api-key': settings.apiKey,
            'content-type': 'application/json',
        },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ parts: [{ text: user }] }],
            generationConfig: { maxOutputTokens: settings.maxTokens },
        }),
    };
};

const readText = (provider: LlmProvider, payload: unknown): string => {
    if (provider === 'anthropic') {
        const content = (payload as { content?: Array<{ type?: string; text?: string }> }).content ?? [];
        return content.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('');
    }
    if (provider === 'openai') {
        const content = (payload as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content;
        return typeof content === 'string' ? content : '';
    }
    const parts = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })
        .candidates?.[0]?.content?.parts ?? [];
    return parts.map((part) => part.text ?? '').join('');
};

const providerMessage = (payload: unknown): string | undefined => {
    if (!payload || typeof payload !== 'object') {
        return undefined;
    }
    const record = payload as { error?: { message?: unknown }; message?: unknown };
    const message = record.error?.message ?? record.message;
    return typeof message === 'string' ? message : undefined;
};

const isSafeMessage = (message: string): boolean => {
    return message.length > 0 && message.length <= 200 && SECRET_MARKERS.every((marker) => !message.includes(marker));
};

export const parseProviderResponse = (provider: LlmProvider, status: number, body: string): ChatResult => {
    if (status === 401 || status === 403) {
        throw new ExplanationError('auth', AUTH_MESSAGE);
    }
    if (status === 429) {
        throw new ExplanationError('http', RATE_LIMIT_MESSAGE);
    }
    let payload: unknown;
    try {
        payload = JSON.parse(body);
    } catch {
        if (status >= 200 && status < 300) {
            throw new ExplanationError('http', UNREADABLE_MESSAGE);
        }
        throw new ExplanationError('http', `The model provider returned HTTP ${status}.`);
    }
    if (status < 200 || status >= 300) {
        const detail = providerMessage(payload);
        const base = `The model provider returned HTTP ${status}.`;
        const message = detail && isSafeMessage(detail) ? `${base} ${detail}` : base;
        throw new ExplanationError('http', message);
    }
    const text = readText(provider, payload).trim();
    if (text.length === 0) {
        throw new ExplanationError('empty', EMPTY_MESSAGE);
    }
    return { text };
};
