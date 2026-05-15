// src/commands/removeFromFile.ts
// Command: hapus comment dari file yang sedang aktif di editor

import * as vscode from 'vscode';
import { removeCommentsFromContent } from '../core/commentRemover';
import { getOptionsFromConfig } from '../utils/configUtils';

export async function removeCommentsFromActiveFile(): Promise<void> {
    const editor = vscode.window.activeTextEditor;

    if (!editor) {
        vscode.window.showWarningMessage('Comment Remover: Tidak ada file yang sedang dibuka.');
        return;
    }

    const document = editor.document;

    if (document.isDirty) {
        const action = await vscode.window.showWarningMessage(
            'File ini belum disimpan! Harap save file terlebih dahulu untuk mencegah konflik.',
            'Save File',
            'Batal'
        );
        if (action === 'Save File') {
            await document.save();
        } else {
            return;
        }
    }

    const filePath = document.fileName;
    const content = document.getText();
    const options = getOptionsFromConfig();

    const { result: processed, changed } = removeCommentsFromContent(content, filePath, options);

    if (!changed) {
        vscode.window.showInformationMessage('Comment Remover: Tidak ada comment yang ditemukan.');
        return;
    }

    const action = await vscode.window.showInformationMessage(
        'Comment ditemukan. Apa yang ingin Anda lakukan?',
        { modal: true },
        'Preview Diff',
        'Langsung Hapus'
    );

    if (!action) return;

    if (action === 'Preview Diff') {
        // Tampilkan preview di virtual document
        await showPreview(processed, filePath);
        return;
    }

    // Ganti seluruh konten file
    const fullRange = new vscode.Range(
        document.positionAt(0),
        document.positionAt(content.length)
    );

    await editor.edit(editBuilder => {
        editBuilder.replace(fullRange, processed);
    });

    await document.save();

    vscode.window.showInformationMessage(
        `Comment Remover: ✅ Comment berhasil dihapus dari ${getFileName(filePath)}`
    );
}

async function showPreview(content: string, originalPath: string): Promise<void> {
    const uri = vscode.Uri.parse('comment-remover-preview:' + originalPath + '?preview');
    // Buka diff view (original vs result)
    await vscode.commands.executeCommand('vscode.diff',
        vscode.Uri.file(originalPath),
        uri,
        `Preview: ${getFileName(originalPath)} (comment dihapus)`
    );
}

function getFileName(filePath: string): string {
    return filePath.split(/[\\/]/).pop() || filePath;
}