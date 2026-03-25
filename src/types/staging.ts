/**
 * STAGING types — all in-memory until user clicks "Apply"
 */

export type StagingStatus = 'pendente' | 'aprovado' | 'ajustar';

export interface CharacterName {
  base: string;       // e.g. "kyokusanagi"
  version: string;    // e.g. "95"
  style: string;      // e.g. "cvs"
  vNumber: number;    // e.g. 2 for v2, 0 means no version suffix
}

/** Build final string from structured name */
export function buildFinalName(name: CharacterName): string {
  let result = name.base;
  if (name.version) result += name.version;
  if (name.style) result += `-${name.style}`;
  if (name.vNumber > 1) result += `-v${name.vNumber}`;
  return result;
}

export interface StagingCharacter {
  id: string; // unique staging id
  // Original data (never mutated)
  originalFolderName: string;
  originalDefName: string;
  originalDisplayName: string;
  originalZipFile: File;
  targetParentFolder: string; // pasta escolhida pelo usuário no staging

  // Parsed data
  life: number;
  power: number;
  attack: number;
  defence: number;
  level: number; // auto-calculated from power

  // Editable fields (in-memory only)
  nameStructure: CharacterName;
  finalName: string; // derived from nameStructure
  displayName: string;
  knownAs: string; // "conhecido como" — alias/título épico separado do nome
  knownAsReason?: string; // razão pela qual o título foi escolhido
  knownAsTranslation?: string; // tradução do título para PT-BR
  knownAsSource?: 'official' | 'local' | 'community' | 'created'; // origem do apelido
  descriptionTranslation?: string; // tradução da história/descrição para PT-BR
  descriptionSources?: string; // explicação de onde a IA tirou a história
  possibleOrigin?: { franchise: string; source: string; url: string } | null; // detectado por busca MUGEN
  
  // Alternative lore (when possible origin is detected — second search)
  alternativeLore?: {
    franchise: string;           // e.g. "Doujin Game Title Mitei DS"
    story: string;               // história real encontrada (em inglês)
    storyPtBr: string;           // tradução PT-BR
    sources: string;             // explicação das fontes
    searchLinks: string[];       // links das buscas secundárias
    mugenArchiveUrl: string;     // link do MUGEN Archive
    pageDescription: string;     // texto da página do MUGEN Archive
  } | null;
  isSearchingAlternativeLore?: boolean;

  // Classification
  classification: 'normal' | 'hard' | 'extreme' | 'god';
  classificationSuggested: 'normal' | 'hard' | 'extreme' | 'god';

  // Detected features
  detectedPowers: string[];   // fogo, gelo, etc
  problems: string[];         // warnings

  // Status
  status: StagingStatus;
  order: number; // for select.def ordering
  selectDefOrder: number; // ORDER value for select.def (1=Normal, 3=Hard, 4=Extreme, 5=Good)

  // Full parsed data reference
  parsedData: import('@/lib/mugenParser').MugenCharacterData;
}

/** Calculate level from power: 1000=L1, 2000=L2, 3000=L3, 3999=L3, 4000=L4 */
export function calculateLevel(power: number): number {
  if (power <= 0) return 1;
  return Math.floor(power / 1000) || 1;
}

/** Suggest classification based on stats */
export function suggestClassification(life: number, power: number, attack: number): 'normal' | 'hard' | 'extreme' | 'god' {
  // Simple heuristic based on power level
  const level = calculateLevel(power);
  if (level >= 4 || life >= 3000 || attack >= 200) return 'god';
  if (level >= 3 || life >= 2000 || attack >= 150) return 'extreme';
  if (level >= 2 || life >= 1500 || attack >= 120) return 'hard';
  return 'normal';
}

/** Detect possible powers from command names */
export function detectPowers(commandNames: string[]): string[] {
  const powers: string[] = [];
  const joined = commandNames.join(' ').toLowerCase();
  
  const powerKeywords: Record<string, string[]> = {
    'Fogo': ['fire', 'flame', 'burn', 'inferno', 'blaze', 'heat', 'orochinagi', 'rekka'],
    'Gelo': ['ice', 'freeze', 'cold', 'frost', 'blizzard', 'frozen'],
    'Eletricidade': ['thunder', 'lightning', 'electric', 'spark', 'bolt', 'shock', 'denki'],
    'Vento': ['wind', 'tornado', 'hurricane', 'gale', 'storm', 'kamaitachi'],
    'Água': ['water', 'wave', 'aqua', 'flood', 'splash'],
    'Trevas': ['dark', 'shadow', 'death', 'evil', 'demon', 'devil', 'magatama', 'yami'],
    'Luz': ['light', 'holy', 'sacred', 'divine', 'angel', 'heaven', 'shine'],
    'Veneno': ['poison', 'toxic', 'venom', 'acid'],
    'Psíquico': ['psycho', 'telekinesis', 'mental', 'psychic', 'soul'],
    'Ki/Energia': ['hadouken', 'kamehame', 'ki ', 'energy', 'beam', 'blast', 'projectile'],
  };

  for (const [power, keywords] of Object.entries(powerKeywords)) {
    if (keywords.some(k => joined.includes(k))) {
      powers.push(power);
    }
  }
  
  return powers;
}

/** Detect potential problems */
export function detectProblems(life: number, power: number, attack: number, defence: number): string[] {
  const problems: string[] = [];
  if (life >= 5000) problems.push(`Vida muito alta: ${life}`);
  if (power >= 10000) problems.push(`Power extremo: ${power}`);
  if (attack >= 300) problems.push(`Ataque muito alto: ${attack}`);
  if (defence >= 300) problems.push(`Defesa muito alta: ${defence}`);
  if (life <= 0) problems.push('Vida zerada ou inválida');
  if (power <= 0) problems.push('Power zerado ou inválido');
  return problems;
}
