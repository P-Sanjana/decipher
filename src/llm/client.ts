import { ExplanationError } from './errors';
import { ChatRequest, ChatResult, buildProviderRequest, parseProviderResponse } from './providerRequest';

const NETWORK_MESSAGE = 'Decipher could not reach the model provider.';

export const completeChat = async (
    request: ChatRequest,
    fetchImpl: typeof fetch = fetch
): Promise<ChatResult> => {
    if (request.signal.aborted) {
        throw new ExplanationError('aborted', 'The explanation was cancelled.');
    }
    const http = buildProviderRequest(request);
    try {
        const response = await fetchImpl(http.url, {
            method: 'POST',
            headers: http.headers,
            body: http.body,
            signal: request.signal,
        });
        const body = await response.text();
        return parseProviderResponse(request.settings.provider, response.status, body);
    } catch (error) {
        if (error instanceof ExplanationError) {
            throw error;
        }
        if (request.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
            throw new ExplanationError('aborted', 'The explanation was cancelled.');
        }
        throw new ExplanationError('network', NETWORK_MESSAGE);
    }
};
