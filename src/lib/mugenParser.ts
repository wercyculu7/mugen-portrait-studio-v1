/**
 * MUGEN Character File Parser
 * Parses .def, .cns, and .cmd files to extract character metadata, stats, and moves.
 */

// ==================== TYPES ====================

export interface DefData {
  name: string;
  displayname: string;
  author: string;
  versiondate: string;
  palDefaults: string;
  introStoryboard: string;
  files: Record<string, string>; // cmd, cns, st, sprite, anim, sound, etc.
  comments: string[]; // lines starting with ;
  allFields: Record<string, string>; // all key=value pairs
}

export interface CnsStats {
  life: number;
  power: number;
  attack: number;
  defence: number;
  fallDefenceUp: number;
  airjuggle: number;
}

export interface CnsSize {
  xscale: number;
  yscale: number;
  groundBack: number;
  groundFront: number;
  airBack: number;
  airFront: number;
  height: number;
}

export interface CnsVelocity {
  walkFwd: number[];
  walkBack: number[];
  runFwd: number[];
  runBack: number[];
  jumpNeu: number[];
  jumpBack: number[];
  jumpFwd: number[];
}

export interface CnsMovement {
  airjumpNum: number;
  airjumpHeight: number;
  yaccel: number;
  standFriction: number;
}

export interface CnsData {
  stats: CnsStats;
  size: CnsSize;
  velocity: CnsVelocity;
  movement: CnsMovement;
  allSections: Record<string, Record<string, string>>;
}

export interface MugenCommand {
  name: string;
  command: string;
  time: number;
  commandReadable: string; // translated to arrows + buttons
}

export interface CmdData {
  commands: MugenCommand[];
  defaults: Record<string, string>;
  allFields: Record<string, string>;
}

export interface CharacterDocumentationFile {
  name: string;
  content: string;
}

export interface MugenCharacterData {
  def: DefData | null;
  cns: CnsData | null;
  cmd: CmdData | null;
  files: { name: string; type: 'def' | 'cns' | 'cmd' | 'other'; size: number }[];
  documentationFiles: CharacterDocumentationFile[];
  folderName: string;
}

// ==================== HELPERS ====================

function parseIniSections(text: string): { sections: Record<string, string[]>; comments: string[] } {
  const sections: Record<string, string[]> = {};
  const comments: string[] = [];
  let currentSection = '__root__';
  sections[currentSection] = [];

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();

    // Comment lines
    if (line.startsWith(';')) {
      comments.push(line.slice(1).trim());
      continue;
    }

    // Remove inline comments
    const cleaned = line.split(';')[0].trim();
    if (!cleaned) continue;

    // Section header
    const sectionMatch = cleaned.match(/^\[(.+?)\]$/);
    if (sectionMatch) {
      currentSection = sectionMatch[1].toLowerCase();
      if (!sections[currentSection]) sections[currentSection] = [];
      continue;
    }

    sections[currentSection].push(cleaned);
  }

  return { sections, comments };
}

function parseKeyValue(lines: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of lines) {
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const value = line.slice(eqIdx + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

function toNum(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const n = parseFloat(val);
  return isNaN(n) ? fallback : n;
}

function toNumArray(val: string | undefined): number[] {
  if (!val) return [];
  return val.split(',').map(s => {
    const n = parseFloat(s.trim());
    return isNaN(n) ? 0 : n;
  });
}

// ==================== NOTATION TRANSLATION ====================

const notationMap: Record<string, string> = {
  'D': '↓', 'U': '↑', 'F': '→', 'B': '←',
  'DF': '↘', 'DB': '↙', 'UF': '↗', 'UB': '↖',
  'a': 'LP', 'b': 'LK', 'c': 'HP',
  'x': 'MP', 'y': 'MK', 'z': 'HK',
  's': 'Start',
};

function translateCommand(cmd: string): string {
  // Handle special prefixes
  let cleaned = cmd.replace(/~/g, '').replace(/\$/g, '').replace(/\//g, '');

  const parts = cleaned.split(',').map(p => p.trim());
  const translated = parts.map(part => {
    // Check for + combinations like "a+b"
    if (part.includes('+')) {
      return part.split('+').map(sub => notationMap[sub.trim()] || sub.trim()).join('+');
    }
    return notationMap[part] || part;
  });

  return translated.join(' ');
}

function isDocumentationFile(path: string): boolean {
  const lowerPath = path.toLowerCase();
  const fileName = lowerPath.split('/').pop() || lowerPath;
  const ext = fileName.split('.').pop() || '';

  // Documentation should be human-facing text only.
  // Technical files like .def/.cns are parsed separately and MUST NOT pollute
  // identity/story extraction with engine text or generic state comments.
  const docExtensions = new Set(['txt', 'md', 'nfo', 'diz', 'htm', 'html', 'url', 'log', 'doc', 'rtf', 'lst', 'me']);
  const docKeywords = ['readme', 'about', 'info', 'history', 'changelog', 'move', 'movelist', 'author', 'install', 'update', 'bio', 'story', 'profile', 'notes', 'thanks', 'credit', 'leiame', 'leia-me', 'leiam'];

  return docExtensions.has(ext) || docKeywords.some((keyword) => fileName.includes(keyword));
}

/**
 * Smart text decoder: tries UTF-8 first, then auto-detects encoding
 * based on byte patterns (Shift-JIS, EUC-KR, GBK, Big5, KOI8-R, Windows-1252).
 * Handles MUGEN files from Japan, Korea, China, Russia, and Western authors.
 */
function detectEncoding(bytes: Uint8Array): string {
  // Heuristic byte-pattern scoring for common encodings
  let shiftJisScore = 0;
  let eucKrScore = 0;
  let gbkScore = 0;
  let koi8rScore = 0;
  let latinScore = 0;

  for (let i = 0; i < bytes.length - 1; i++) {
    const b = bytes[i];
    const b2 = bytes[i + 1];

    // Windows-1252 / Latin: accented chars (0xC0-0xFF) followed by normal ASCII
    // e.g. "é" (0xE9) + "d" (0x64) in "médio", "ã" (0xE3) + "o" (0x6F) in "não"
    if (b >= 0xC0 && b <= 0xFF) {
      // If next byte is a regular ASCII letter, space, or punctuation → Latin accent
      if ((b2 >= 0x20 && b2 <= 0x7E)) {
        latinScore += 3;
        continue;
      }
    }
    // Also: common Latin-1 pairs where the accented char follows ASCII
    // e.g. "m" (0x6D) + "é" (0xE9) in "médio"  
    if ((b >= 0x20 && b <= 0x7E) && (b2 >= 0xC0 && b2 <= 0xFF)) {
      latinScore += 2;
    }

    // Shift-JIS: lead byte 0x81-0x9F or 0xE0-0xEF, trail 0x40-0x7E or 0x80-0xFC
    if ((b >= 0x81 && b <= 0x9F) || (b >= 0xE0 && b <= 0xEF)) {
      if ((b2 >= 0x40 && b2 <= 0x7E) || (b2 >= 0x80 && b2 <= 0xFC)) {
        shiftJisScore += 2;
        i++; // skip trail byte
        continue;
      }
    }
    // Half-width katakana (Shift-JIS): 0xA1-0xDF single byte
    if (b >= 0xA1 && b <= 0xDF) {
      shiftJisScore += 1;
    }

    // EUC-KR / GBK: lead 0xA1-0xFE, trail 0xA1-0xFE (overlap, but GBK also has 0x40-0x7E trail)
    if (b >= 0xA1 && b <= 0xFE && b2 >= 0xA1 && b2 <= 0xFE) {
      eucKrScore += 1;
      gbkScore += 1;
      i++;
      continue;
    }
    // GBK-specific: lead 0x81-0xFE, trail 0x40-0x7E
    if (b >= 0x81 && b <= 0xFE && b2 >= 0x40 && b2 <= 0x7E) {
      gbkScore += 2;
      i++;
      continue;
    }

    // KOI8-R: Cyrillic letters fall in 0xC0-0xFF range
    if (b >= 0xC0 && b <= 0xFF) {
      koi8rScore += 1;
    }
  }

  const maxScore = Math.max(shiftJisScore, eucKrScore, gbkScore, koi8rScore, latinScore);

  // Need a minimum threshold to avoid false positives
  if (maxScore < 4) return 'windows-1252'; // default Latin fallback

  if (latinScore === maxScore) return 'windows-1252';
  if (shiftJisScore === maxScore) return 'shift-jis';
  if (gbkScore === maxScore) return 'gbk';
  if (eucKrScore === maxScore) return 'euc-kr';
  if (koi8rScore === maxScore) return 'koi8-r';

  return 'windows-1252';
}

export function decodeTextSmart(bytes: Uint8Array): string {
  // Try UTF-8 first (most modern files)
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try {
    const text = utf8.decode(bytes);
    if (!text.includes('\uFFFD')) return text;
  } catch {
    // UTF-8 failed, fall through
  }

  // Auto-detect encoding from byte patterns
  const encoding = detectEncoding(bytes);
  try {
    const decoder = new TextDecoder(encoding, { fatal: false });
    return decoder.decode(bytes);
  } catch {
    // Final fallback
    const latin = new TextDecoder('windows-1252', { fatal: false });
    return latin.decode(bytes);
  }
}

function normalizeDocumentationText(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// ==================== PARSERS ====================

export function parseDef(text: string): DefData {
  const { sections, comments } = parseIniSections(text);

  const infoFields = parseKeyValue(sections['info'] || sections['__root__'] || []);
  const fileFields = parseKeyValue(sections['files'] || []);

  // Merge all fields
  const allFields: Record<string, string> = {};
  for (const lines of Object.values(sections)) {
    Object.assign(allFields, parseKeyValue(lines));
  }

  return {
    name: infoFields['name']?.replace(/"/g, '') || '',
    displayname: infoFields['displayname']?.replace(/"/g, '') || infoFields['name']?.replace(/"/g, '') || '',
    author: infoFields['author']?.replace(/"/g, '') || '',
    versiondate: infoFields['versiondate'] || infoFields['version'] || '',
    palDefaults: infoFields['pal.defaults'] || '',
    introStoryboard: infoFields['intro.storyboard'] || '',
    files: fileFields,
    comments,
    allFields,
  };
}

export function parseCns(text: string): CnsData {
  const { sections } = parseIniSections(text);

  const allSections: Record<string, Record<string, string>> = {};
  for (const [name, lines] of Object.entries(sections)) {
    allSections[name] = parseKeyValue(lines);
  }

  const data = allSections['data'] || {};
  const size = allSections['size'] || {};
  const velocity = allSections['velocity'] || {};
  const movement = allSections['movement'] || {};

  return {
    stats: {
      life: toNum(data['life'], 1000),
      power: toNum(data['power'], 3000),
      attack: toNum(data['attack'], 100),
      defence: toNum(data['defence'], 100),
      fallDefenceUp: toNum(data['fall.defence_up'], 50),
      airjuggle: toNum(data['airjuggle'], 15),
    },
    size: {
      xscale: toNum(size['xscale'], 1),
      yscale: toNum(size['yscale'], 1),
      groundBack: toNum(size['ground.back'], 15),
      groundFront: toNum(size['ground.front'], 16),
      airBack: toNum(size['air.back'], 12),
      airFront: toNum(size['air.front'], 12),
      height: toNum(size['height'], 60),
    },
    velocity: {
      walkFwd: toNumArray(velocity['walk.fwd']),
      walkBack: toNumArray(velocity['walk.back']),
      runFwd: toNumArray(velocity['run.fwd']),
      runBack: toNumArray(velocity['run.back']),
      jumpNeu: toNumArray(velocity['jump.neu']),
      jumpBack: toNumArray(velocity['jump.back']),
      jumpFwd: toNumArray(velocity['jump.fwd']),
    },
    movement: {
      airjumpNum: toNum(movement['airjump.num'], 0),
      airjumpHeight: toNum(movement['airjump.height'], 35),
      yaccel: toNum(movement['yaccel'], 0.44),
      standFriction: toNum(movement['stand.friction'], 0.85),
    },
    allSections,
  };
}

export function parseCmd(text: string): CmdData {
  const commands: MugenCommand[] = [];
  const allFields: Record<string, string> = {};

  // Parse command blocks manually since they repeat [Command] sections
  const lines = text.split('\n');
  let currentBlock: Partial<MugenCommand> | null = null;
  let inCommandSection = false;
  let inDefaultsSection = false;
  const defaults: Record<string, string> = {};

  for (const rawLine of lines) {
    const line = rawLine.split(';')[0].trim();
    if (!line) continue;

    const sectionMatch = line.match(/^\[(.+?)\]$/i);
    if (sectionMatch) {
      // Save previous command block
      if (currentBlock?.name && currentBlock?.command) {
        commands.push({
          name: currentBlock.name,
          command: currentBlock.command,
          time: currentBlock.time || 15,
          commandReadable: translateCommand(currentBlock.command),
        });
      }

      const sectionName = sectionMatch[1].toLowerCase();
      inCommandSection = sectionName === 'command';
      inDefaultsSection = sectionName === 'defaults';
      currentBlock = inCommandSection ? {} : null;
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const value = line.slice(eqIdx + 1).trim().replace(/"/g, '');

    if (inCommandSection && currentBlock) {
      if (key === 'name') currentBlock.name = value;
      if (key === 'command') currentBlock.command = value;
      if (key === 'time') currentBlock.time = parseInt(value) || 15;
    }

    if (inDefaultsSection) {
      defaults[key] = value;
    }

    allFields[key] = value;
  }

  // Don't forget last block
  if (currentBlock?.name && currentBlock?.command) {
    commands.push({
      name: currentBlock.name,
      command: currentBlock.command,
      time: currentBlock.time || 15,
      commandReadable: translateCommand(currentBlock.command),
    });
  }

  // Filter out basic movement commands
  const basicMoves = new Set(['holdfwd', 'holdback', 'holdup', 'holddown', 'recovery', 'fwd', 'back', 'up', 'down']);
  const filteredCommands = commands.filter(c => !basicMoves.has(c.name.toLowerCase()));

  return {
    commands: filteredCommands,
    defaults,
    allFields,
  };
}

// ==================== ZIP PROCESSOR ====================

export async function processCharacterZip(file: File): Promise<MugenCharacterData> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);

  const entries = Object.keys(zip.files);
  const fileList: MugenCharacterData['files'] = [];
  const documentationFiles: MugenCharacterData['documentationFiles'] = [];

  // Detect folder structure
  let rootPrefix = '';
  const firstEntry = entries.find(e => !zip.files[e].dir);
  if (firstEntry && firstEntry.includes('/')) {
    rootPrefix = firstEntry.split('/')[0] + '/';
  }

  const folderName = rootPrefix ? rootPrefix.replace(/\/$/, '') : file.name.replace('.zip', '');

  let defData: DefData | null = null;
  let cnsData: CnsData | null = null;
  let cmdData: CmdData | null = null;

  for (const [path, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir) continue;

    const fileName = path.split('/').pop()?.toLowerCase() || '';
    const ext = fileName.split('.').pop() || '';
    const size = (zipEntry as any)._data?.uncompressedSize || 0;

    if (ext === 'def') {
      fileList.push({ name: path, type: 'def', size });
      if (!defData) {
        const bytes = await zipEntry.async('uint8array');
        defData = parseDef(decodeTextSmart(bytes));
      }
    } else if (ext === 'cns') {
      fileList.push({ name: path, type: 'cns', size });
      // Try to find the .cns that actually has [Data] stats (life/power).
      // Many chars have multiple .cns files; only the constants file has the [Data] section.
      const bytes = await zipEntry.async('uint8array');
      const candidateCns = parseCns(decodeTextSmart(bytes));
      if (!cnsData) {
        cnsData = candidateCns;
      } else {
        // Prefer the one with non-default stats (life != 1000 or power != 3000)
        const hasRealStats = (c: CnsData) =>
          c.stats.life !== 1000 || c.stats.power !== 3000 || c.stats.attack !== 100 || c.stats.defence !== 100;
        if (!hasRealStats(cnsData) && hasRealStats(candidateCns)) {
          cnsData = candidateCns;
        }
      }
    } else if (ext === 'cmd') {
      fileList.push({ name: path, type: 'cmd', size });
      if (!cmdData) {
        const bytes = await zipEntry.async('uint8array');
        cmdData = parseCmd(decodeTextSmart(bytes));
      }
    } else {
      fileList.push({ name: path, type: 'other', size });
    }

    // Read text documentation with priority for TXT/README/NFO/HTML/DEF/CNS.
    // CMD is intentionally excluded here and used only as technical fallback later.
    if (isDocumentationFile(path) && size <= 500_000) {
      try {
        const bytes = await zipEntry.async('uint8array');
        const content = normalizeDocumentationText(decodeTextSmart(bytes));
        if (content && content.length > 10) {
          documentationFiles.push({
            name: path,
            content: content.slice(0, 120000),
          });
        }
      } catch (error) {
        console.warn(`Não foi possível ler documento ${path}:`, error);
      }
    }
  }

  return {
    def: defData,
    cns: cnsData,
    cmd: cmdData,
    files: fileList,
    documentationFiles,
    folderName,
  };
}
