import * as path from 'path';
import type { AskQuestionPayload, ExplainFilePayload, ExplainSelectionPayload, SelectionContext } from '../types';

export const SYSTEM_PROMPT = 'You are Decipher, a senior developer explaining a codebase out loud to a teammate who is looking at the file. Speak in plain sentences. Be specific about what the code does and why. Skip greetings and filler. Do not use markdown headings, bullets, or code fences. Name functions and types inline. Keep it short enough to say in under a minute unless the code is large.';

export const INPUT_CHAR_LIMIT = 80000;

export interface UserPrompt {
    title: string;
    user: string;
}

export type ExplanationPayload = ExplainSelectionPayload | ExplainFilePayload | AskQuestionPayload;

const FILE_CLOSING = 'Explain this file: its purpose, its structure, and how the important pieces fit together.';
const SELECTION_CLOSING = 'Explain the selected code.';
const QUESTION_CLOSING = 'Answer the question. Use the selected code when it is relevant.';

const selectionBlock = (context: SelectionContext): string => {
    const lines = [
        `File: ${context.filePath}`,
        `Language: ${context.languageId}`,
        `Lines: ${context.startLine + 1}-${context.endLine + 1}`,
    ];
    if (context.precedingLines.length > 0) {
        lines.push('Preceding:', context.precedingLines.join('\n'));
    }
    lines.push('Selected:', context.selectedText);
    if (context.followingLines.length > 0) {
        lines.push('Following:', context.followingLines.join('\n'));
    }
    return lines.join('\n');
};

const fit = (code: string, wrap: (value: string) => string): string => {
    const full = wrap(code);
    if (full.length <= INPUT_CHAR_LIMIT) {
        return full;
    }
    const overflow = full.length - INPUT_CHAR_LIMIT;
    const shortened = code.slice(0, Math.max(0, code.length - overflow));
    return `${wrap(shortened)}\n[truncated]`;
};

const questionTitle = (question: string): string => {
    const trimmed = question.trim();
    return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
};

export const buildUserPrompt = (payload: ExplanationPayload): UserPrompt => {
    if ('question' in payload) {
        const question = payload.question.trim();
        const context = payload.context;
        if (!context) {
            return {
                title: questionTitle(question),
                user: `Question: ${question}\nNo code was selected.\n${QUESTION_CLOSING}`,
            };
        }
        return {
            title: questionTitle(question),
            user: fit(context.selectedText, (selectedText) => {
                return `Question: ${question}\n${selectionBlock({ ...context, selectedText })}\n${QUESTION_CLOSING}`;
            }),
        };
    }
    if ('fullText' in payload) {
        return {
            title: path.basename(payload.filePath),
            user: fit(payload.fullText, (fullText) => {
                return `File: ${payload.filePath}\nLanguage: ${payload.languageId}\n${fullText}\n${FILE_CLOSING}`;
            }),
        };
    }
    return {
        title: `Lines ${payload.context.startLine + 1}-${payload.context.endLine + 1}`,
        user: fit(payload.context.selectedText, (selectedText) => {
            return `${selectionBlock({ ...payload.context, selectedText })}\n${SELECTION_CLOSING}`;
        }),
    };
};
