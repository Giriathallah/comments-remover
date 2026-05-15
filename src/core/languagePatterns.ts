// src/core/languagePatterns.ts
// Regex patterns untuk mendeteksi & menghapus comment per bahasa

export interface LanguagePattern {
    extensions: string[];
    removers: CommentRemoverFn[];
}

type CommentRemoverFn = (source: string) => string;

// ─── Core Remover Functions ──────────────────────────────────────────

/**
 * Hapus block comments: /* ... * /
 * Safe: tidak hapus yang ada di dalam string literals
 */
function removeBlockComments(source: string): string {
    // State machine approach - lebih akurat dari pure regex
    let result = '';
    let i = 0;
    let inString = false;
    let stringChar = '';
    let inTemplateLiteral = false;

    while (i < source.length) {
        // Track string literals agar tidak hapus comment di dalamnya
        if (!inString && (source[i] === '"' || source[i] === "'")) {
            inString = true;
            stringChar = source[i];
            result += source[i++];
            continue;
        }
        if (!inString && source[i] === '`') {
            inTemplateLiteral = !inTemplateLiteral;
            result += source[i++];
            continue;
        }
        if (inString && source[i] === stringChar && source[i - 1] !== '\\') {
            inString = false;
            result += source[i++];
            continue;
        }
        if (inString || inTemplateLiteral) {
            result += source[i++];
            continue;
        }

        // Deteksi block comment
        if (source[i] === '/' && source[i + 1] === '*') {
            i += 2;
            while (i < source.length) {
                if (source[i] === '*' && source[i + 1] === '/') {
                    i += 2;
                    break;
                }
                i++;
            }
            continue;
        }

        result += source[i++];
    }

    return result;
}

/**
 * Hapus single-line comments: // ...
 * Tidak hapus URL (http://, https://)
 */
function removeSingleLineComments(source: string): string {
    // Hapus // tapi bukan ://
    return source.replace(/(?<![:"'`])\/\/(?!\/)(?!.*["'`].*$)[^\r\n]*/gm, '');
}

/**
 * Versi lebih safe untuk single-line (line by line)
 */
function removeSingleLineCommentsSafe(source: string): string {
    return source
        .split('\n')
        .map(line => {
            // Cek apakah line punya // yang bukan dalam string
            let inStr = false;
            let strChar = '';
            for (let i = 0; i < line.length - 1; i++) {
                if (!inStr && (line[i] === '"' || line[i] === "'" || line[i] === '`')) {
                    inStr = true;
                    strChar = line[i];
                } else if (inStr && line[i] === strChar && line[i - 1] !== '\\') {
                    inStr = false;
                } else if (!inStr && line[i] === '/' && line[i + 1] === '/') {
                    // Pastikan bukan ://
                    if (i === 0 || line[i - 1] !== ':') {
                        return line.substring(0, i).trimEnd();
                    }
                }
            }
            return line;
        })
        .join('\n');
}

function removeHtmlComments(source: string): string {
    return source.replace(/<!--[\s\S]*?-->/g, '');
}

function removeHashComments(source: string): string {
    return source
        .split('\n')
        .map(line => {
            // Hapus # comment kecuali shebang (#!) di baris pertama
            const trimmed = line.trimStart();
            if (trimmed.startsWith('#!')) return line; // preserve shebang
            return line.replace(/#[^\r\n]*/g, '').trimEnd();
        })
        .join('\n');
}

function removePythonDocstrings(source: string): string {
    return source
        .replace(/"""[\s\S]*?"""/g, '""')
        .replace(/'''[\s\S]*?'''/g, "''");
}

function removeBladeComments(source: string): string {
    return source.replace(/\{\{--[\s\S]*?--\}\}/g, '');
}

export function cleanupBlankLines(source: string): string {
    return source
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+$/gm, '')          // trailing whitespace per line
        .replace(/\n{3,}/g, '\n\n')        // max 2 blank lines berurutan
        .trim() + '\n';                     // pastikan newline di akhir file
}

// ─── Language Map ────────────────────────────────────────────────────

export const LANGUAGE_PATTERNS: Record<string, LanguagePattern> = {
    javascript: {
        extensions: ['.js', '.jsx', '.mjs', '.cjs'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    typescript: {
        extensions: ['.ts', '.tsx', '.mts', '.cts'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    html: {
        extensions: ['.html', '.htm'],
        removers: [removeHtmlComments],
    },
    php: {
        extensions: ['.php', '.phtml'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe, removeHashComments],
    },
    css: {
        extensions: ['.css', '.scss', '.sass', '.less'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    python: {
        extensions: ['.py', '.pyw'],
        removers: [removePythonDocstrings, removeHashComments],
    },
    blade: {
        extensions: ['.blade.php'],
        removers: [removeBladeComments, removeHtmlComments, removeBlockComments, removeSingleLineCommentsSafe],
    },
    vue: {
        extensions: ['.vue'],
        removers: [removeHtmlComments, removeBlockComments, removeSingleLineCommentsSafe],
    },
    svelte: {
        extensions: ['.svelte'],
        removers: [removeHtmlComments, removeBlockComments, removeSingleLineCommentsSafe],
    },
    xml: {
        extensions: ['.xml', '.svg', '.xhtml'],
        removers: [removeHtmlComments],
    },
    ruby: {
        extensions: ['.rb', '.rake'],
        removers: [removePythonDocstrings, removeHashComments],
    },
    go: {
        extensions: ['.go'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    rust: {
        extensions: ['.rs'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    java: {
        extensions: ['.java', '.kt', '.kts'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    c: {
        extensions: ['.c', '.cpp', '.cc', '.h', '.hpp', '.cs'],
        removers: [removeBlockComments, removeSingleLineCommentsSafe],
    },
    shell: {
        extensions: ['.sh', '.bash', '.zsh'],
        removers: [removeHashComments],
    },
    yaml: {
        extensions: ['.yml', '.yaml'],
        removers: [removeHashComments],
    },
};

export function getPatternByFilePath(filePath: string): LanguagePattern | null {
    const lower = filePath.toLowerCase();

    // Spesifik dulu (blade.php lebih spesifik dari .php)
    if (lower.endsWith('.blade.php')) return LANGUAGE_PATTERNS['blade'];

    const ext = '.' + lower.split('.').pop();
    for (const lang of Object.values(LANGUAGE_PATTERNS)) {
        if (lang.extensions.includes(ext)) return lang;
    }
    return null;
}

export function getSupportedGlob(): string {
    const exts = Object.values(LANGUAGE_PATTERNS)
        .flatMap(p => p.extensions)
        .map(e => e.slice(1)); // hapus titik
    return `**/*.{${[...new Set(exts)].join(',')}}`;
}