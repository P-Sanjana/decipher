import * as assert from 'assert';
import * as path from 'path';
import { LlmSettings, parseLlmSettings } from '../config/parseSettings';
import { ExplanationError } from '../llm/errors';
import { ChatRequest, buildProviderRequest, parseProviderResponse } from '../llm/providerRequest';
import { AskQuestionPayload, ExplainFilePayload, ExplainSelectionPayload } from '../types';
import { transcriptHtml } from '../panel/transcriptHtml';
import { completeChat } from '../llm/client';
import { explainPayload } from '../pipeline/explainPayload';
import { INPUT_CHAR_LIMIT, SYSTEM_PROMPT, buildUserPrompt } from '../pipeline/prompt';
import { shouldNotify, shouldShowFailure, summaryLine } from '../pipeline/present';
import { normalizeApiKey } from '../secrets/apiKeyPolicy';

const chatRequest = (settings: LlmSettings): ChatRequest => {
    return {
        settings,
        system: 'Be brief.',
        user: 'Explain this.',
        signal: new AbortController().signal,
    };
};

suite('parseLlmSettings', () => {
    test('maps a Claude model to Anthropic and fills defaults', () => {
        const result = parseLlmSettings({
            model: 'claude-sonnet-5-5',
            apiKey: 'sk-ant-test',
            maxTokens: undefined,
            outputMode: undefined,
        });
        assert.deepStrictEqual(result, {
            ok: true,
            settings: {
                model: 'claude-sonnet-5-5',
                apiKey: 'sk-ant-test',
                maxTokens: 1024,
                outputMode: 'panel',
                provider: 'anthropic',
            },
        });
    });

    test('maps gpt- and gemini- prefixes', () => {
        const gpt = parseLlmSettings({
            model: 'gpt-5.5',
            apiKey: 'sk-test',
            maxTokens: 512,
            outputMode: 'both',
        });
        const gemini = parseLlmSettings({
            model: 'gemini-4-neon',
            apiKey: 'ai-test',
            maxTokens: 512,
            outputMode: 'notification',
        });
        assert.strictEqual(gpt.ok && gpt.settings.provider, 'openai');
        assert.strictEqual(gemini.ok && gemini.settings.provider, 'google');
        assert.strictEqual(gpt.ok && gpt.settings.outputMode, 'both');
    });

    test('rejects a blank key and an unknown prefix', () => {
        const blank = parseLlmSettings({
            model: 'claude-sonnet-5-5',
            apiKey: '  ',
            maxTokens: 1024,
            outputMode: 'panel',
        });
        const unknown = parseLlmSettings({
            model: 'llama-local',
            apiKey: 'x',
            maxTokens: 1024,
            outputMode: 'panel',
        });
        assert.deepStrictEqual(blank, { ok: false, reason: 'missing-api-key' });
        assert.deepStrictEqual(unknown, {
            ok: false,
            reason: 'unknown-provider',
            model: 'llama-local',
        });
    });

    test('clamps max tokens and falls back when the model is empty', () => {
        const low = parseLlmSettings({
            model: '',
            apiKey: 'sk-ant-test',
            maxTokens: 10,
            outputMode: 'nope',
        });
        assert.strictEqual(low.ok && low.settings.model, 'claude-sonnet-5-5');
        assert.strictEqual(low.ok && low.settings.maxTokens, 256);
        assert.strictEqual(low.ok && low.settings.outputMode, 'panel');
        const high = parseLlmSettings({
            model: 'gpt-5.5',
            apiKey: 'sk-test',
            maxTokens: 99999,
            outputMode: 'panel',
        });
        assert.strictEqual(high.ok && high.settings.maxTokens, 4096);
    });
});

suite('apiKeyPolicy', () => {
    test('trims a key and treats blank input as absent', () => {
        assert.strictEqual(normalizeApiKey('  sk-ant-x  '), 'sk-ant-x');
        assert.strictEqual(normalizeApiKey('   '), undefined);
        assert.strictEqual(normalizeApiKey(undefined), undefined);
    });
});

suite('providerRequest', () => {
    const anthropicSettings: LlmSettings = {
        model: 'claude-sonnet-5-5',
        apiKey: 'secret-key',
        maxTokens: 256,
        outputMode: 'panel',
        provider: 'anthropic',
    };

    test('builds an Anthropic messages request', () => {
        const http = buildProviderRequest(chatRequest(anthropicSettings));
        const body = JSON.parse(http.body) as {
            model: string;
            max_tokens: number;
            system: string;
            messages: Array<{ role: string; content: string }>;
        };
        assert.strictEqual(http.url, 'https://api.anthropic.com/v1/messages');
        assert.strictEqual(http.headers['x-api-key'], 'secret-key');
        assert.strictEqual(http.headers['anthropic-version'], '2023-06-01');
        assert.strictEqual(http.headers['content-type'], 'application/json');
        assert.strictEqual(body.model, 'claude-sonnet-5-5');
        assert.strictEqual(body.max_tokens, 256);
        assert.strictEqual(body.system, 'Be brief.');
        assert.deepStrictEqual(body.messages, [{ role: 'user', content: 'Explain this.' }]);
    });

    test('builds an OpenAI chat request without max_tokens', () => {
        const http = buildProviderRequest(chatRequest({
            ...anthropicSettings,
            model: 'gpt-5.5',
            provider: 'openai',
        }));
        const body = JSON.parse(http.body) as {
            model: string;
            max_completion_tokens: number;
            max_tokens?: number;
            messages: Array<{ role: string; content: string }>;
        };
        assert.strictEqual(http.url, 'https://api.openai.com/v1/chat/completions');
        assert.strictEqual(http.headers.Authorization, 'Bearer secret-key');
        assert.strictEqual(body.model, 'gpt-5.5');
        assert.strictEqual(body.max_completion_tokens, 256);
        assert.strictEqual(body.max_tokens, undefined);
        assert.deepStrictEqual(body.messages, [
            { role: 'system', content: 'Be brief.' },
            { role: 'user', content: 'Explain this.' },
        ]);
    });

    test('builds a Gemini request and keeps the key out of the URL', () => {
        const http = buildProviderRequest(chatRequest({
            ...anthropicSettings,
            model: 'gemini-4-neon',
            provider: 'google',
        }));
        const body = JSON.parse(http.body) as {
            systemInstruction: { parts: Array<{ text: string }> };
            contents: Array<{ parts: Array<{ text: string }> }>;
            generationConfig: { maxOutputTokens: number };
        };
        assert.strictEqual(
            http.url,
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent'
        );
        assert.strictEqual(http.url.includes('secret-key'), false);
        assert.strictEqual(http.headers['x-goog-api-key'], 'secret-key');
        assert.strictEqual(body.systemInstruction.parts[0].text, 'Be brief.');
        assert.strictEqual(body.contents[0].parts[0].text, 'Explain this.');
        assert.strictEqual(body.generationConfig.maxOutputTokens, 256);
    });

    test('reads text from each provider success shape', () => {
        assert.strictEqual(
            parseProviderResponse('anthropic', 200, JSON.stringify({
                content: [{ type: 'text', text: 'Hello' }, { type: 'tool', text: 'nope' }, { type: 'text', text: ' there' }],
            })).text,
            'Hello there'
        );
        assert.strictEqual(
            parseProviderResponse('openai', 200, JSON.stringify({
                choices: [{ message: { content: 'Hi' } }],
            })).text,
            'Hi'
        );
        assert.strictEqual(
            parseProviderResponse('google', 200, JSON.stringify({
                candidates: [{ content: { parts: [{ text: 'A' }, { text: 'B' }] } }],
            })).text,
            'AB'
        );
    });

    test('hides auth bodies and credential-like error text', () => {
        assert.throws(
            () => parseProviderResponse('anthropic', 401, JSON.stringify({ error: { message: 'sk-ant-secret' } })),
            (error: unknown) => {
                if (!(error instanceof ExplanationError)) {
                    return false;
                }
                assert.strictEqual(error.kind, 'auth');
                assert.strictEqual(error.message, 'The API key was rejected. Check the key for this model\'s provider.');
                assert.strictEqual(error.message.includes('sk-ant-'), false);
                return true;
            }
        );
        assert.throws(
            () => parseProviderResponse('openai', 500, JSON.stringify({ error: { message: 'sk-ant-secret' } })),
            (error: unknown) => {
                if (!(error instanceof ExplanationError)) {
                    return false;
                }
                assert.strictEqual(error.kind, 'http');
                assert.strictEqual(error.message.includes('sk-ant-'), false);
                assert.strictEqual(error.message.includes('HTTP 500'), true);
                return true;
            }
        );
    });

    test('maps rate limits, provider messages, empty text, and bad JSON', () => {
        assert.throws(
            () => parseProviderResponse('openai', 429, '{}'),
            (error: unknown) => error instanceof ExplanationError
                && error.kind === 'http'
                && error.message === 'The model provider rate-limited the request.'
        );
        assert.throws(
            () => parseProviderResponse('google', 500, JSON.stringify({ error: { message: 'overloaded' } })),
            (error: unknown) => {
                if (!(error instanceof ExplanationError)) {
                    return false;
                }
                return error.message.includes('HTTP 500') && error.message.includes('overloaded');
            }
        );
        assert.throws(
            () => parseProviderResponse('openai', 200, JSON.stringify({ choices: [{ message: { content: '   ' } }] })),
            (error: unknown) => error instanceof ExplanationError && error.kind === 'empty'
        );
        assert.throws(
            () => parseProviderResponse('google', 200, 'not-json'),
            (error: unknown) => {
                if (!(error instanceof ExplanationError)) {
                    return false;
                }
                return error.kind === 'http'
                    && error.message === 'The model provider returned an unreadable response.';
            }
        );
    });
});

const selectionPayload = (): ExplainSelectionPayload => {
    return {
        context: {
            selectedText: 'const n = 1;',
            range: undefined as never,
            languageId: 'typescript',
            filePath: 'C:\\repo\\src\\app.ts',
            precedingLines: ['function run() {'],
            followingLines: [],
            startLine: 11,
            endLine: 12,
        },
    };
};

suite('prompt', () => {
    test('explains a selection with 1-based lines and skips empty following context', () => {
        const prompt = buildUserPrompt(selectionPayload());
        assert.strictEqual(prompt.title, 'Lines 12-13');
        assert.strictEqual(prompt.user.includes('File: C:\\repo\\src\\app.ts'), true);
        assert.strictEqual(prompt.user.includes('Language: typescript'), true);
        assert.strictEqual(prompt.user.includes('Lines: 12-13'), true);
        assert.strictEqual(prompt.user.includes('Preceding:'), true);
        assert.strictEqual(prompt.user.includes('Selected:'), true);
        assert.strictEqual(prompt.user.includes('const n = 1;'), true);
        assert.strictEqual(prompt.user.includes('Explain the selected code.'), true);
        assert.strictEqual(prompt.user.includes('Following:'), false);
    });

    test('truncates a file prompt and titles it with the basename', () => {
        const payload: ExplainFilePayload = {
            filePath: 'C:\\repo\\src\\app.ts',
            languageId: 'typescript',
            fullText: 'a'.repeat(INPUT_CHAR_LIMIT + 100),
        };
        const prompt = buildUserPrompt(payload);
        assert.strictEqual(prompt.title, path.basename(payload.filePath));
        assert.strictEqual(prompt.user.endsWith('[truncated]'), true);
        const marker = '\n[truncated]';
        assert.strictEqual(prompt.user.length <= INPUT_CHAR_LIMIT + marker.length, true);
    });

    test('asks a question without a selection and caps the title', () => {
        const bare: AskQuestionPayload = { question: 'Why?' };
        const barePrompt = buildUserPrompt(bare);
        assert.strictEqual(barePrompt.user.includes('No code was selected.'), true);
        assert.strictEqual(barePrompt.user.includes('Answer the question. Use the selected code when it is relevant.'), true);
        const longQuestion = 'q'.repeat(90);
        const longPrompt = buildUserPrompt({ question: longQuestion });
        assert.strictEqual(longPrompt.title.length, 81);
        assert.strictEqual(longPrompt.title.endsWith('…'), true);
        assert.strictEqual(SYSTEM_PROMPT, 'You are Decipher, a senior developer explaining a codebase out loud to a teammate who is looking at the file. Speak in plain sentences. Be specific about what the code does and why. Skip greetings and filler. Do not use markdown headings, bullets, or code fences. Name functions and types inline. Keep it short enough to say in under a minute unless the code is large.');
    });
});

suite('present', () => {
    test('notifies for notification and both, and summarizes the first line', () => {
        assert.strictEqual(shouldNotify('panel'), false);
        assert.strictEqual(shouldNotify('notification'), true);
        assert.strictEqual(shouldNotify('both'), true);
        const long = `${'a'.repeat(130)}\nsecond`;
        const summary = summaryLine(long);
        assert.strictEqual(summary.length, 121);
        assert.strictEqual(summary.endsWith('…'), true);
        assert.strictEqual(summaryLine('\n  hello\n'), 'hello');
    });

    test('hides a user abort and shows a timeout abort', () => {
        assert.strictEqual(shouldShowFailure('aborted', 'user'), false);
        assert.strictEqual(shouldShowFailure('aborted', 'timeout'), true);
        assert.strictEqual(shouldShowFailure('auth', 'user'), true);
    });
});

const clientSettings: LlmSettings = {
    model: 'claude-sonnet-5-5',
    apiKey: 'secret-key',
    maxTokens: 256,
    outputMode: 'panel',
    provider: 'anthropic',
};

suite('completeChat', () => {
    test('returns parsed text and posts the provider URL', async () => {
        let calledUrl = '';
        const fetchImpl: typeof fetch = async (input) => {
            calledUrl = String(input);
            return new Response(JSON.stringify({
                content: [{ type: 'text', text: 'It checks the cache first.' }],
            }), { status: 200 });
        };
        const result = await completeChat({
            settings: clientSettings,
            system: 'Be brief.',
            user: 'Explain this.',
            signal: new AbortController().signal,
        }, fetchImpl);
        assert.strictEqual(result.text, 'It checks the cache first.');
        assert.strictEqual(calledUrl, 'https://api.anthropic.com/v1/messages');
    });

    test('does not call fetch when the signal is already aborted', async () => {
        const controller = new AbortController();
        controller.abort();
        let called = false;
        const fetchImpl: typeof fetch = async () => {
            called = true;
            return new Response('{}', { status: 200 });
        };
        await assert.rejects(
            () => completeChat({
                settings: clientSettings,
                system: 'Be brief.',
                user: 'Explain this.',
                signal: controller.signal,
            }, fetchImpl),
            (error: unknown) => error instanceof ExplanationError && error.kind === 'aborted'
        );
        assert.strictEqual(called, false);
    });

    test('maps a network TypeError to a fixed message', async () => {
        const fetchImpl: typeof fetch = async () => {
            throw new TypeError('connect ECONNREFUSED https://api.anthropic.com/v1/messages');
        };
        await assert.rejects(
            () => completeChat({
                settings: clientSettings,
                system: 'Be brief.',
                user: 'Explain this.',
                signal: new AbortController().signal,
            }, fetchImpl),
            (error: unknown) => error instanceof ExplanationError
                && error.kind === 'network'
                && error.message === 'Decipher could not reach the model provider.'
        );
    });
});

suite('explainPayload', () => {
    test('sends the system prompt and selected code', async () => {
        let system = '';
        let user = '';
        const result = await explainPayload({
            settings: clientSettings,
            payload: selectionPayload(),
            signal: new AbortController().signal,
            complete: async (request) => {
                system = request.system;
                user = request.user;
                return { text: 'Because the guard returns early.' };
            },
        });
        assert.strictEqual(result.text, 'Because the guard returns early.');
        assert.strictEqual(result.title, 'Lines 12-13');
        assert.strictEqual(system, SYSTEM_PROMPT);
        assert.strictEqual(user.includes('const n = 1;'), true);
    });
});

suite('transcriptHtml', () => {
    test('locks the page down and writes model text as text', () => {
        const html = transcriptHtml('nonce-value', 'https://example.csp');
        assert.strictEqual(html.includes('nonce-value'), true);
        assert.strictEqual(html.includes('textContent'), true);
        assert.strictEqual(html.includes('innerHTML'), false);
        assert.strictEqual(html.includes('default-src \'none\''), true);
    });
});
