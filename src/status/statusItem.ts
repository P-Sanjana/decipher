import * as vscode from 'vscode';
import { DecipherState } from '../types';

export interface DecipherStatus {
    setState(state: DecipherState, detail?: string): void;
    dispose(): void;
}

let active: DecipherStatus | undefined;

export const createDecipherStatus = (): DecipherStatus => {
    if (active) {
        return active;
    }
    const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    item.command = 'decipher.showTranscript';
    item.name = 'Decipher';
    const controller: DecipherStatus = {
        setState: (state, detail) => {
            if (state === 'running') {
                item.text = '$(loading~spin) Decipher';
            } else if (state === 'error') {
                item.text = '$(error) Decipher';
            } else {
                item.text = '$(comment-discussion) Decipher';
            }
            item.tooltip = detail && detail.length > 0 ? detail : 'Decipher';
            item.show();
        },
        dispose: () => {
            item.dispose();
            active = undefined;
        },
    };
    controller.setState('idle');
    active = controller;
    return controller;
};

export const setDecipherState = (state: DecipherState, detail?: string): void => {
    createDecipherStatus().setState(state, detail);
};
