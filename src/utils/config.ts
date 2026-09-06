import * as vscode from 'vscode';
import { DecipherConfig } from '../types';

/**
 * Reads Decipher configuration from VS Code Settings
 * Always returns fully-populated defaults so callers never have to guard against undefined
 */

export const getConfig = (): DecipherConfig => {
    const cfg = vscode.workspace.getConfiguration("decipher");
    return {
        selectionDebounceMs: cfg.get<number>('selectionDebounceMs', 600),
        autoPreviewOnSelect: cfg.get<boolean>('autoPreviewOnSelect', true),
        minSelectionLines: cfg.get<number>('minSelectionLines', 2)
    };
};