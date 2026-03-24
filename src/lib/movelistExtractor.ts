/**
 * MOVELIST EXTRACTOR v3 — COPIA TUDO, SÓ CONVERTE COMANDOS
 * 
 * Não tenta ser inteligente. Não filtra. Não inventa.
 * Lê o TXT inteiro e copia linha por linha.
 * Se a linha tem comando (D, DF, F+X), converte pro formato MUGEN (_QCF ^X).
 * Senão, copia como está.
 */

import type { MugenCharacterData, MugenCommand, CharacterDocumentationFile } from '@/lib/mugenParser';

// ==================== TYPES ====================

export interface MovelistDebugInfo {
  txtFilesRead: Array<{ name: string; length: number; preview: string }>;
  extractedMovesCount: number;
  extractedSections: string[];
  fallbackReason: string;
  fallbackUsed: 'none' | 'cmd' | 'empty';
  descriptionSource: 'local' | 'internet' | 'none';
  descriptionDetails: string;
}

export interface MovelistResult {
  movelistDat: string;
  confidence: number;
  debug: MovelistDebugInfo;
  /** If description was not found locally, this flag tells the caller to search the internet */
  needsInternetDescription?: boolean;
  /** Debug info from the web search pipeline (Perplexity + OpenAI) */
  webSearchDebug?: {
    perplexityUsed: boolean;
    perplexityError: string | null;
    webContentLength: number;
    webCitationsCount: number;
    webCitations?: string[];
    documentUrlsSent?: string[];
    queriesSent?: string[];
  };
}

// ==================== COMMAND CONVERSION ====================

const SEQUENCE_MAP: Array<{ pattern: string[]; notation: string }> = [
  { pattern: ['D','DF','F','D','DF','F'], notation: '_QCF_QCF' },
  { pattern: ['D','DB','B','D','DB','B'], notation: '_QCB_QCB' },
  { pattern: ['D','DF','F'], notation: '_QCF' },
  { pattern: ['D','DB','B'], notation: '_QCB' },
  { pattern: ['F','D','DF'], notation: '_DSF' },
  { pattern: ['B','D','DB'], notation: '_RDSF' },
  { pattern: ['B','DB','D','DF','F'], notation: '_HCF' },
  { pattern: ['F','DF','D','DB','B'], notation: '_HCB' },
  { pattern: ['F','D','DB','B'], notation: '_HCB' },
  { pattern: ['B','D','DB','F'], notation: '_HCF' },
  { pattern: ['F','F'], notation: '_F_F' },
  { pattern: ['B','B'], notation: '_B_B' },
  { pattern: ['D','D','D'], notation: '_D_D_D' },
  { pattern: ['D','D'], notation: '_D_D' },
  { pattern: ['U','U'], notation: '_U_U' },
  { pattern: ['D','U'], notation: '_D_U' },
  { pattern: ['D'], notation: '_D' },
  { pattern: ['U'], notation: '_U' },
  { pattern: ['F'], notation: '_F' },
  { pattern: ['B'], notation: '_B' },
  { pattern: ['DF'], notation: '_DF' },
  { pattern: ['DB'], notation: '_DB' },
  { pattern: ['UF'], notation: '_UF' },
  { pattern: ['UB'], notation: '_UB' },
];

const BUTTON_MAP: Record<string, string> = {
  'x': '^X', 'y': '^Y', 'z': '^Z',
  'a': '^A', 'b': '^B', 'c': '^C',
  's': 'Start',
};

// ==================== DIRECTION CONVERSION (QCF/QCB notation) ====================

const DIR_NOTATION: Record<string, string> = {
  'F': '_F', 'B': '_B', 'D': '_D', 'U': '_U',
  'DF': '_DF', 'DB': '_DB', 'UF': '_UF', 'UB': '_UB',
};

const NUMPAD_DIR: Record<string, string> = {
  '1': '_DB', '2': '_D', '3': '_DF', '4': '_B',
  '6': '_F', '7': '_UB', '8': '_U', '9': '_UF',
};

/** Split compound direction token greedily: FDF → [F, DF] */
function splitDirToken(token: string): string[] | null {
  const known = ['UF','UB','DF','DB','F','B','D','U'];
  const result: string[] = [];
  let rem = token;
  while (rem.length > 0) {
    let found = false;
    for (const dir of known) {
      if (rem.startsWith(dir)) {
        result.push(dir);
        rem = rem.slice(dir.length);
        found = true;
        break;
      }
    }
    if (!found) return null;
  }
  return result.length > 0 ? result : null;
}

/** Convert _F_DF_D_DB_B_ underscore notation to QCF/QCB shorthand */
function convertUnderscoreDirs(text: string): string {
  return text.replace(/_([A-Z]+(?:_[A-Z]+)*)_/g, (match) => {
    const tokens = match.split('_').filter(Boolean);
    // Try to match the full sequence against SEQUENCE_MAP
    for (const seq of SEQUENCE_MAP) {
      if (seq.pattern.length === tokens.length && seq.pattern.every((p, i) => p === tokens[i])) {
        return seq.notation;
      }
    }
    // Fallback: convert each token individually
    let result = '';
    for (const token of tokens) {
      if (DIR_NOTATION[token]) {
        result += DIR_NOTATION[token];
      } else if (token === 'AIR') {
        result += ' (ar)';
      } else {
        const split = splitDirToken(token);
        if (split) {
          // Try matching split tokens against sequences
          let seqMatched = false;
          for (const seq of SEQUENCE_MAP) {
            if (seq.pattern.length === split.length && seq.pattern.every((p, i) => p === split[i])) {
              result += seq.notation;
              seqMatched = true;
              break;
            }
          }
          if (!seqMatched) {
            result += split.map(d => DIR_NOTATION[d] || `_${d}`).join('');
          }
        } else {
          return match; // can't parse, keep original
        }
      }
    }
    return result;
  });
}

/** Convert numpad notation: 236 A → _QCF A */
function convertNumpadDirs(text: string): string {
  let result = text.replace(/\b([1-46-9]{2,})\s+([ABCXYZabcxyz])\b/g, (_, nums, btn) => {
    const tokens = (nums as string).split('').map((d: string) => {
      const dir = { '1': 'DB', '2': 'D', '3': 'DF', '4': 'B', '6': 'F', '7': 'UB', '8': 'U', '9': 'UF' }[d];
      return dir || d;
    });
    // Try sequence match
    for (const seq of SEQUENCE_MAP) {
      if (seq.pattern.length === tokens.length && seq.pattern.every((p, i) => p === tokens[i])) {
        return `${seq.notation} ${btn}`;
      }
    }
    const notation = tokens.map((d: string) => NUMPAD_DIR[d] || `_${d}`).join('');
    return `${notation} ${btn}`;
  });
  result = result.replace(/…\s*([1-46-9])\s+([ABCXYZabcxyz])/g, (_, num, btn) => {
    return `…${NUMPAD_DIR[num as string] || num} ${btn}`;
  });
  return result;
}

// ==================== BUTTON ALIAS CONVERSION ====================

/** Map common MUGEN button aliases to standard buttons */
const BUTTON_ALIASES: Array<[RegExp, string]> = [
  // Order matters: longer aliases first to avoid partial matches
  [/\^3P\b/g, '^X+^Y+^Z'],
  [/\^3K\b/g, '^A+^B+^C'],
  [/\^2P\b/g, '^Z'],
  [/\^2K\b/g, '^C'],
  // LP/HP/LK/HK — use \b OR _ or + or / or end-of-string as boundary
  [/\^LP(?=[\b_+/\s,)]|$)/g, '^X'],
  [/\^HP(?=[\b_+/\s,)]|$)/g, '^Y'],
  [/\^LK(?=[\b_+/\s,)]|$)/g, '^A'],
  [/\^HK(?=[\b_+/\s,)]|$)/g, '^B'],
  [/\^MP(?=[\b_+/\s,)]|$)/g, '^Y'],
  [/\^MK(?=[\b_+/\s,)]|$)/g, '^B'],
  [/\^PP(?=[\b_+/\s,)]|$)/g, '^X+^Y'],
  [/\^KK(?=[\b_+/\s,)]|$)/g, '^A+^B'],
  [/\^P(?=[\b_+/\s,)]|$)/g, '^X/^Y'],
  [/\^K(?=[\b_+/\s,)]|$)/g, '^A/^B'],
  [/\^S(?=[\b_+/\s,)]|$)/g, 'Start'],
];

/** Convert button aliases like ^LP → ^X, ^HP → ^Y etc */
function convertButtonAliases(line: string): string {
  let result = line;
  for (const [pattern, replacement] of BUTTON_ALIASES) {
    result = result.replace(pattern, replacement);
  }
  // Clean up _+ between buttons: "^X_+^Z" → "^X+^Z"
  result = result.replace(/(\^[A-Z])_\+/g, '$1+');
  // Clean up double spaces around +
  result = result.replace(/\s*\+\s*/g, '+');
  // Fix "+^" that lost the space after direction: "→+^Y" is correct
  // Deduplicate: "^X ^X" → "^X", "^A ^A" → "^A" (happens in legend lines)
  result = result.replace(/(\^[A-Z](?:\+\^[A-Z])*(?:\/\^[A-Z](?:\+\^[A-Z])*)*)\s+\1/g, '$1');
  return result;
}

// ==================== MOVELIST.DAT SECTION FORMATTING ====================

/** Detect section headers in movelist.dat files like "* Universals *" */
function formatMovelistDatSection(line: string): string {
  const trimmed = line.trim();
  // Match patterns like "* Section Name *" or "<#color>* Section *</>"
  const sectionMatch = trimmed.match(/^(?:<#[a-f0-9]+>)?\s*\*\s*(.+?)\s*\*\s*(?:<\/>)?(.*)$/i);
  if (sectionMatch) {
    const sectionName = sectionMatch[1].trim();
    const trailing = sectionMatch[2]?.trim() || '';
    // Determine color based on content
    let color = '#f0f000'; // default yellow
    if (/super|hyper|level\s*\d/i.test(sectionName)) color = '#ff5b5b';
    if (/special|especial/i.test(sectionName)) color = '#3bb6f6';
    if (/defensive|guard/i.test(sectionName)) color = '#e97c07';
    const suffix = trailing ? `\t${trailing}` : '';
    return `<#${color.slice(1)}>:${sectionName}:</>` + suffix;
  }
  return line;
}

/** Apply all direction and button conversions to a line */
function convertLine(line: string): string {
  let result = convertUnderscoreDirs(line);
  result = convertNumpadDirs(result);
  result = convertButtonAliases(result);
  return result;
}

/** Standard controls block added to movelists without movelist.dat */

/** Word-wrap text to fit MUGEN's movelist.dat display (max ~58 chars per line) */
function wordWrap(text: string, maxWidth = 58): string {
  const paragraphs = text.split('\n');
  const result: string[] = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) { result.push(''); continue; }
    const words = paragraph.split(/\s+/);
    let currentLine = '';
    for (const word of words) {
      if (currentLine.length + word.length + 1 > maxWidth && currentLine.length > 0) {
        result.push(currentLine);
        currentLine = word;
      } else {
        currentLine = currentLine ? `${currentLine} ${word}` : word;
      }
    }
    if (currentLine) result.push(currentLine);
  }
  return result.join('\n');
}

const STANDARD_CONTROLS = `<#f0f000>:Controles:</>

Soco Fraco          ^X
Soco Forte          ^Y
Chute Fraco         ^A
Chute Forte         ^B
Especial 1          ^C
Especial 2          ^Z`;

/**
 * Check if a line IS a command (D, DF, F+X etc) or contains one
 */
function isCommandLine(line: string): boolean {
  if (/[DBFU]\s*,\s*[DBFU]/i.test(line)) return true;
  if (/[DBFU]+\s*\+\s*[ABCXYZabcxyz]/i.test(line)) return true;
  if (/^[abcxyz]\s*\+\s*[abcxyz]$/i.test(line.trim())) return true;
  if (/^[BF]\+[abcxyz]$/i.test(line.trim())) return true;
  if (/\b[1-46-9]{2,}\s+[ABCXYZabcxyz]\b/.test(line)) return true;
  return false;
}

/**
 * Convert "D, DF, F+X" → "_QCF ^X"
 * Convert "b+c" → "^B+^C"
 * Convert "B+b" → "_B ^B"
 */
function convertCommand(raw: string): string {
  let cleaned = raw.trim();

  // Extract comment like ;(vale no ar)
  const commentMatch = cleaned.match(/;\s*\((.+?)\)/);
  const commentNote = commentMatch ? ` (${commentMatch[1]})` : '';
  cleaned = cleaned.replace(/;.*$/, '').trim();

  // Strip MUGEN modifiers: ~ (release), / (hold), $ (charge)
  cleaned = cleaned.replace(/[~$/]/g, '');

  const BUTTONS = new Set(['a','b','c','x','y','z','s']);
  const DIRS = new Set(['U','D','F','B','UF','UB','DF','DB']);

  // If there's a + sign, split on the last one (direction+button or button+button)
  const plusIndex = cleaned.lastIndexOf('+');
  if (plusIndex > 0) {
    const left = cleaned.substring(0, plusIndex).trim();
    const right = cleaned.substring(plusIndex + 1).trim();

    // If left has commas → direction sequence + button combo
    if (left.includes(',')) {
      const tokens = left.split(',').map(d => d.trim().toUpperCase()).filter(Boolean);
      const dirStr = convertDirTokens(tokens);
      const buttons = right.split('/').map(b => BUTTON_MAP[b.trim().toLowerCase()] || `^${b.trim().toUpperCase()}`);
      return `${dirStr} ${buttons.join('/')}${commentNote}`;
    }

    // button+button (b+c) or direction+button (F+c)
    const leftBtn = BUTTON_MAP[left.toLowerCase()];
    const rightBtn = BUTTON_MAP[right.toLowerCase()];
    if (leftBtn && rightBtn && BUTTONS.has(left.toLowerCase())) {
      return `${leftBtn}+${rightBtn}${commentNote}`;
    }
    // direction+button
    const dirStr = convertDirTokens([left.toUpperCase()]);
    const buttons = right.split('/').map(b => BUTTON_MAP[b.trim().toLowerCase()] || `^${b.trim().toUpperCase()}`);
    return `${dirStr} ${buttons.join('/')}${commentNote}`;
  }

  // No + sign — all comma-separated (CMD format like "D,DF,F,z")
  if (cleaned.includes(',')) {
    const allTokens = cleaned.split(',').map(t => t.trim()).filter(Boolean);

    // Separate trailing buttons from directional tokens
    const dirTokens: string[] = [];
    const btnTokens: string[] = [];
    for (const token of allTokens) {
      const upper = token.toUpperCase();
      const lower = token.toLowerCase();
      // In MUGEN CMD format: uppercase = direction, lowercase = button
      // 'B' = Back direction, 'b' = button B
      // 'F' = Forward direction, 'f' = not standard but treat as button
      if (DIRS.has(upper) && token === upper) {
        dirTokens.push(upper);
      } else if (BUTTONS.has(lower)) {
        btnTokens.push(token);
      } else if (DIRS.has(upper)) {
        // Mixed case or lowercase direction — still treat as direction
        dirTokens.push(upper);
      } else {
        // Unknown — could be direction abbreviation
        dirTokens.push(upper);
      }
    }

    if (dirTokens.length > 0 && btnTokens.length > 0) {
      const dirStr = convertDirTokens(dirTokens);
      const buttons = btnTokens.map(b => BUTTON_MAP[b.toLowerCase()] || `^${b.toUpperCase()}`);
      return `${dirStr} ${buttons.join('+')}${commentNote}`;
    }

    // All directions, no buttons (like F,F)
    if (dirTokens.length > 0) {
      return `${convertDirTokens(dirTokens)}${commentNote}`;
    }

    // All buttons (like a,a,a — AI stuff, but just in case)
    const buttons = btnTokens.map(b => BUTTON_MAP[b.toLowerCase()] || `^${b.toUpperCase()}`);
    return `${buttons.join('+')}${commentNote}`;
  }

  // Single token
  const btn = BUTTON_MAP[cleaned.toLowerCase()];
  return (btn || cleaned) + commentNote;
}

/** Convert array of directional tokens to arrow notation */
function convertDirTokens(tokens: string[]): string {
  let result = '';
  let remaining = [...tokens];

  while (remaining.length > 0) {
    let matched = false;
    for (const seq of SEQUENCE_MAP) {
      if (remaining.length >= seq.pattern.length) {
        const slice = remaining.slice(0, seq.pattern.length);
        if (slice.every((d, i) => d === seq.pattern[i])) {
          result += seq.notation;
          remaining = remaining.slice(seq.pattern.length);
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      const token = remaining.shift()!;
      // Try single-token match
      const singleMatch = SEQUENCE_MAP.find(s => s.pattern.length === 1 && s.pattern[0] === token);
      result += singleMatch ? singleMatch.notation : `_${token}`;
    }
  }

  return result;
}

/**
 * Try to convert a line's command portion. 
 * A line like "D, DF, F+X" → "_QCF ^X"
 * A line like "B+b" → "_B ^B"
 */
function convertLineIfCommand(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return '';
  if (isCommandLine(trimmed)) {
    return convertCommand(trimmed);
  }
  return trimmed;
}

// ==================== SECTION HEADER DETECTION ====================

const SECTION_HEADERS: Array<{ regex: RegExp; label: string }> = [
  { regex: /^golpes?\s*especiais?\s*:?$/i, label: 'GOLPES ESPECIAIS' },
  { regex: /^special\s*(?:attacks?|moves?)\s*:?$/i, label: 'GOLPES ESPECIAIS' },
  { regex: /^hypers?\s*:?$/i, label: 'HYPERS' },
  { regex: /^super\s*(?:moves?|attacks?)\s*:?$/i, label: 'SUPER MOVES' },
  { regex: /^ex\s*motions?\s*:?$/i, label: 'EX MOTIONS' },
  { regex: /^extras?\s*:?$/i, label: 'EXTRAS' },
  { regex: /^golpes?\s*básicos?\s*:?$/i, label: 'GOLPES BÁSICOS' },
  { regex: /^controles?\s*:?$/i, label: 'CONTROLES' },
  { regex: /^movimentos?\s*(?:básicos?)?\s*:?$/i, label: 'MOVIMENTOS BÁSICOS' },
  { regex: /^técnicas?\s*extras?\s*:?$/i, label: 'TÉCNICAS EXTRAS' },
  { regex: /^comandos?\s*:?$/i, label: 'COMANDOS' },
  { regex: /^commands?\s*:?$/i, label: 'COMANDOS' },
  // Japanese section headers
  { regex: /^基本攻撃$/, label: 'GOLPES BÁSICOS' },
  { regex: /^必殺技$/, label: 'GOLPES ESPECIAIS' },
  { regex: /^超必殺技$/, label: 'SUPER MOVES' },
  { regex: /^技[、,]\s*コマンドリスト/, label: 'COMANDOS' },
];

// Lines/sections we skip entirely
const SKIP_SECTIONS = [
  /^instalação/i, /^install/i, /^para\s*usá/i, /^para\s*colocar/i,
  /^obs[\s.:]/i, /^já\s*concluído/i, /^changelog/i, /^character\s*version/i,
  /^mugenversion/i, /^data\s*de\s*lançamento/i,
];

// ==================== METADATA ====================

function extractAuthor(docs: CharacterDocumentationFile[], defAuthor: string): string {
  for (const doc of docs) {
    const match = doc.content.match(/(?:author|autor|作者)\s*[=:：]\s*(.+)/i);
    if (match) {
      const a = match[1].trim().replace(/[.;,]+$/, '').trim();
      if (a.length > 1 && a.length < 80) return a;
    }
  }
  return defAuthor || '';
}

function extractDescription(docs: CharacterDocumentationFile[]): { text: string; sourceFile: string } {
  for (const doc of docs) {
    const lines = doc.content.replace(/\r/g, '').split('\n');
    let inSection = false;
    const descLines: string[] = [];

    for (const line of lines) {
      const t = line.trim();

      if (/^(enredo|description|história|historia|story|bio|profile)\s*[:：]/i.test(t) || /キャラ設定|プロフィール|設定/.test(t)) {
        inSection = true;
        const after = t.replace(/^.+?[:：]\s*/, '').trim();
        if (after && !/キャラ設定|プロフィール|設定/.test(after)) descLines.push(after);
        continue;
      }

      if (inSection) {
        if (/^\d+\./.test(t) || /^目次$/i.test(t) || /^更新履歴/.test(t) || /^作成者コメント/.test(t) || /^技[、,]/.test(t)) break;
        if (/^\.{3,}$/.test(t) || /^-{3,}$/.test(t) || /^={3,}$/.test(t)) continue;
        if (!t) {
          if (descLines.length > 0 && descLines[descLines.length - 1] !== '') descLines.push('');
          continue;
        }
        descLines.push(t);
      }
    }

    if (descLines.length > 0) {
      const fileName = doc.name.split('/').pop() || doc.name;
      return { text: descLines.join('\n').trim(), sourceFile: fileName };
    }
  }
  return { text: '', sourceFile: '' };
}

// ==================== MAIN: COPY EVERYTHING, CONVERT COMMANDS ====================

/**
 * Process a single documentation file.
 * Copies ALL content between the first move section and the end markers.
 * Converts command lines to MUGEN notation.
 * Wraps section headers in <#f0f000> tags.
 * Strips decorative lines (......) 
 * Strips ® bullets but keeps the text after them.
 */
function processDocFile(doc: CharacterDocumentationFile): { lines: string[]; sections: string[]; moveCount: number } {
  const text = doc.content.replace(/\t/g, '  ').replace(/\r/g, '');
  const rawLines = text.split('\n');
  const outputLines: string[] = [];
  const foundSections: string[] = [];
  let moveCount = 0;
  let inMoveArea = false;

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();

    // Skip empty lines but preserve spacing in output
    if (!trimmed) {
      if (inMoveArea) outputLines.push('');
      continue;
    }

    // Skip pure decoration lines (......, ------, ======, ASCII art)
    if (/^[.\-=*_~]{3,}$/.test(trimmed)) continue;
    if (/^[/\\|<>]{2,}/.test(trimmed) && trimmed.length > 5) continue;

    // Detect section headers
    const cleanForSection = trimmed.replace(/^[\d.\s]+/, '').replace(/[:\-*#\[\]()（）「」『』【】]/g, '').trim();
    let isSection = false;
    for (const sh of SECTION_HEADERS) {
      if (sh.regex.test(cleanForSection)) {
        inMoveArea = true;
        isSection = true;
        foundSections.push(sh.label);
        outputLines.push(`<#f0f000>:${sh.label}:</>`);
        break;
      }
    }
    if (isSection) continue;

    // End markers — stop copying
    if (inMoveArea) {
      if (/^cores?\s*:/i.test(trimmed) || /^enredo/i.test(trimmed) || 
          /^já\s*concluído/i.test(trimmed) || /^obrigado/i.test(trimmed) ||
          /^©©/i.test(trimmed)) {
        break;
      }
    }

    // Skip installation/meta lines before move area
    if (!inMoveArea) {
      if (SKIP_SECTIONS.some(p => p.test(trimmed))) continue;
      // Also skip if we haven't found any move section yet
      continue;
    }

    // We're in the move area — process the line

    // Strip ® • * bullets but keep the text
    let processed = trimmed.replace(/^[\u00AE\u24C7®•*►▸·→]+\s*/, '');

    // Apply arrow conversion to all lines
    const arrowified = convertLine(processed);
    if (isCommandLine(processed) || /\b[1-46-9]{2,}\s+[ABCXYZabcxyz]\b/.test(processed)) {
      outputLines.push(` ${isCommandLine(processed) ? convertCommand(processed) : arrowified}`);
      moveCount++;
    } else if (/pressione/i.test(processed) || /quando\s*(defender|atacado)/i.test(processed)) {
      outputLines.push(` ${arrowified}`);
      moveCount++;
    } else {
      outputLines.push(arrowified);
    }
  }

  return { lines: outputLines, sections: foundSections, moveCount };
}

// ==================== MAIN EXPORT ====================

export function extractMovelist(charData: MugenCharacterData, displayName: string, knownAs: string = ''): MovelistResult {
  const allDocs = (charData.documentationFiles || []);

  // ===== SMART FILE FILTERING =====
  // Skip files that are MUGEN engine internals (states, common, cns, config, AI, cmd)
  const SKIP_FILE_RE = /\b(st\d+|common\d*|cns|ai|cmd)\b/i;
  const isSkippableFile = (name: string) => {
    const fn = (name.split('/').pop() || '').toLowerCase();
    // Never skip files with "command", "move", "readme", "golpe", "manual" in the name
    if (/command|comando|move|golpe|readme|manual|leiame|leia.me|info|about|story|bio|profile|history|notes/i.test(fn)) return false;
    // Skip st1-st5, common, cns, config, AI files
    if (SKIP_FILE_RE.test(fn.replace(/\.[^.]+$/, ''))) return true;
    return false;
  };

  // All text-like docs (for description/author extraction — broad)
  const allTextDocs = allDocs.filter(d => /\.(txt|md|nfo|diz|log|doc|rtf|lst|me|dat)$/i.test(d.name) || /readme|story|bio|profile|history|about|author|info|notes|move|movelist|leiame|leia-me/i.test(d.name));

  // Priority 1: files with "command/comando/movelist/commandlist" in name
  const commandDocs = allTextDocs.filter(d => {
    const fn = (d.name.split('/').pop() || '').toLowerCase();
    return /command|comando|movelist|move.?list|golpe/i.test(fn);
  });

  // Priority 2: other text docs EXCLUDING state/common/cns/config
  const otherDocs = allTextDocs.filter(d => !isSkippableFile(d.name) && !commandDocs.includes(d));

  // For movelist extraction: use command docs first, then other docs
  const txtDocs = commandDocs.length > 0 ? commandDocs : otherDocs;
  // For description/author: use all non-skippable docs
  const descDocs = [...commandDocs, ...otherDocs];

  const txtFilesRead = txtDocs.map(doc => ({
    name: doc.name,
    length: doc.content.length,
    preview: doc.content.slice(0, 400),
  }));

  const author = extractAuthor(descDocs.length > 0 ? descDocs : allTextDocs, charData.def?.author || '');
  const descResult = extractDescription(descDocs.length > 0 ? descDocs : allTextDocs);
  const header = knownAs ? `${displayName} (${knownAs})` : displayName;
  const descriptionNeedsEnglish = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff]/.test(descResult.text);

  const descSource: 'local' | 'none' = descResult.text ? 'local' : 'none';
  const descDetails = descResult.text
    ? descriptionNeedsEnglish
      ? `Encontrado em ${descResult.sourceFile}; precisa traduzir/adaptar para inglês.`
      : `Encontrado em ${descResult.sourceFile}.`
    : 'Nenhuma descrição encontrada nos arquivos locais';

  // ===== PRIORITY 1: Existing movelist.dat file =====
  const movelistDatFile = allDocs.find(d => {
    const fn = (d.name.split('/').pop() || '').toLowerCase();
    return fn === 'movelist.dat';
  });

  if (movelistDatFile) {
    const rawContent = movelistDatFile.content.replace(/\r/g, '');
    const convertedLines = rawContent.split('\n').map(line => {
      let processed = convertLine(line);
      processed = formatMovelistDatSection(processed);
      return processed;
    });
    const convertedContent = convertedLines.join('\n').trim();

    let output = `<#f0f000>:${header}:</>\n\n`;
    if (author) output += `Autor: ${author}\n\n`;
    if (descResult.text && !descriptionNeedsEnglish) {
      // Local description goes at the end, before "End of Commands"
    }
    output += STANDARD_CONTROLS + '\n\n';
    output += convertedContent + '\n\n';
    if (descResult.text && !descriptionNeedsEnglish) {
      output += `<#f0f000>:Description / Story:</>\n\n`;
      output += `${wordWrap(descResult.text)}\n\n`;
    }
    if (!output.includes('- End of Commands -')) {
      output += '- End of Commands -\n';
    }

    const moveCount = (convertedContent.match(/\^[A-Z]/g) || []).length;
    return {
      movelistDat: output,
      confidence: 95,
      needsInternetDescription: true, // ALWAYS search web for knownAs + merge info
      debug: {
        txtFilesRead,
        extractedMovesCount: moveCount,
        extractedSections: ['movelist.dat (arquivo original)'],
        fallbackReason: '',
        fallbackUsed: 'none' as const,
        descriptionSource: descSource,
        descriptionDetails: descDetails + ' | Usado movelist.dat original do ZIP.',
      },
    };
  }

  // ===== PRIORITY 2: TXT documentation files =====
  let allOutputLines: string[] = [];
  let totalMoves = 0;
  let allSections: string[] = [];

  for (const doc of txtDocs) {
    const result = processDocFile(doc);
    if (result.lines.length > 0) {
      allOutputLines.push(...result.lines);
      totalMoves += result.moveCount;
      allSections.push(...result.sections);
    }
  }

  if (allOutputLines.length > 0) {
    let output = `<#f0f000>:${header}:</>\n\n`;
    if (author) output += `Autor: ${author}\n\n`;
    if (descResult.text && !descriptionNeedsEnglish) {
      // Local description goes at the end, before "End of Commands"
    }
    output += STANDARD_CONTROLS + '\n\n';

    const cleaned: string[] = [];
    let lastEmpty = false;
    for (const line of allOutputLines) {
      if (line === '') {
        if (!lastEmpty) cleaned.push('');
        lastEmpty = true;
      } else {
        cleaned.push(line);
        lastEmpty = false;
      }
    }

    output += cleaned.join('\n') + '\n\n';
    if (descResult.text && !descriptionNeedsEnglish) {
      output += `<#f0f000>:Description / Story:</>\n\n`;
      output += `${wordWrap(descResult.text)}\n\n`;
    }
    output += '- End of Commands -\n';

    return {
      movelistDat: output,
      confidence: 90,
      needsInternetDescription: true, // ALWAYS search web for knownAs + merge info
      debug: {
        txtFilesRead,
        extractedMovesCount: totalMoves,
        extractedSections: [...new Set(allSections)],
        fallbackReason: '',
        fallbackUsed: 'none',
        descriptionSource: descSource,
        descriptionDetails: descDetails,
      },
    };
  }

  if (charData.cmd?.commands && charData.cmd.commands.length > 0) {
    const EXCLUDED_NAMES = new Set([
      'a','b','c','x','y','z','s','start',
      'holdfwd','holdback','holdup','holddown',
      'holdb','hold_x','hold_y','hold_c','holdx','holdy','holdz','holda','holdc',
      'up','down','fwd','back','rup','lup','recovery','throw','superjump',
      'blocking','supercombo','super2','super3'
    ]);
    const AI_NAME_RE = /^(AI_?\d+|cpu\d+)$/i;
    const SYSTEM_NAME_RE = /^(FF|BB|GC_\w+|QCF_\w+|QCB_\w+|HCB_\w+|DD_\w+|RDP_\w+|upper_\w+|down_\w+|sumodrop_\w+|sumobump_\w+)$/i;
    const BUTTONS = new Set(['a','b','c','x','y','z','s']);

    const realMoves = charData.cmd.commands.filter(cmd => {
      if (!cmd.command || !cmd.name) return false;
      const rawName = cmd.name.trim();
      const nameLower = rawName.toLowerCase();
      if (AI_NAME_RE.test(rawName)) return false;
      if (EXCLUDED_NAMES.has(nameLower)) return false;
      if (SYSTEM_NAME_RE.test(rawName)) return false;
      const cleanedCmd = cmd.command.replace(/[~$/]/g, '');
      const parts = cleanedCmd.split(/[,+]/).map(p => p.trim()).filter(Boolean);
      // In MUGEN CMD: uppercase = direction, lowercase = button
      const hasButton = parts.some(p => BUTTONS.has(p.toLowerCase()) && p === p.toLowerCase());
      const hasDir = parts.some(p => ['U','D','F','B','UF','UB','DF','DB'].includes(p.toUpperCase()) && p === p.toUpperCase());
      return hasButton && hasDir;
    });

    if (realMoves.length > 0) {
      let output = `<#f0f000>:${header}:</>\n\n`;
      if (author) output += `Autor: ${author}\n\n`;
      output += STANDARD_CONTROLS + '\n\n';
      output += `<#f0f000>:COMANDOS (do .cmd):</>\n`;
      for (const cmd of realMoves) {
        output += ` ${convertCommand(cmd.command)}    ${cmd.name}\n`;
      }
      output += '\n- End of Commands -\n';

      return {
        movelistDat: output,
        confidence: 50,
        needsInternetDescription: true,
        debug: {
          txtFilesRead,
          extractedMovesCount: realMoves.length,
          extractedSections: [],
          fallbackReason: txtDocs.length === 0
            ? 'Nenhum arquivo de documentação legível foi encontrado no ZIP.'
            : 'Nenhuma seção de golpes reconhecida nos arquivos de documentação.',
          fallbackUsed: 'cmd',
          descriptionSource: 'none',
          descriptionDetails: 'Nenhuma descrição local útil. Busca externa será tentada.',
        },
      };
    }
  }

  return {
    movelistDat: `<#f0f000>:${header}:</>\n\n${author ? `Autor: ${author}\n\n` : ''}${STANDARD_CONTROLS}\n\nNenhum golpe encontrado.\n\n- End of Commands -\n`,
    confidence: 0,
    needsInternetDescription: true,
    debug: {
      txtFilesRead,
      extractedMovesCount: 0,
      extractedSections: [],
      fallbackReason: 'Sem .txt e sem .cmd.',
      fallbackUsed: 'empty',
      descriptionSource: 'none',
      descriptionDetails: 'Nenhuma descrição encontrada.',
    },
  };
}

/**
 * Inject an internet-sourced description into an existing movelist result.
 */
export function injectInternetDescription(result: MovelistResult, description: string, source: string): MovelistResult {
  const lines = result.movelistDat.split('\n');
  // Insert description BEFORE "- End of Commands -" so commands come first
  let insertIdx = lines.length;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].trim() === '- End of Commands -') { insertIdx = i; break; }
  }

  const wrappedDesc = wordWrap(description);
  // Remove existing local description section if present (web version replaces it)
  let cleanedLines = [...lines];
  const existingDescIdx = cleanedLines.findIndex(l => l.includes('<#f0f000>:Description / Story:</>'));
  if (existingDescIdx !== -1) {
    // Find how far the existing description goes (until next section or end-of-commands)
    let endIdx = existingDescIdx + 1;
    while (endIdx < cleanedLines.length && !cleanedLines[endIdx].includes('<#f0f000>') && cleanedLines[endIdx].trim() !== '- End of Commands -') {
      endIdx++;
    }
    cleanedLines.splice(existingDescIdx, endIdx - existingDescIdx);
  }

  // Find insert point (before "- End of Commands -")
  let insertIdx = cleanedLines.length;
  for (let i = cleanedLines.length - 1; i >= 0; i--) {
    if (cleanedLines[i].trim() === '- End of Commands -') { insertIdx = i; break; }
  }

  const descBlock = `\n<#f0f000>:Description / Story:</>\n\n${wrappedDesc}\n`;
  cleanedLines.splice(insertIdx, 0, descBlock);

  return {
    ...result,
    movelistDat: cleanedLines.join('\n'),
    needsInternetDescription: false,
    debug: {
      ...result.debug,
      descriptionSource: 'internet',
      descriptionDetails: `Buscado via IA. Fonte: ${source}`,
    },
  };
}
