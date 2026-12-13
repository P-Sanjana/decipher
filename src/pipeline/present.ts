import type { OutputMode } from '../config/parseSettings';
import type { ExplanationErrorKind } from '../llm/errors';

export type CancelCause = 'user' | 'timeout';

export const shouldNotify = (mode: OutputMode): boolean => {
    return mode === 'notification' || mode === 'both';
};

export const summaryLine = (text: string): string => {
    const line = text.split('\n').map((part) => part.trim()).find((part) => part.length > 0) ?? text.trim();
    return line.length > 120 ? `${line.slice(0, 120)}…` : line;
};

export const shouldShowFailure = (kind: ExplanationErrorKind, cause: CancelCause | null): boolean => {
    if (kind === 'aborted') {
        return cause === 'timeout';
    }
    return true;
};
