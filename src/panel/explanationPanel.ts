import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { transcriptHtml } from './transcriptHtml';

export interface TranscriptEntry {
    title: string;
    body: string;
    isError: boolean;
}

const HISTORY_LIMIT = 30;
const VIEW_ID = 'decipher.transcriptView';

export interface TranscriptPanel {
    show(entry: TranscriptEntry): void;
    reveal(): void;
    dispose(): void;
}

class TranscriptViewProvider implements vscode.WebviewViewProvider {
    private view: vscode.WebviewView | undefined;
    private ready = false;
    private readonly history: TranscriptEntry[] = [];

    public resolveWebviewView(webviewView: vscode.WebviewView): void {
        this.view = webviewView;
        this.ready = false;
        webviewView.webview.options = { enableScripts: true };
        const nonce = crypto.randomBytes(16).toString('hex');
        webviewView.webview.html = transcriptHtml(nonce, webviewView.webview.cspSource);
        webviewView.webview.onDidReceiveMessage((message: { type?: string }) => {
            if (message.type === 'ready') {
                this.ready = true;
                this.post({ type: 'replay', entries: this.history });
            }
        });
        webviewView.onDidDispose(() => {
            this.view = undefined;
            this.ready = false;
        });
    }

    public show(entry: TranscriptEntry): void {
        this.history.push(entry);
        if (this.history.length > HISTORY_LIMIT) {
            this.history.shift();
        }
        if (!this.view) {
            void vscode.commands.executeCommand(`${VIEW_ID}.focus`);
            return;
        }
        this.view.show(true);
        if (this.ready) {
            this.post({ type: 'append', ...entry });
        }
    }

    public async reveal(): Promise<void> {
        if (this.view?.visible) {
            await vscode.commands.executeCommand('workbench.action.closeSidebar');
            return;
        }
        if (this.view) {
            this.view.show(true);
            return;
        }
        await vscode.commands.executeCommand(`${VIEW_ID}.focus`);
    }

    private post(message: unknown): void {
        void this.view?.webview.postMessage(message);
    }
}

let active: TranscriptPanel | undefined;

export const createTranscriptPanel = (): TranscriptPanel => {
    if (active) {
        return active;
    }
    const provider = new TranscriptViewProvider();
    const registration = vscode.window.registerWebviewViewProvider(VIEW_ID, provider, {
        webviewOptions: { retainContextWhenHidden: true },
    });
    const controller: TranscriptPanel = {
        show: (entry) => provider.show(entry),
        reveal: () => {
            void provider.reveal();
        },
        dispose: () => {
            registration.dispose();
            active = undefined;
        },
    };
    active = controller;
    return controller;
};

export { transcriptHtml };
