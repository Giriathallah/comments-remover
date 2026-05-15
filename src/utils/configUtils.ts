// src/utils/configUtils.ts
// Ambil konfigurasi dari VSCode settings

import * as vscode from 'vscode';
import { RemoveOptions, DEFAULT_OPTIONS } from '../core/commentRemover';

export function getOptionsFromConfig(): RemoveOptions {
    const config = vscode.workspace.getConfiguration('commentRemover');

    return {
        cleanupBlankLines: config.get<boolean>('cleanupBlankLines', DEFAULT_OPTIONS.cleanupBlankLines),
        dryRun: config.get<boolean>('dryRun', DEFAULT_OPTIONS.dryRun),
        backupOriginal: config.get<boolean>('backupOriginal', DEFAULT_OPTIONS.backupOriginal),
        excludePatterns: config.get<string[]>('excludePatterns', DEFAULT_OPTIONS.excludePatterns),
    };
}