/**
 * MOVELIST EXTRACTOR — Deterministic client-side movelist parser
 * 
 * Outputs in native MUGEN movelist.dat format:
 *   _QCF ^X                  Nome do Golpe (variação)
 * 
 * REGRAS:
 * 1. Lê TODOS os arquivos de documentação procurando seções de golpes
 * 2. Se não achar → usa nomes técnicos do .cmd
 * 3. NUNCA inventa nomes de golpes
 * 4. Extrai autor, descrição, e todas as seções do TXT
 */

import type { MugenCharacterData, MugenCommand, CharacterDocumentationFile } from '@/lib/mugenParser';

// ==================== TYPES ====================

export interface MovelistDebugInfo {
  txtFilesRead: Array<{ name: string; length: number; preview: string }>;
  extractedMovesCount: number;
  extractedSections: string[];
  fallbackReason: string;
  fallbackUsed: 'none' | 'cmd' | 'empty';
}

export interface MovelistResult {
  movelistDat: string;
  confidence: number;
  debug: MovelistDebugInfo;
}

// ==================== COMMAND SEQUENCE RECOGNITION ====================

/**
 * Multi-direction sequences → MUGEN notation
 * Order matters: longer sequences MUST come first
 */
const SEQUENCE_MAP: Array<{ pattern: string[]; notation: string }> = [
  // Double motions (supers)
  { pattern: ['D','DF','F','D','DF','F'], notation: '_QCF_QCF' },
  { pattern: ['D','DB','B','D','DB','B'], notation: '_QCB_QCB' },
  // Single motions
  { pattern: ['D','DF','F'], notation: '_QCF' },
  { pattern: ['D','DB','B'], notation: '_QCB' },
  { pattern: ['F','D','DF'], notation: '_DSF' },  // Dragon Punch / DP
  { pattern: ['B','D','DB'], notation: '_DSB' },  // Reverse DP
  { pattern: ['B','DB','D','DF','F'], notation: '_HCF' },
  { pattern: ['F','DF','D','DB','B'], notation: '_HCB' },
  { pattern: ['F','D','DB','B'], notation: '_FQCB' },
  // Doubles
  { pattern: ['F','F'], notation: '_F_F' },
  { pattern: ['B','B'], notation: '_B_B' },
  { pattern: ['D','D'], notation: '_D_D' },
  { pattern: ['U','U'], notation: '_U_U' },
  { pattern: ['D','U'], notation: '_D_U' },
  // Singles
  { pattern: ['D'], notation: '_D' },
  { pattern: ['U'], notation: '_U' },
  { pattern: ['F'], notation: '_F' },
  { pattern: ['B'], notation: '_B' },
  { pattern: ['DF'], notation: '_DF' },
  { pattern: ['DB'], notation: '_DB' },
  { pattern: ['UF'], notation: '_UF' },
  { pattern: ['UB'], notation: '_UB' },
];

/** Button → MUGEN caret notation */
const BUTTON_MAP: Record<string, string> = {
  'x': '^X', 'y': '^Y', 'z': '^Z',
  'a': '^A', 'b': '^B', 'c': '^C',
  's': 'Start',
};

// ==================== SECTION DETECTION ====================

const MOVE_SECTION_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /golpes?\s*especiais?/i, label: 'GOLPES ESPECIAIS' },
  { regex: /special\s*(?:attacks?|moves?)/i, label: 'GOLPES ESPECIAIS' },
  { regex: /hypers?/i, label: 'HYPERS' },
  { regex: /hyper\s*(?:attacks?|moves?|specials?)/i, label: 'HYPERS' },
  { regex: /super\s*(?:attacks?|moves?|specials?)/i, label: 'SUPER MOVES' },
  { regex: /ex\s*motions?/i, label: 'EX MOTIONS' },
  { regex: /extras?/i, label: 'EXTRAS' },
  { regex: /command\s*(?:list|moves?)/i, label: 'MOVIMENTOS' },
  { regex: /move\s*list/i, label: 'MOVIMENTOS' },
  { regex: /movimentos?\s*(?:especiais?|básicos?)/i, label: 'MOVIMENTOS' },
  { regex: /golpes?\s*básicos?/i, label: 'GOLPES BÁSICOS' },
  { regex: /basic\s*attacks?/i, label: 'GOLPES BÁSICOS' },
  { regex: /controls?/i, label: 'CONTROLES' },
  { regex: /controles?/i, label: 'CONTROLES' },
  { regex: /commands?/i, label: 'COMANDOS' },
  { regex: /comandos?/i, label: 'COMANDOS' },
  { regex: /ataques?\s*(?:especiais?|super|hiper)/i, label: 'GOLPES ESPECIAIS' },
  { regex: /técnicas?\s*extras?/i, label: 'TÉCNICAS EXTRAS' },
];

/** Lines that END a move section */
const SECTION_END_PATTERNS = [
  /^cores?\s*:/i,
  /^enredo/i,
  /^instalação/i,
  /^install/i,
  /^credits?/i,
  /^créditos?/i,
  /^obrigado/i,
  /^thanks/i,
  /^já\s*concluído/i,
  /^changelog/i,
  /^history/i,
  /^\.{3,}$/,      // line of dots ......
  /^-{3,}$/,       // line of dashes ------
  /^={3,}$/,        // line of equals ======
];

// ==================== COMMAND PARSING ====================

/**
 * Normalize raw text: replace tabs with spaces, remove \r
 */
function normalizeText(txt: string): string {
  return txt.replace(/\t/g, ' ').replace(/\r/g, '');
}

/**
 * Check if a line contains a MUGEN command pattern
 * e.g. "D, DF, F+X" or "b+c" or "pressione" or "quando"
 */
function isCommandLine(line: string): boolean {
  // Direction sequences with commas: D, DF, F
  if (/[DBFU]\s*,\s*[DBFU]/i.test(line)) return true;
  // Direction+button: F+X, DF+A
  if (/[DBFU]+\s*\+\s*[ABCXYZabcxyz]/i.test(line)) return true;
  // Button combos: b+c, X+Y
  if (/^[abcxyz]\s*\+\s*[abcxyz]$/i.test(line)) return true;
  // Standalone button: just "b" or "^X"
  if (/^\^?[ABCXYZabcxyz]$/.test(line.trim())) return true;
  // Portuguese special: "pressione", "quando defender/atacado"
  if (/pressione/i.test(line)) return true;
  if (/quando\s*(defender|atacado)/i.test(line)) return true;
  // Direction+button without comma: B+b, F+c
  if (/^[BFUD]+\+[abcxyz]$/i.test(line.trim())) return true;
  return false;
}

/**
 * Convert a raw command string like "D, DF, F+X" to MUGEN notation "_QCF ^X"
 * Also handles "F, D, DF+Y" → "_DSF ^Y", "b+c" → "^B+^C", etc.
 */
function convertToMugenNotation(raw: string): string {
  let cleaned = raw.trim();
  
  // Remove comments like ;(vale no ar) but keep note
  const commentMatch = cleaned.match(/;\s*\((.+?)\)/);
  const commentNote = commentMatch ? ` (${commentMatch[1]})` : '';
  cleaned = cleaned.replace(/;.*$/, '').trim();

  // Handle special text commands
  if (/pressione/i.test(cleaned)) return cleaned;
  if (/quando/i.test(cleaned)) return cleaned;

  // Split by + to separate direction part from button part
  // Handle cases like "D, DF, F+X" and "B+b" and "b+c"
  let directionPart = '';
  let buttonPart = '';

  // Find the last + that separates directions from button
  // "D, DF, F+X" → dirs="D, DF, F", btn="X"
  // "B+b" → dir="B", btn="b"  
  // "b+c" → no direction, just buttons
  
  const plusIndex = cleaned.lastIndexOf('+');
  if (plusIndex > 0) {
    const left = cleaned.substring(0, plusIndex).trim();
    const right = cleaned.substring(plusIndex + 1).trim();
    
    // Check if left side has direction components (contains comma or is a direction letter)
    if (left.includes(',') || /^[DBFU]{1,2}$/i.test(left)) {
      directionPart = left;
      buttonPart = right;
    } else {
      // Could be button+button like b+c or x+y
      const leftBtn = BUTTON_MAP[left.toLowerCase()];
      const rightBtn = BUTTON_MAP[right.toLowerCase()];
      if (leftBtn && rightBtn) {
        return `${leftBtn}+${rightBtn}${commentNote}`;
      }
      // Fallback: treat as direction+button
      directionPart = left;
      buttonPart = right;
    }
  } else {
    // No + sign — could be standalone direction or button
    const btn = BUTTON_MAP[cleaned.toLowerCase()];
    if (btn) return btn + commentNote;
    directionPart = cleaned;
  }

  // Parse directions from comma-separated list
  const dirTokens = directionPart
    .split(',')
    .map(d => d.trim().toUpperCase())
    .filter(d => d.length > 0);

  // Match direction sequence against known patterns
  let mugenDir = '';
  let remaining = [...dirTokens];

  while (remaining.length > 0) {
    let matched = false;
    for (const seq of SEQUENCE_MAP) {
      if (remaining.length >= seq.pattern.length) {
        const slice = remaining.slice(0, seq.pattern.length);
        if (slice.every((d, i) => d === seq.pattern[i])) {
          mugenDir += seq.notation;
          remaining = remaining.slice(seq.pattern.length);
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      // Unknown direction token — emit as-is with underscore
      mugenDir += `_${remaining.shift()}`;
    }
  }

  // Convert button
  const mugenBtn = buttonPart ? (BUTTON_MAP[buttonPart.toLowerCase()] || `^${buttonPart.toUpperCase()}`) : '';

  // Combine
  const parts = [mugenDir, mugenBtn].filter(Boolean);
  return parts.join(' ') + commentNote;
}

// ==================== METADATA EXTRACTION ====================

/**
 * Extract author from documentation files or .def
 */
function extractAuthor(docs: CharacterDocumentationFile[], defAuthor: string): string {
  // Try docs first
  for (const doc of docs) {
    const match = doc.content.match(/(?:author|autor)\s*[=:]\s*(.+)/i);
    if (match) {
      const author = match[1].trim().replace(/[.;,]+$/, '').trim();
      if (author.length > 1 && author.length < 80) return author;
    }
  }
  return defAuthor || '';
}

/**
 * Extract description/enredo from documentation files
 */
function extractDescription(docs: CharacterDocumentationFile[]): string {
  for (const doc of docs) {
    const lines = normalizeText(doc.content).split('\n');
    let inEnredo = false;
    const descLines: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (/^enredo\s*:/i.test(trimmed) || /^description\s*:/i.test(trimmed) || /^história\s*:/i.test(trimmed)) {
        inEnredo = true;
        // Grab text after the colon on same line
        const after = trimmed.replace(/^.+?:\s*/, '').trim();
        if (after) descLines.push(after);
        continue;
      }
      if (inEnredo) {
        if (!trimmed || /^\.{3,}$/.test(trimmed) || /^-{3,}$/.test(trimmed)) break;
        descLines.push(trimmed);
      }
    }
    if (descLines.length > 0) {
      // Limit to ~200 chars
      const full = descLines.join(' ');
      return full.length > 200 ? full.slice(0, 197) + '...' : full;
    }
  }
  return '';
}

// ==================== MOVE EXTRACTION ====================

interface ExtractedMove {
  name: string;
  variation: string;
  rawCommand: string;
  mugenCommand: string;
  section: string;
}

/**
 * Main extraction: reads ALL txt docs, finds move sections, parses blocks
 * 
 * Block format:
 *   ® Move Name
 *     variation (curto/médio/forte)
 *     D, DF, F+X
 * 
 * Also handles single-line: "Move Name    B+b"
 * And: "Move Name = D, DF, F+X"
 */
function extractMovesFromDocs(docs: CharacterDocumentationFile[]): ExtractedMove[] {
  const moves: ExtractedMove[] = [];

  for (const doc of docs) {
    const text = normalizeText(doc.content);
    const lines = text.split('\n');
    
    let currentSection = '';
    let inMoveSection = false;
    let currentMoveName = '';
    let currentVariation = '';

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      
      if (!trimmed) {
        // Empty line — don't reset move name, blocks can have gaps
        continue;
      }

      // Skip decorative lines (dots, dashes, equals, ASCII art)
      if (/^[.\-=*_~]{3,}$/.test(trimmed)) continue;
      if (/^[/\\|<>]{2,}/.test(trimmed)) continue;

      // Check for section END
      if (SECTION_END_PATTERNS.some(p => p.test(trimmed))) {
        inMoveSection = false;
        currentMoveName = '';
        currentVariation = '';
        continue;
      }

      // Check for section HEADER
      const strippedLine = trimmed.replace(/[<>#\[\]=\-*/:{}()®©]/g, '').trim();
      let matchedSection = '';
      for (const sp of MOVE_SECTION_PATTERNS) {
        if (sp.regex.test(strippedLine)) {
          matchedSection = sp.label;
          break;
        }
      }

      if (matchedSection) {
        currentSection = matchedSection;
        inMoveSection = true;
        currentMoveName = '';
        currentVariation = '';
        continue;
      }

      if (!inMoveSection) continue;

      // ® Move Name or • Move Name or - Move Name
      // Handle various encodings of ® (U+00AE, U+24C7, etc.) and other bullet chars
      const moveNameMatch = trimmed.match(/^[\u00AE\u24C7\u00A9®•*\-►▸·→]\s*(.+)$/);
      if (moveNameMatch) {
        currentMoveName = moveNameMatch[1].trim();
        // Remove trailing parenthetical that's part of the name, keep it
        currentVariation = '';
        continue;
      }

      // If we have a current move name, look for variation or command
      if (currentMoveName) {
        // Is this a command line?
        if (isCommandLine(trimmed)) {
          const mugen = convertToMugenNotation(trimmed);
          const fullName = currentVariation
            ? `${currentMoveName} (${currentVariation})`
            : currentMoveName;
          moves.push({
            name: fullName,
            variation: currentVariation,
            rawCommand: trimmed,
            mugenCommand: mugen,
            section: currentSection || 'MOVIMENTOS',
          });
          currentVariation = '';
          continue;
        }

        // Is this a variation label? (curto, médio, forte, fraco, perto, longe, etc.)
        const varMatch = trimmed.match(/^(curto|médio|medio|longo|forte|fraco|moderado|perto|longe)\s*(?:alcance)?$/i);
        if (varMatch) {
          currentVariation = varMatch[0].trim();
          continue;
        }

        // Special text commands: "pressione X quando defender"
        if (/pressione|quando/i.test(trimmed)) {
          moves.push({
            name: currentMoveName,
            variation: '',
            rawCommand: trimmed,
            mugenCommand: trimmed,
            section: currentSection || 'MOVIMENTOS',
          });
          continue;
        }
      }

      // No current move name — try to detect patterns without ® prefix
      // Pattern: "Move Name    B+b" (name followed by spaces then command)
      const singleLineMatch = trimmed.match(/^(.+?)\s{2,}(.+)$/);
      if (singleLineMatch) {
        const name = singleLineMatch[1].trim().replace(/^[-*•·▸►→]+\s*/, '');
        const cmd = singleLineMatch[2].trim();
        if (name.length > 1 && name.length < 60 && isCommandLine(cmd)) {
          moves.push({
            name,
            variation: '',
            rawCommand: cmd,
            mugenCommand: convertToMugenNotation(cmd),
            section: currentSection || 'MOVIMENTOS',
          });
          continue;
        }
      }

      // Pattern: "Name = command" or "Name: command"
      const eqMatch = trimmed.match(/^(.+?)\s*[=:]\s*(.+)$/);
      if (eqMatch) {
        const name = eqMatch[1].trim();
        const cmd = eqMatch[2].trim();
        if (name.length > 1 && name.length < 60 && isCommandLine(cmd)) {
          moves.push({
            name,
            variation: '',
            rawCommand: cmd,
            mugenCommand: convertToMugenNotation(cmd),
            section: currentSection || 'MOVIMENTOS',
          });
          continue;
        }
      }

      // Capitalized line that could be a new move name (without ® prefix)
      // Only if next line is a command or variation
      // NEVER treat known variation words as move names
      const VARIATION_WORDS = /^(curto|médio|medio|longo|forte|fraco|moderado|perto|longe)(\s+alcance)?$/i;
      if (/^[A-ZÀ-Ú]/.test(trimmed) && trimmed.length > 2 && trimmed.length < 60 
          && !isCommandLine(trimmed) && !VARIATION_WORDS.test(trimmed)) {
        const nextLine = (lines[i + 1] || '').trim();
        if (isCommandLine(nextLine) || VARIATION_WORDS.test(nextLine)) {
          currentMoveName = trimmed.replace(/^[-*•·▸►→]+\s*/, '').trim();
          currentVariation = '';
        }
      }
    }
  }

  return moves;
}

// ==================== OUTPUT BUILDING ====================

function padRight(str: string, len: number): string {
  return str + ' '.repeat(Math.max(0, len - str.length));
}

/**
 * Build movelist.dat from documented moves (TXT files)
 */
function buildMovelistFromDocs(
  moves: ExtractedMove[],
  displayName: string,
  author: string,
  description: string,
): string {
  let output = '';

  // Header
  output += `<#f0f000>:${displayName}:</>\n\n`;

  // Author
  if (author) {
    output += `Autor: ${author}\n\n`;
  }

  // Description
  if (description) {
    output += `<#f0f000>:Descrição:</>\n\n`;
    output += `${description}\n\n`;
  }

  // Group moves by section, preserving order
  const sectionOrder: string[] = [];
  const sections = new Map<string, ExtractedMove[]>();
  
  for (const move of moves) {
    const key = move.section || 'MOVIMENTOS';
    if (!sections.has(key)) {
      sectionOrder.push(key);
      sections.set(key, []);
    }
    sections.get(key)!.push(move);
  }

  for (const section of sectionOrder) {
    const sectionMoves = sections.get(section)!;
    output += `<#f0f000>:${section}:</>\n`;
    for (const move of sectionMoves) {
      output += ` ${padRight(move.mugenCommand, 25)} ${move.name}\n`;
    }
    output += '\n';
  }

  output += '- End of Commands -\n';
  return output;
}

/**
 * Build movelist.dat from .cmd commands as technical fallback
 */
function buildMovelistFromCmd(commands: MugenCommand[], displayName: string): string {
  // Group by complexity
  const basics: MugenCommand[] = [];
  const specials: MugenCommand[] = [];
  const supers: MugenCommand[] = [];

  for (const cmd of commands) {
    const notation = cmd.command.toLowerCase();
    const partCount = cmd.command.split(',').length;
    if (partCount >= 6) {
      supers.push(cmd);
    } else if (notation.includes('qcf') || notation.includes('qcb') || 
               notation.includes('hcf') || notation.includes('hcb') || partCount >= 3) {
      specials.push(cmd);
    } else {
      basics.push(cmd);
    }
  }

  let output = `<#f0f000>:${displayName}:</>\n\n`;

  if (basics.length > 0) {
    output += `<#f0f000>:GOLPES BÁSICOS:</>\n`;
    for (const cmd of basics) {
      const mugen = convertToMugenNotation(cmd.command);
      output += ` ${padRight(mugen, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  if (specials.length > 0) {
    output += `<#f0f000>:GOLPES ESPECIAIS:</>\n`;
    for (const cmd of specials) {
      const mugen = convertToMugenNotation(cmd.command);
      output += ` ${padRight(mugen, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  if (supers.length > 0) {
    output += `<#f0f000>:HYPERS:</>\n`;
    for (const cmd of supers) {
      const mugen = convertToMugenNotation(cmd.command);
      output += ` ${padRight(mugen, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  output += '- End of Commands -\n';
  return output;
}

// ==================== MAIN EXPORT ====================

/**
 * MAIN: Extract movelist deterministically from local files
 */
export function extractMovelist(charData: MugenCharacterData, displayName: string, knownAs: string = ''): MovelistResult {
  const txtDocs = (charData.documentationFiles || []).filter(
    (doc) => doc.name.toLowerCase().endsWith('.txt')
  );

  const txtFilesRead = txtDocs.map((doc) => ({
    name: doc.name,
    length: doc.content.length,
    preview: doc.content.slice(0, 400),
  }));

  // Extract metadata
  const author = extractAuthor(
    charData.documentationFiles || [],
    charData.def?.author || ''
  );
  const description = extractDescription(txtDocs);

  // STEP 1: Extract from documentation TXT files
  const extractedMoves = extractMovesFromDocs(txtDocs);
  const extractedSections = [...new Set(extractedMoves.map((m) => m.section).filter(Boolean))];

  if (extractedMoves.length > 0) {
    const header = knownAs ? `${displayName} (${knownAs})` : displayName;
    return {
      movelistDat: buildMovelistFromDocs(extractedMoves, header, author, description),
      confidence: 90,
      debug: {
        txtFilesRead,
        extractedMovesCount: extractedMoves.length,
        extractedSections,
        fallbackReason: '',
        fallbackUsed: 'none',
      },
    };
  }

  // STEP 2: Fallback to .cmd
  if (charData.cmd?.commands && charData.cmd.commands.length > 0) {
    return {
      movelistDat: buildMovelistFromCmd(charData.cmd.commands, displayName),
      confidence: 50,
      debug: {
        txtFilesRead,
        extractedMovesCount: 0,
        extractedSections: [],
        fallbackReason: txtDocs.length === 0
          ? 'Nenhum arquivo .txt foi encontrado no ZIP.'
          : 'Arquivos .txt foram lidos, mas nenhum padrão de golpe foi reconhecido neles.',
        fallbackUsed: 'cmd',
      },
    };
  }

  // STEP 3: Nothing found
  return {
    movelistDat: `<#f0f000>:${displayName}:</>\n\nNenhum golpe encontrado nos arquivos.\n\n- End of Commands -\n`,
    confidence: 0,
    debug: {
      txtFilesRead,
      extractedMovesCount: 0,
      extractedSections: [],
      fallbackReason: txtDocs.length === 0
        ? 'Nenhum arquivo .txt e nenhum CMD disponível.'
        : 'Os .txt foram lidos mas não geraram golpes e não existe CMD para fallback.',
      fallbackUsed: 'empty',
    },
  };
}
