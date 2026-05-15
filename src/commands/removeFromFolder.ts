// src/commands/removeFromFolder.ts
// Command: hapus comment dari folder (klik kanan di explorer)

import * as vscode from 'vscode';
import * as path from 'path';
import { removeCommentsFromDirectory, summarizeResults } from '../core/commentRemover';
import { getOptionsFromConfig } from '../utils/configUtils';
import { formatBytes } from '../utils/formatUtils';

export async function removeCommentsFromFolder(uri?: vscode.Uri): Promise<void> {
    const unsavedFiles = vscode.workspace.textDocuments.filter(doc => doc.isDirty);
    if (unsavedFiles.length > 0) {
        const action = await vscode.window.showWarningMessage(
            'Terdapat file yang belum disimpan. Harap save semua file terlebih dahulu untuk mencegah konflik.',
            'Save All',
            'Batal'
        );
        if (action === 'Save All') {
            await vscode.workspace.saveAll();
        } else {
            return;
        }
    }

    // Dapatkan folder path dari context menu atau dialog
    let folderPath: string;

    if (uri && uri.fsPath) {
        // Jika uri adalah file, ambil directory-nya
        const fs = require('fs');
        if (fs.statSync(uri.fsPath).isFile()) {
            folderPath = path.dirname(uri.fsPath);
        } else {
            folderPath = uri.fsPath;
        }
    } else {
        // Fallback: buka folder picker
        const selected = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: 'Pilih Folder',
        });
        if (!selected || selected.length === 0) return;
        folderPath = selected[0].fsPath;
    }

    const folderName = path.basename(folderPath);
    const options = getOptionsFromConfig();

    // Cek apakah aman (ada git)
    const fsLib = require('fs');
    let hasGit = false;
    let currentPath = folderPath;
    while (true) {
        if (fsLib.existsSync(path.join(currentPath, '.git'))) {
            hasGit = true;
            break;
        }
        const parent = path.dirname(currentPath);
        if (parent === currentPath) break;
        currentPath = parent;
    }

    if (!hasGit && !options.backupOriginal) {
        const proceed = await vscode.window.showWarningMessage(
            `Folder ini bukan git repo dan backup dimatikan. Perubahan tidak bisa di-undo! Lanjut?`,
            { modal: true },
            'Lanjut',
            'Batal'
        );
        if (proceed !== 'Lanjut') return;
    }

    // Konfirmasi dari user
    const confirm = await vscode.window.showWarningMessage(
        `Hapus semua comment di folder "${folderName}"?` +
        (options.backupOriginal ? ' (Backup akan dibuat)' : ' (Aman: Git Repo)'),
        { modal: true },
        'Ya, Hapus',
        'Preview Dulu'
    );

    if (!confirm) return;

    // Jika pilih preview, aktifkan dry run
    if (confirm === 'Preview Dulu') {
        options.dryRun = true;
    }

    // Jalankan dengan progress bar
    const results = await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: `Comment Remover: Memproses "${folderName}"...`,
            cancellable: true,
        },
        async (progress, token) => {
            return removeCommentsFromDirectory(
                folderPath,
                options,
                (current, total, file) => {
                    if (token.isCancellationRequested) return;
                    const percentage = Math.round((current / total) * 100);
                    progress.report({
                        increment: 100 / total,
                        message: `[${current}/${total}] ${path.basename(file)}`,
                    });
                }
            );
        }
    );

    // Tampilkan summary
    const summary = summarizeResults(results);
    const failed = results.filter(r => !r.success);

    if (options.dryRun) {
        vscode.window.showInformationMessage(
            `Preview: ${summary.success} file akan dimodifikasi, ` +
            `${summary.skipped} tidak ada comment, ` +
            `${formatBytes(summary.bytesSaved)} akan dikurangi.`
        );
    } else {
        const message =
            `✅ Selesai! ${summary.success} file diproses, ` +
            `${summary.skipped} dilewati, ` +
            `${formatBytes(summary.bytesSaved)} berhasil dikurangi.` +
            (summary.failed > 0 ? ` ⚠️ ${summary.failed} file gagal.` : '');

        if (summary.failed > 0) {
            const show = await vscode.window.showWarningMessage(message, 'Lihat Error');
            if (show === 'Lihat Error') showErrorOutput(failed);
        } else {
            vscode.window.showInformationMessage(message);
        }
    }
}

function showErrorOutput(failedResults: any[]): void {
    const channel = vscode.window.createOutputChannel('Comment Remover');
    channel.clear();
    channel.appendLine('=== File yang Gagal Diproses ===\n');
    for (const r of failedResults) {
        channel.appendLine(`❌ ${r.filePath}`);
        channel.appendLine(`   Error: ${r.error}\n`);
    }
    channel.show();
}