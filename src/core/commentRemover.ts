// src/core/commentRemover.ts
// Engine utama yang memproses file

import * as fs from 'fs';
import * as path from 'path';
import {
    getPatternByFilePath,
    cleanupBlankLines,
    getSupportedGlob,
} from './languagePatterns';

export interface RemoveResult {
    filePath: string;
    success: boolean;
    skipped: boolean;   // file tidak didukung atau tidak ada perubahan
    error?: string;
    originalSize: number;
    newSize: number;
}

export interface RemoveOptions {
    cleanupBlankLines: boolean;    // hapus blank lines berlebih
    dryRun: boolean;               // preview saja, tidak tulis ke file
    backupOriginal: boolean;       // simpan .bak sebelum hapus
    excludePatterns: string[];     // glob patterns untuk exclude (misal: node_modules)
}

export const DEFAULT_OPTIONS: RemoveOptions = {
    cleanupBlankLines: true,
    dryRun: false,
    backupOriginal: false,
    excludePatterns: [
        '**/node_modules/**',
        '**/.git/**',
        '**/dist/**',
        '**/build/**',
        '**/.next/**',
        '**/vendor/**',
        '**/*.min.js',
        '**/*.min.css',
    ],
};

// ─── Core Processing ─────────────────────────────────────────────────

/**
 * Hapus comment dari string content
 */
export function removeCommentsFromContent(
    content: string,
    filePath: string,
    options: Partial<RemoveOptions> = {}
): { result: string; changed: boolean } {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const pattern = getPatternByFilePath(filePath);

    if (!pattern) {
        return { result: content, changed: false };
    }

    let processed = content;

    // Jalankan semua remover untuk bahasa ini secara berurutan
    for (const remover of pattern.removers) {
        processed = remover(processed);
    }

    // Bersihkan blank lines berlebih
    if (opts.cleanupBlankLines) {
        processed = cleanupBlankLines(processed);
    }

    return {
        result: processed,
        changed: processed !== content,
    };
}

/**
 * Hapus comment dari satu file di disk
 */
export async function removeCommentsFromFile(
    filePath: string,
    options: Partial<RemoveOptions> = {}
): Promise<RemoveResult> {
    const opts = { ...DEFAULT_OPTIONS, ...options };

    const result: RemoveResult = {
        filePath,
        success: false,
        skipped: false,
        originalSize: 0,
        newSize: 0,
    };

    try {
        // Cek file exists
        if (!fs.existsSync(filePath)) {
            result.error = 'File tidak ditemukan';
            return result;
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        result.originalSize = Buffer.byteLength(content, 'utf-8');

        const { result: processed, changed } = removeCommentsFromContent(content, filePath, opts);
        result.newSize = Buffer.byteLength(processed, 'utf-8');

        if (!changed) {
            result.skipped = true;
            result.success = true;
            return result;
        }

        if (!opts.dryRun) {
            // Backup jika diminta
            if (opts.backupOriginal) {
                fs.writeFileSync(filePath + '.bak', content, 'utf-8');
            }
            fs.writeFileSync(filePath, processed, 'utf-8');
        }

        result.success = true;
    } catch (err: any) {
        result.error = err.message;
    }

    return result;
}

/**
 * Hapus comment dari semua file dalam folder (rekursif)
 */
export async function removeCommentsFromDirectory(
    dirPath: string,
    options: Partial<RemoveOptions> = {},
    onProgress?: (current: number, total: number, file: string) => void
): Promise<RemoveResult[]> {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const files = collectSupportedFiles(dirPath, opts.excludePatterns);
    const results: RemoveResult[] = [];

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        onProgress?.(i + 1, files.length, file);
        const result = await removeCommentsFromFile(file, opts);
        results.push(result);
    }

    return results;
}

// ─── File Collection ─────────────────────────────────────────────────

function collectSupportedFiles(dirPath: string, excludePatterns: string[]): string[] {
    const files: string[] = [];
    collectFilesRecursive(dirPath, dirPath, excludePatterns, files);
    return files;
}

function collectFilesRecursive(
    rootPath: string,
    currentPath: string,
    excludePatterns: string[],
    files: string[]
): void {
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(currentPath, { withFileTypes: true });
    } catch {
        return;
    }

    for (const entry of entries) {
        const fullPath = path.join(currentPath, entry.name);
        const relativePath = path.relative(rootPath, fullPath);

        // Cek exclude patterns
        if (isExcluded(relativePath, entry.name, excludePatterns)) {
            continue;
        }

        if (entry.isDirectory()) {
            collectFilesRecursive(rootPath, fullPath, excludePatterns, files);
        } else if (entry.isFile()) {
            if (getPatternByFilePath(fullPath)) {
                files.push(fullPath);
            }
        }
    }
}

function isExcluded(relativePath: string, name: string, patterns: string[]): boolean {
    // Simple glob matching untuk pattern umum
    for (const pattern of patterns) {
        const normalizedPattern = pattern.replace(/\*\*/g, '').replace(/\*/g, '');
        if (
            name === normalizedPattern.replace(/\//g, '') ||
            relativePath.includes(normalizedPattern.replace(/\//g, path.sep)) ||
            name.endsWith(normalizedPattern)
        ) {
            return true;
        }
    }
    return false;
}

// ─── Summary Helper ──────────────────────────────────────────────────

export interface RemoveSummary {
    total: number;
    success: number;
    skipped: number;
    failed: number;
    bytesSaved: number;
}

export function summarizeResults(results: RemoveResult[]): RemoveSummary {
    return {
        total: results.length,
        success: results.filter(r => r.success && !r.skipped).length,
        skipped: results.filter(r => r.skipped).length,
        failed: results.filter(r => !r.success).length,
        bytesSaved: results.reduce((sum, r) => sum + Math.max(0, r.originalSize - r.newSize), 0),
    };
}