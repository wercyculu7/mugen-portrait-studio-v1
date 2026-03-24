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

  // Prioridade real do projeto: TXT/README/NFO/HTML/DEF/CNS primeiro.
  // CMD continua fora daqui para ser usado apenas como fallback técnico.
  const docExtensions = new Set(['txt', 'md', 'nfo', 'diz', 'htm', 'html', 'url', 'log', 'ini', 'cfg', 'def', 'cns', 'doc', 'rtf', 'lst', 'me']);
  const docKeywords = ['readme', 'about', 'info', 'history', 'changelog', 'move', 'movelist', 'author', 'install', 'update', 'bio', 'story', 'release', 'version', 'notes', 'thanks', 'credit', 'leiame', 'leia-me', 'leiam'];

  return docExtensions.has(ext) || docKeywords.some((keyword) => fileName.includes(keyword));
}

/**
 * Decode binary data trying UTF-8 first, falling back to Windows-1252 (Latin-1)
 * to handle old MUGEN files that use ANSI encoding.
 */
function decodeTextSmart(bytes: Uint8Array): string {
  // Try UTF-8 first
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try {
    const text = utf8.decode(bytes);
    // Check for replacement characters that indicate bad decode
    if (!text.includes('\uFFFD')) return text;
  } catch {
    // UTF-8 failed, fall through
  }
  // Fallback to Windows-1252 (covers Latin chars like é, ã, á, etc.)
  const latin = new TextDecoder('windows-1252', { fatal: false });
  return latin.decode(bytes);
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
      if (!cnsData) {
        const bytes = await zipEntry.async('uint8array');
        cnsData = parseCns(decodeTextSmart(bytes));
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
