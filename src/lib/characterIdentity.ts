/**
 * CHARACTER IDENTITY — Deterministic client-side name extraction
 * 
 * REGRA ABSOLUTA DE PRIORIDADE:
 * 1. Arquivos locais (.def, documentação) — OBRIGATÓRIO
 * 2. Internet — só se faltar knownAs
 * 3. Fallback — nome da pasta
 * 
 * NUNCA inventa nome. knownAs pode ser inventado como último recurso.
 */

import type { MugenCharacterData, CharacterDocumentationFile } from '@/lib/mugenParser';

export interface IdentityResult {
  displayName: string;
  knownAs: string;
  slug: string;
  folderName: string;
  franchise: string;
  confidence: number;
  reasoning: string;
}

interface NameCandidate {
  value: string;
  score: number;
  source: string;
}

// Tools, engines, and generic terms that should NEVER be used as character names
const JUNK_NAMES = new Set([
  'fighter factory', 'mugen', 'ikemen', 'elecbyte', 'winmugen',
  'personagem original', 'character', 'chars', 'stages', 'data',
  'readme', 'read me', 'leia-me', 'leiame', 'about', 'info',
  'update', 'version', 'release', 'changelog', 'history',
  'new character', 'novo personagem', 'test', 'teste',
  'screenpack', 'lifebar', 'system', 'common', 'fight',
]);

function isJunkName(name: string): boolean {
  const lower = name.toLowerCase().trim();
  if (lower.length < 2) return true;
  if (JUNK_NAMES.has(lower)) return true;
  // Pure numbers or version strings
  if (/^[v\d._\-]+$/.test(lower)) return true;
  return false;
}

// Known parent folder prefixes that should be stripped from folder names
const FOLDER_PREFIXES = [
  'originals-', 'originais-', 'chars-', 'mugen-', 'characters-',
  'original-', 'custom-', 'edit-', 'edits-',
];

// Known style/version suffixes to separate (kept as metadata, not part of display name)
const STYLE_SUFFIXES = /[-_](ex|beta|final|cvs|svc|plus|ultra|remake|hd|old|new|v\d+)$/i;

function cleanName(raw: string): string {
  return raw
    .replace(/"/g, '')
    .replace(/©/g, '')
    .replace(/\(.*?\)/g, '')  // remove parenthetical
    .replace(/\[.*?\]/g, '')  // remove brackets
    .replace(/\s+/g, ' ')
    .trim();
}

/** Remove known parent folder prefixes from a folder name to get the character part */
function stripFolderPrefix(folderName: string): string {
  let cleaned = folderName;
  for (const prefix of FOLDER_PREFIXES) {
    if (cleaned.toLowerCase().startsWith(prefix)) {
      cleaned = cleaned.slice(prefix.length);
      break; // only strip one prefix
    }
  }
  return cleaned;
}

/**
 * Format a raw name into a proper Display Name:
 * - "shadowblade" → "Shadow Blade" (split camelCase or known word boundaries)
 * - "originals-shadowblade" → "Shadow Blade" (strip prefix, split)
 * - "Shadow Blade" → "Shadow Blade" (already good)
 * - "Satoru Kazaoka" → "Satoru Kazaoka" (already good)
 */
function formatDisplayName(raw: string): string {
  let name = raw.trim();
  if (!name) return name;

  // If it contains spaces and has uppercase, it's probably already formatted
  if (name.includes(' ') && /[A-Z]/.test(name)) return name;

  // If it's a hyphenated folder name, strip known prefixes
  name = stripFolderPrefix(name);

  // Remove remaining hyphens/underscores, split on them
  // Also split on camelCase boundaries: "shadowBlade" → "shadow Blade"
  name = name
    .replace(/[-_]+/g, ' ')  // hyphens/underscores → spaces
    .replace(/([a-z])([A-Z])/g, '$1 $2');  // camelCase split

  // If still no spaces and all lowercase, try to split common fighting game name patterns
  if (!name.includes(' ') && name === name.toLowerCase() && name.length > 4) {
    // Known word boundaries for common MUGEN character names
    // This is a best-effort heuristic
    const words = splitCompoundName(name);
    if (words.length > 1) {
      name = words.join(' ');
    }
  }

  // Capitalize each word
  return name
    .split(' ')
    .filter(w => w.length > 0)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Try to split a lowercase compound name into words using common suffixes/prefixes.
 * E.g., "shadowblade" → ["shadow", "blade"]
 */
function splitCompoundName(name: string): string[] {
  // Common fighting game name parts
  const commonWords = [
    'shadow', 'blade', 'dark', 'light', 'fire', 'ice', 'thunder', 'storm',
    'dragon', 'tiger', 'wolf', 'hawk', 'eagle', 'fox', 'bear', 'lion',
    'knight', 'king', 'queen', 'prince', 'lord', 'master', 'demon', 'angel',
    'death', 'blood', 'soul', 'spirit', 'ghost', 'phantom', 'ninja', 'samurai',
    'warrior', 'fighter', 'hunter', 'slayer', 'killer', 'breaker', 'crusher',
    'zero', 'alpha', 'omega', 'neo', 'ultra', 'super', 'mega', 'hyper',
    'black', 'white', 'red', 'blue', 'green', 'gold', 'silver', 'crimson',
    'star', 'moon', 'sun', 'wind', 'rock', 'iron', 'steel', 'crystal',
    'flame', 'frost', 'bolt', 'wave', 'claw', 'fang', 'wing', 'horn',
    'strike', 'slash', 'punch', 'kick', 'shot', 'rush', 'burst',
    'man', 'girl', 'boy', 'woman',
  ];

  // Try to find a split point using known words
  for (const word of commonWords) {
    if (name.startsWith(word) && name.length > word.length) {
      const rest = name.slice(word.length);
      if (rest.length >= 2) {
        return [word, ...splitCompoundName(rest)];
      }
    }
  }

  // Try reverse: check if name ENDS with a known word
  for (const word of commonWords) {
    if (name.endsWith(word) && name.length > word.length) {
      const rest = name.slice(0, name.length - word.length);
      if (rest.length >= 2) {
        return [...splitCompoundName(rest), word];
      }
    }
  }

  return [name]; // can't split
}

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

/**
 * Extract ALL name candidates from local files with scoring
 */
function extractNameCandidates(charData: MugenCharacterData): NameCandidate[] {
  const candidates: NameCandidate[] = [];

  // 1. DEF displayname field (score: 8)
  if (charData.def?.displayname) {
    const cleaned = cleanName(charData.def.displayname);
    if (!isJunkName(cleaned)) {
      candidates.push({ value: cleaned, score: 8, source: 'def.displayname' });
    }
  }

  // 2. DEF name field (score: 7)
  if (charData.def?.name) {
    const cleaned = cleanName(charData.def.name);
    if (!isJunkName(cleaned)) {
      candidates.push({ value: cleaned, score: 7, source: 'def.name' });
    }
  }

  // 2.5. DEF comments often contain the real title/name
  for (const comment of charData.def?.comments || []) {
    const titlePatterns = [
      /definition\s+file\s+for\s+["']?([^"';]+)["']?/i,
      /^\s*([A-Za-z][A-Za-z0-9 '\-]+?)\s*[-–:]\s*[^\n]+$/,
    ];

    for (const pattern of titlePatterns) {
      const match = comment.match(pattern);
      if (match) {
        const cleaned = cleanName(match[1]);
        if (!isJunkName(cleaned)) {
          candidates.push({ value: cleaned, score: 8, source: 'def.comment-title' });
        }
      }
    }
  }

  // 3. Folder name — STRIPPED of parent prefix (score: 6)
  if (charData.folderName) {
    const strippedFolder = stripFolderPrefix(charData.folderName);
    const cleaned = cleanName(strippedFolder);
    if (!isJunkName(cleaned)) {
      candidates.push({ value: cleaned, score: 6, source: 'folder (stripped)' });
    }
  }

  // 4. Scan human-facing documentation files only
  const docs = (charData.documentationFiles || []).filter(doc =>
    /\.(txt|md|nfo|diz|log|doc|rtf|lst|me)$/i.test(doc.name) ||
    /readme|story|bio|profile|history|about|author|info|notes|move|movelist|leiame|leia-me/i.test(doc.name)
  );

  for (const doc of docs) {
    const content = doc.content;

    // 4a. Copyright markers ©©Name©© (score: 10)
    const copyrightMatches = content.match(/©©([^©]+)©©/g);
    if (copyrightMatches) {
      for (const match of copyrightMatches) {
        const name = match.replace(/©/g, '').trim();
        if (name && !isJunkName(name)) {
          candidates.push({ value: name, score: 10, source: `copyright in ${doc.name}` });
        }
      }
    }

    // 4b. Japanese name line with romanized name: 名前：風岡 暁（Satoru Kazaoka）
    const jpRomanizedMatch = content.match(/名前\s*[：:]\s*[^\n（）()]*[（(]([A-Za-z][A-Za-z\s.'\-]+)[）)]/i);
    if (jpRomanizedMatch) {
      const cleaned = cleanName(jpRomanizedMatch[1]);
      if (!isJunkName(cleaned)) {
        candidates.push({ value: cleaned, score: 10, source: `romanized japanese name in ${doc.name}` });
      }
    }

    // 4c. "chars/Name" installation paths (score: 9)
    const charPathMatches = content.match(/chars[/\\]([a-zA-Z0-9_\-]+)/gi);
    if (charPathMatches) {
      for (const match of charPathMatches) {
        const name = match.replace(/chars[/\\]/i, '').trim();
        if (name && !isJunkName(name) && name.length > 2) {
          candidates.push({ value: name, score: 9, source: `chars/ path in ${doc.name}` });
        }
      }
    }

    // 4d. Lines like "Character: Name", "Personagem: Name" or "Nome: Name" (score: 8)
    const charLineMatch = content.match(/(?:character|personagem|char|nome|name)\s*[：:=]\s*(.+)/i);
    if (charLineMatch) {
      const name = cleanName(charLineMatch[1]);
      if (name && !isJunkName(name)) {
        candidates.push({ value: name, score: 8, source: `char label in ${doc.name}` });
      }
    }

    // 4e. ".exe" filename references like "Scanner.exe" (score: 7)
    const exeMatches = content.match(/([a-zA-Z0-9_\-]+)\.exe/gi);
    if (exeMatches) {
      for (const match of exeMatches) {
        const name = match.replace(/\.exe/i, '').trim();
        if (name && !isJunkName(name) && !['winmugen', 'mugen', 'setup', 'install', 'unins000'].includes(name.toLowerCase())) {
          candidates.push({ value: name, score: 7, source: `exe ref in ${doc.name}` });
        }
      }
    }
  }

  return candidates;
}

/**
 * Extract "known as" / alias from documentation files
 */
function extractKnownAs(charData: MugenCharacterData, displayName: string): string {
  for (const doc of charData.documentationFiles || []) {
    const content = doc.content;

    // Look for explicit "known as", "conhecido como", "aka", "alias"
    const patterns = [
      /(?:known\s*as|conhecido\s*como|aka|alias|apelido|título|title)\s*[:=]\s*(.+)/i,
      /(?:the|o|a)\s+['"]?([^'",.]+)['"]?\s+(?:is|é)\s+(?:known|conhecido)/i,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) {
        const value = cleanName(match[1]);
        if (value && value.toLowerCase() !== displayName.toLowerCase() && !isJunkName(value)) {
          return value;
        }
      }
    }

    // Look for subtitles in format "Name - Subtitle" or "Name: Subtitle" in headers/titles
    const headerPatterns = [
      new RegExp(`${escapeRegex(displayName)}\\s*[-–:]\\s*(.+)`, 'i'),
      new RegExp(`${escapeRegex(displayName)}\\s*\\(([^)]+)\\)`, 'i'),
    ];
    for (const pattern of headerPatterns) {
      const match = content.match(pattern);
      if (match) {
        const subtitle = cleanName(match[1]);
        if (subtitle && subtitle.length > 2 && subtitle.length < 60 && !isJunkName(subtitle)) {
          return subtitle;
        }
      }
    }
  }

  // Check DEF comments for aliases
  if (charData.def?.comments) {
    for (const comment of charData.def.comments) {
      const aliasMatch = comment.match(/(?:known\s*as|conhecido\s*como|aka|alias)\s*[:=]?\s*(.+)/i);
      if (aliasMatch) {
        const value = cleanName(aliasMatch[1]);
        if (value && value.toLowerCase() !== displayName.toLowerCase() && !isJunkName(value)) {
          return value;
        }
      }
    }
  }

  return '';
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Detect franchise from documentation
 */
function detectFranchise(charData: MugenCharacterData): string {
  const allText = [
    ...(charData.documentationFiles || []).map(d => d.content),
    ...(charData.def?.comments || []),
  ].join(' ').toLowerCase();

  const franchises: [string, string[]][] = [
    ['Street Fighter', ['street fighter', 'capcom', 'hadouken', 'shoryuken', 'sf2', 'sf3', 'sf4', 'sf5', 'sf6']],
    ['King of Fighters', ['king of fighters', 'kof', 'snk', 'fatal fury', 'garou']],
    ['Mortal Kombat', ['mortal kombat', 'fatality', 'mk2', 'mk3', 'mk4', 'midway']],
    ['Dragon Ball', ['dragon ball', 'dbz', 'goku', 'vegeta', 'kamehame']],
    ['Marvel', ['marvel', 'avengers', 'x-men', 'xmen']],
    ['Guilty Gear', ['guilty gear', 'arc system', 'arcsys']],
    ['BlazBlue', ['blazblue', 'arc system']],
    ['Tekken', ['tekken', 'namco']],
    ['Samurai Shodown', ['samurai shodown', 'samurai spirits']],
    ['Darkstalkers', ['darkstalkers', 'vampire savior', 'vampire hunter']],
    ['JoJo', ['jojo', 'stand', 'dio', 'jotaro']],
    ['Naruto', ['naruto', 'sasuke', 'konoha', 'ninja']],
    ['One Piece', ['one piece', 'luffy', 'pirate']],
  ];

  for (const [name, keywords] of franchises) {
    if (keywords.some(k => allText.includes(k))) {
      return name;
    }
  }

  return 'Original';
}

/**
 * MAIN: Extract character identity deterministically from local files
 */
export function extractCharacterIdentity(charData: MugenCharacterData): IdentityResult {
  const candidates = extractNameCandidates(charData);

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  // Pick best candidate
  let displayName = formatDisplayName(charData.folderName); // absolute fallback
  let bestSource = 'fallback (folder name)';
  let confidence = 30;

  if (candidates.length > 0) {
    const best = candidates[0];
    displayName = best.source.includes('folder') ? formatDisplayName(best.value) : best.value;
    bestSource = best.source;
    confidence = Math.min(100, best.score * 10);

    // Boost confidence if multiple sources agree
    const slug = toSlug(best.value);
    const agreeing = candidates.filter(c => toSlug(c.value) === slug);
    if (agreeing.length >= 2) {
      confidence = Math.min(100, confidence + 10);
    }
    if (agreeing.length >= 3) {
      confidence = Math.min(100, confidence + 10);
    }
  }

  // Format the display name properly (capitalize, split compound words)
  displayName = formatDisplayName(displayName);

  const knownAs = extractKnownAs(charData, displayName);
  const franchise = detectFranchise(charData);
  const slug = toSlug(displayName);

  // Build reasoning in Portuguese
  const sourcesUsed = candidates.slice(0, 5).map(c => `"${c.value}" (${c.source}, ${c.score}pts)`).join(', ');
  const reasoning = `Nome extraído dos arquivos locais. Candidatos encontrados: ${sourcesUsed || 'nenhum'}. ` +
    `Melhor candidato: "${displayName}" via ${bestSource}. ` +
    (knownAs ? `Conhecido como: "${knownAs}". ` : 'Nenhum apelido encontrado nos arquivos. ') +
    `Franquia detectada: ${franchise}.`;

  return {
    displayName,
    knownAs,
    slug,
    folderName: slug,
    franchise,
    confidence,
    reasoning,
  };
}
