import { LlmSettings } from '../config/parseSettings';
import { completeChat } from '../llm/client';
import { ChatRequest, ChatResult } from '../llm/providerRequest';
import { ExplanationPayload, SYSTEM_PROMPT, buildUserPrompt } from './prompt';

export interface ExplainArgs {
    settings: LlmSettings;
    payload: ExplanationPayload;
    signal: AbortSignal;
    complete?: (request: ChatRequest) => Promise<ChatResult>;
}

export const explainPayload = async (args: ExplainArgs): Promise<{ title: string; text: string }> => {
    const prompt = buildUserPrompt(args.payload);
    const complete = args.complete ?? completeChat;
    const result = await complete({
        settings: args.settings,
        system: SYSTEM_PROMPT,
        user: prompt.user,
        signal: args.signal,
    });
    return { title: prompt.title, text: result.text };
};
