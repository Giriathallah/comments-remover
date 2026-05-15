// src/commands/removeFromWorkspace.ts
// Command: hapus comment dari seluruh workspace (project)

import * as vscode from 'vscode';
import * as path from 'path';
import { removeCommentsFromDirectory, summarizeResults, RemoveResult } from '../core/commentRemover';
import { getOptionsFromConfig } from '../utils/configUtils';
import { formatBytes } from '../utils/formatUtils';

export async function removeCommentsFromWorkspace(): Promise<void> {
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

    const workspaceFolders = vscode.workspace.workspaceFolders;

    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showWarningMessage('Comment Remover: Tidak ada workspace yang dibuka.');
        return;
    }

    const options = getOptionsFromConfig();

    // Jika multiple workspace, tanya user mau yang mana
    let targetFolder: vscode.WorkspaceFolder;
    if (workspaceFolders.length === 1) {
        targetFolder = workspaceFolders[0];
    } else {
        const picked = await vscode.window.showQuickPick(
            workspaceFolders.map(f => ({
                label: f.name,
                description: f.uri.fsPath,
                folder: f,
            })),
            { placeHolder: 'Pilih workspace folder' }
        );
        if (!picked) return;
        targetFolder = picked.folder;
    }

    const folderPath = targetFolder.uri.fsPath;
    const projectName = targetFolder.name;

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
            `Project "${projectName}" bukan git repo dan backup dimatikan. Perubahan tidak bisa di-undo! Lanjut?`,
            { modal: true },
            'Lanjut',
            'Batal'
        );
        if (proceed !== 'Lanjut') return;
    }

    // Konfirmasi - lebih strict untuk project level
    const confirm = await vscode.window.showWarningMessage(
        `⚠️ Hapus SEMUA comment di project "${projectName}"?\n` +
        `Folder: ${folderPath}`,
        { modal: true },
        'Hapus Semua Comment',
        'Preview Saja',
        'Batal'
    );

    if (!confirm || confirm === 'Batal') return;

    if (confirm === 'Preview Saja') {
        options.dryRun = true;
    }

    // Jalankan per workspace folder dengan progress
    const allResults: RemoveResult[] = [];

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: `Comment Remover: Memproses project "${projectName}"...`,
            cancellable: true,
        },
        async (progress, token) => {
            const results = await removeCommentsFromDirectory(
                folderPath,
                options,
                (current, total, file) => {
                    if (token.isCancellationRequested) return;
                    progress.report({
                        increment: 100 / total,
                        message: `[${current}/${total}] ${path.relative(folderPath, file)}`,
                    });
                }
            );
            allResults.push(...results);
        }
    );

    // Tampilkan output detail
    const summary = summarizeResults(allResults);
    showDetailedOutput(allResults, projectName, folderPath, options.dryRun);

    const modeLabel = options.dryRun ? '(DRY RUN) ' : '';
    vscode.window.showInformationMessage(
        `${modeLabel}✅ ${summary.success} file diproses | ` +
        `${summary.skipped} dilewati | ` +
        `${formatBytes(summary.bytesSaved)} dikurangi`,
        'Lihat Detail'
    ).then(action => {
        if (action === 'Lihat Detail') {
            vscode.commands.executeCommand('comment-remover.showOutput');
        }
    });
}

function showDetailedOutput(
    results: RemoveResult[],
    projectName: string,
    rootPath: string,
    isDryRun: boolean
): void {
    const channel = vscode.window.createOutputChannel('Comment Remover');
    channel.clear();

    const summary = summarizeResults(results);
    const prefix = isDryRun ? '[DRY RUN] ' : '';

    channel.appendLine(`${prefix}=== Comment Remover — Project: ${projectName} ===`);
    channel.appendLine(`Total file diproses : ${summary.total}`);
    channel.appendLine(`Berhasil dimodifikasi: ${summary.success}`);
    channel.appendLine(`Dilewati (no comment): ${summary.skipped}`);
    channel.appendLine(`Gagal                : ${summary.failed}`);
    channel.appendLine(`Ukuran dikurangi     : ${formatBytes(summary.bytesSaved)}`);
    channel.appendLine('');

    // List file yang berhasil
    const modified = results.filter(r => r.success && !r.skipped);
    if (modified.length > 0) {
        channel.appendLine('── File yang dimodifikasi ──');
        for (const r of modified) {
            const rel = path.relative(rootPath, r.filePath);
            const saved = r.originalSize - r.newSize;
            channel.appendLine(`  ✅ ${rel} (-${formatBytes(saved)})`);
        }
        channel.appendLine('');
    }

    // List error
    const failed = results.filter(r => !r.success);
    if (failed.length > 0) {
        channel.appendLine('── File yang Gagal ──');
        for (const r of failed) {
            const rel = path.relative(rootPath, r.filePath);
            channel.appendLine(`  ❌ ${rel}`);
            channel.appendLine(`     ${r.error}`);
        }
    }

    channel.show();
}