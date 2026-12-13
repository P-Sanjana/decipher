export type ExplanationErrorKind = 'auth' | 'http' | 'empty' | 'aborted' | 'network';

export class ExplanationError extends Error {
    readonly kind: ExplanationErrorKind;

    constructor(kind: ExplanationErrorKind, message: string) {
        super(message);
        this.name = 'ExplanationError';
        this.kind = kind;
    }
}
