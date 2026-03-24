/**
 * MOVELIST EXTRACTOR — Deterministic client-side movelist parser
 * 
 * REGRA ABSOLUTA:
 * 1. Lê TODOS os arquivos de documentação procurando seções de golpes
 * 2. Se não achar → usa nomes técnicos do .cmd
 * 3. NUNCA inventa nomes de golpes
 * 
 * Formata com setas: ↓ ↘ → etc.
 */

import type { MugenCharacterData, MugenCommand, CharacterDocumentationFile } from '@/lib/mugenParser';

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

// Notation → arrow/button symbols
const NOTATION_MAP: Record<string, string> = {
  'D': '↓', 'U': '↑', 'F': '→', 'B': '←',
  'DF': '↘', 'DB': '↙', 'UF': '↗', 'UB': '↖',
  'QCF': '↓↘→', 'QCB': '↓↙←', 'HCF': '←↙↓↘→', 'HCB': '→↘↓↙←',
  'DSF': '→↓↘', 'DSB': '←↓↙',
  'DU': '↓↑', 'DD': '↓↓', 'FF': '→→', 'BB': '←←',
};

const BUTTON_MAP: Record<string, string> = {
  'a': 'LP', 'b': 'LK', 'c': 'HP',
  'x': 'MP', 'y': 'MK', 'z': 'HK',
  's': 'Start',
};

// Section headers that indicate move lists in documentation
const MOVE_SECTION_PATTERNS = [
  /golpes?\s*especiais?/i,
  /special\s*(?:attacks?|moves?)/i,
  /super\s*(?:attacks?|moves?|specials?)/i,
  /hypers?/i,
  /hyper\s*(?:attacks?|moves?|specials?)/i,
  /ataques?\s*(?:especiais?|super|hiper)/i,
  /command\s*(?:list|moves?)/i,
  /move\s*list/i,
  /movimentos?\s*especiais?/i,
  /controls?/i,
  /controles?/i,
  /commands?/i,
  /comandos?/i,
  /basic\s*attacks?/i,
  /ex\s*motions?/i,
  /extras?/i,
];

// Patterns that end a move section (like "Cores:", "Enredo:", "Instalação:")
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
  /^\.{3,}/,  // line of dots like ......
];

interface DocumentedMove {
  name: string;
  command: string;
  section: string;
}

/**
 * Check if a line looks like a MUGEN command: D, DF, F+X or similar
 */
function looksLikeCommand(line: string): boolean {
  // Must contain direction letters separated by commas: D, DF, F etc.
  // Or button combos like b+c, X+Y
  return /[DBFU]\s*,\s*[DBFU]/i.test(line) ||
         /[DBFU]\s*\+\s*[ABCXYZ]/i.test(line) ||
         /[abcxyz]\s*\+\s*[abcxyz]/i.test(line) ||
         /pressione/i.test(line) ||
         /quando\s*(defender|atacado)/i.test(line);
}

/**
 * Convert comma-separated MUGEN command to arrow notation
 * e.g. "D, DF, F+X" → "↓↘→+MP"
 */
function convertCommandToArrows(raw: string): string {
  let result = raw.trim();
  
  // Remove comments like ;(vale no ar)
  result = result.replace(/;.*$/, '').trim();
  
  // Split by comma, process each part
  const parts = result.split(',').map(p => p.trim());
  const converted: string[] = [];
  
  for (const part of parts) {
    // Check if part has a + (direction+button combo)
    if (part.includes('+')) {
      const [dirPart, btnPart] = part.split('+').map(s => s.trim());
      const dir = NOTATION_MAP[dirPart.toUpperCase()] || dirPart;
      const btn = BUTTON_MAP[btnPart.toLowerCase()] || btnPart.toUpperCase();
      converted.push(`${dir}+${btn}`);
    } else {
      // Pure direction
      const upper = part.toUpperCase();
      converted.push(NOTATION_MAP[upper] || part);
    }
  }
  
  return converted.join(' ');
}

/**
 * Parse documentation files using BLOCK format:
 * ® Move Name (optional subtitle)
 *    variação (curto/médio/forte/fraco)
 *    D, DF, F+X
 * 
 * Also handles single-line formats.
 */
function extractMovesFromDocumentation(docs: CharacterDocumentationFile[]): DocumentedMove[] {
  const moves: DocumentedMove[] = [];

  for (const doc of docs) {
    const lines = doc.content.split('\n');
    let currentSection = '';
    let inMoveSection = false;
    let currentMoveName = '';
    let currentVariation = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Check for section end
      if (SECTION_END_PATTERNS.some(p => p.test(line))) {
        inMoveSection = false;
        currentMoveName = '';
        currentVariation = '';
        continue;
      }

      // Line of dots/dashes = divider, skip
      if (/^[.\-=*_]{3,}$/.test(line)) continue;

      // Check if this line is a section header
      const strippedLine = line.replace(/[<>#\[\]=\-*/:{}()®©]/g, '').trim();
      const isHeader = MOVE_SECTION_PATTERNS.some(p => p.test(strippedLine));
      
      if (isHeader) {
        currentSection = strippedLine;
        inMoveSection = true;
        currentMoveName = '';
        currentVariation = '';
        continue;
      }

      if (!inMoveSection) continue;

      // ® Move Name or "Move Name" at start of block
      const moveNameMatch = line.match(/^[®•*-]\s*(.+)$/);
      if (moveNameMatch) {
        currentMoveName = moveNameMatch[1].trim();
        currentVariation = '';
        continue;
      }

      // If we have a current move name, look for command or variation
      if (currentMoveName) {
        if (looksLikeCommand(line)) {
          const cmd = convertCommandToArrows(line);
          const fullName = currentVariation
            ? `${currentMoveName} (${currentVariation})`
            : currentMoveName;
          moves.push({
            name: fullName,
            command: cmd,
            section: currentSection || 'Moves',
          });
          currentVariation = '';
          continue;
        }
        
        // Check if it's a variation label (curto, médio, forte, fraco, perto, etc.)
        const variationMatch = line.match(/^(curto|médio|medio|longo|forte|fraco|moderado|perto|longe)\s*(?:alcance)?$/i);
        if (variationMatch) {
          currentVariation = variationMatch[0].trim();
          continue;
        }

        // Check for "description then command on same line" like "pressione X quando defender"
        if (/pressione|quando/i.test(line)) {
          moves.push({
            name: `${currentMoveName}`,
            command: line,
            section: currentSection || 'Moves',
          });
          continue;
        }
      }

      // No current move name — check for standalone patterns
      // "Agarramento com b (estilo Ryu)" or "Chute duplo   B+b"
      if (inMoveSection) {
        // Try single-line: "Move Name    command" 
        const singleLineMatch = line.match(/^(.+?)\s{2,}(.+)$/);
        if (singleLineMatch) {
          const name = singleLineMatch[1].trim();
          const cmd = singleLineMatch[2].trim();
          if (name.length > 1 && name.length < 60 && looksLikeCommand(cmd)) {
            moves.push({
              name,
              command: convertCommandToArrows(cmd),
              section: currentSection || 'Moves',
            });
            continue;
          }
        }

        // "Name = command" or "Name: command"  
        const eqMatch = line.match(/^(.+?)\s*[=:]\s*(.+)$/);
        if (eqMatch) {
          const name = eqMatch[1].trim();
          const cmd = eqMatch[2].trim();
          if (name.length > 1 && name.length < 60 && looksLikeCommand(cmd)) {
            moves.push({
              name,
              command: convertCommandToArrows(cmd),
              section: currentSection || 'Moves',
            });
            continue;
          }
        }

        // Standalone line with description like "Agarramento com b"
        const standaloneMatch = line.match(/^([A-ZÀ-Ú].{2,50}?)\s+([ABCXYZ])\s*$/i);
        if (!standaloneMatch) {
          // Could be a new move name without ® prefix (capitalized line without command)
          if (/^[A-ZÀ-Ú]/.test(line) && line.length > 3 && line.length < 60 && !looksLikeCommand(line)) {
            // Check if next line is a command or variation
            const nextLine = (lines[i + 1] || '').trim();
            if (looksLikeCommand(nextLine) || /^(curto|médio|medio|longo|forte|fraco|moderado|perto|longe)/i.test(nextLine)) {
              currentMoveName = line.replace(/^[-*•·▸►→]+\s*/, '').trim();
              currentVariation = '';
            }
          }
        }
      }
    }
  }

  return moves;
}

/**
 * Try to parse a move name + command from a documentation line
 */
function parseMoveFromLine(line: string): { name: string; command: string } | null {
  // Skip lines that are just navigation commands (Move Forward/Backward etc)
  if (/^[_^]?[FBUDLR]\s*[/\\]\s*[_^]?[FBUDLR]/i.test(line)) return null;

  // Pattern 1: "Move Name          _QCF + ^A / ^B" (MUGEN doc format with _ and ^ prefixes)
  const mugenDocMatch = line.match(/^(.+?)\s{2,}([_^].+)$/);
  if (mugenDocMatch) {
    const name = mugenDocMatch[1].trim();
    const command = mugenDocMatch[2].trim();
    if (name.length > 1 && name.length < 50 && hasCommandNotation(command)) {
      return { name: cleanMoveName(name), command: formatCommand(command) };
    }
  }

  // Pattern 2: "Move Name = D, DF, F + P" 
  const eqMatch = line.match(/^(.+?)\s*[=:]\s*(.+)$/);
  if (eqMatch) {
    const name = eqMatch[1].trim();
    const command = eqMatch[2].trim();
    if (name.length > 1 && name.length < 50 && hasCommandNotation(command)) {
      return { name: cleanMoveName(name), command: formatCommand(command) };
    }
  }

  return null;
}

function cleanMoveName(name: string): string {
  return name
    .replace(/^[-*•·▸►→]+\s*/, '')  // remove list markers
    .replace(/\s*[-*•·▸►→]+\s*$/, '')
    .replace(/\(.*?\)/, '')  // remove parenthetical like (Lv1)
    .trim();
}

/**
 * Check if a string contains MUGEN command notation
 */
function hasCommandNotation(str: string): boolean {
  return /[_^]/.test(str) ||  // MUGEN prefixes
         /(?:QCF|QCB|HCF|HCB|DSF|DP)/i.test(str) ||
         /[↓↑→←↘↙↗↖]/.test(str) ||
         /[DFUB]\s*[,+]\s*[DFUB]/i.test(str) ||
         /\+\s*(?:LP|LK|HP|HK|MP|MK|[ABCXYZ])\b/i.test(str);
}

/**
 * Convert MUGEN notation to arrow symbols
 */
function formatCommand(raw: string): string {
  let result = raw;

  // Remove MUGEN prefixes _ and ^ but preserve meaning
  // _ = direction, ^ = button
  result = result.replace(/_([A-Z]+)/g, (_, dir) => {
    // Check compound notations first
    if (NOTATION_MAP[dir]) return NOTATION_MAP[dir];
    // Try individual characters
    return dir.split('').map(c => NOTATION_MAP[c] || c).join('');
  });

  result = result.replace(/\^([A-Za-z])/g, (_, btn) => {
    return BUTTON_MAP[btn.toLowerCase()] || btn;
  });

  // Replace remaining text notations
  for (const [key, symbol] of Object.entries(NOTATION_MAP)) {
    const regex = new RegExp(`\\b${key}\\b`, 'g');
    result = result.replace(regex, symbol);
  }

  // Clean up
  result = result.replace(/\s*\+\s*/g, '+');
  result = result.replace(/\s*\/\s*/g, ' / ');

  return result.trim();
}

/**
 * Build movelist.dat from .cmd commands as technical fallback
 */
function buildMovelistFromCmd(commands: MugenCommand[], displayName: string): string {
  // Group by potential categories based on command complexity
  const basics: MugenCommand[] = [];
  const specials: MugenCommand[] = [];
  const supers: MugenCommand[] = [];

  for (const cmd of commands) {
    const notation = cmd.command.toLowerCase();
    if (notation.includes('qcf') && notation.includes('qcf') || 
        notation.includes('hcf') && notation.includes('hcf') ||
        cmd.command.split(',').length >= 6) {
      supers.push(cmd);
    } else if (notation.includes('qcf') || notation.includes('qcb') || 
               notation.includes('hcf') || notation.includes('hcb') ||
               notation.includes('dsf') || cmd.command.split(',').length >= 3) {
      specials.push(cmd);
    } else {
      basics.push(cmd);
    }
  }

  let output = '';
  output += `<#f0f000>:${displayName}:</>\n\n`;

  if (basics.length > 0) {
    output += `<#f0f000>:BASIC ATTACKS:</>\n`;
    for (const cmd of basics) {
      output += ` ${padRight(cmd.commandReadable, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  if (specials.length > 0) {
    output += `<#f0f000>:SPECIAL ATTACKS:</>\n`;
    for (const cmd of specials) {
      output += ` ${padRight(cmd.commandReadable, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  if (supers.length > 0) {
    output += `<#f0f000>:SUPER MOVES:</>\n`;
    for (const cmd of supers) {
      output += ` ${padRight(cmd.commandReadable, 25)} ${cmd.name}\n`;
    }
    output += '\n';
  }

  output += '- End of Commands -\n';
  return output;
}

function padRight(str: string, len: number): string {
  return str + ' '.repeat(Math.max(0, len - str.length));
}

/**
 * Build movelist.dat from documented moves (from README/TXT files)
 */
function buildMovelistFromDocs(moves: DocumentedMove[], displayName: string, knownAs: string): string {
  let output = '';

  // Header
  if (knownAs) {
    output += `<#f0f000>:${displayName} (${knownAs}):</>\n\n`;
  } else {
    output += `<#f0f000>:${displayName}:</>\n\n`;
  }

  // Group by section
  const sections = new Map<string, DocumentedMove[]>();
  for (const move of moves) {
    const key = move.section || 'Moves';
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key)!.push(move);
  }

  for (const [section, sectionMoves] of sections) {
    output += `<#f0f000>:${section.toUpperCase()}:</>\n`;
    for (const move of sectionMoves) {
      output += ` ${padRight(move.command, 25)} ${move.name}\n`;
    }
    output += '\n';
  }

  output += '- End of Commands -\n';
  return output;
}

/**
 * MAIN: Extract movelist deterministically from local files
 */
export function extractMovelist(charData: MugenCharacterData, displayName: string, knownAs: string = ''): MovelistResult {
  const txtDocs = (charData.documentationFiles || []).filter((doc) => doc.name.toLowerCase().endsWith('.txt'));
  const txtFilesRead = txtDocs.map((doc) => ({
    name: doc.name,
    length: doc.content.length,
    preview: doc.content.slice(0, 400),
  }));

  // STEP 1: ONLY .txt files are used for real movelist extraction
  const documentedMoves = extractMovesFromDocumentation(txtDocs);
  const extractedSections = [...new Set(documentedMoves.map((move) => move.section).filter(Boolean))];

  if (documentedMoves.length > 0) {
    return {
      movelistDat: buildMovelistFromDocs(documentedMoves, displayName, knownAs),
      confidence: 90,
      debug: {
        txtFilesRead,
        extractedMovesCount: documentedMoves.length,
        extractedSections,
        fallbackReason: '',
        fallbackUsed: 'none',
      },
    };
  }

  // STEP 2: CMD is the last resort only if no TXT produced moves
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

  // STEP 3: No data at all
  return {
    movelistDat: `<#f0f000>:${displayName}:</>\n\nNenhum golpe encontrado nos arquivos.\n\n- End of Commands -\n`,
    confidence: 0,
    debug: {
      txtFilesRead,
      extractedMovesCount: 0,
      extractedSections: [],
      fallbackReason: txtDocs.length === 0
        ? 'Nenhum arquivo .txt foi encontrado e também não há CMD disponível.'
        : 'Os .txt foram lidos, mas não geraram golpes e não existe CMD para fallback.',
      fallbackUsed: 'empty',
    },
  };
}
