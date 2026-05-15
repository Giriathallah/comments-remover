// src/extension.ts
// Entry point ekstensi VSCode

import * as vscode from 'vscode';
import { removeCommentsFromActiveFile } from './commands/removeFromFile';
import { removeCommentsFromFolder } from './commands/removeFromFolder';
import { removeCommentsFromWorkspace } from './commands/removeFromWorkspace';

export function activate(context: vscode.ExtensionContext): void {
    console.log('Comment Remover extension aktif');

    // Command 1: Hapus dari file aktif (editor)
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'comment-remover.removeFromFile',
            removeCommentsFromActiveFile
        )
    );

    // Command 2: Hapus dari folder (klik kanan di file explorer)
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'comment-remover.removeFromFolder',
            (uri?: vscode.Uri) => removeCommentsFromFolder(uri)
        )
    );

    // Command 3: Hapus dari seluruh workspace/project
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'comment-remover.removeFromWorkspace',
            removeCommentsFromWorkspace
        )
    );

    // Status bar button (shortcut di current file)
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100
    );
    statusBarItem.command = 'comment-remover.removeFromFile';
    statusBarItem.text = '$(trash) Remove Comments';
    statusBarItem.tooltip = 'Hapus semua comment dari file ini';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

export function deactivate(): void {
    // Cleanup jika perlu
}