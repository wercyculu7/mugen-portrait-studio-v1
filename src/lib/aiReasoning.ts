import type { CharacterDocumentationFile } from '@/lib/mugenParser';

type AITextContext = {
  name?: string;
  displayname?: string;
  folderName?: string;
  comments?: string[];
  moveNames?: string[];
  documentationFiles?: CharacterDocumentationFile[];
};

type RenameLike = {
  displayName: string;
  knownAs?: string;
  folderName: string;
  franchise: string;
  reasoning: string;
};

type ClassifyLike = {
  primaryType: string;
  secondaryType: string | null;
  reasoning: string;
};

const PORTUGUESE_MARKERS = [
  ' personagem ',
  ' documentação ',
  ' pasta ',
  ' golpes ',
  ' nome ',
  ' indícios ',
  ' sinais ',
  ' porque ',
  ' com base ',
  ' os ',
  ' as ',
  ' para ',
  ' não ',
  ' foi ',
  ' mais ',
];

const ENGLISH_MARKERS = [
  ' the ',
  ' move ',
  ' moves ',
  ' without ',
  ' suggests ',
  ' likely ',
  ' appears ',
  ' character ',
  ' name ',
  ' comments ',
  ' documentation ',
  ' does not ',
  ' point to ',
];

const CLASSIFY_TYPE_EXPLANATIONS: Record<string, string> = {
  fire: 'há referências fortes a fogo, explosões ou chamas',
  ice: 'há referências fortes a gelo, frio ou congelamento',
  thunder: 'há referências fortes a eletricidade, raio ou descargas',
  wind: 'há referências fortes a vento, velocidade aérea ou pressão de ar',
  aqua: 'há referências fortes a água, mar ou ataques aquáticos',
  dark: 'há referências fortes a sombra, trevas ou temática sombria',
  light: 'há referências fortes a luz, pureza ou energia sagrada',
  necro: 'há referências fortes a veneno, morte, maldição ou necromancia',
  blade: 'há foco claro em espada, corte ou combate com lâminas',
  gunner: 'há foco claro em tiros, projéteis ou armamento de longo alcance',
  brawler: 'predominam comandos e golpes de combate direto, sem um elemento temático dominante',
  psycho: 'há sinais de poder mental, magia ou habilidades psíquicas',
  speed: 'há sinais de mobilidade alta, rushdown e execução veloz',
  guard: 'há sinais de defesa forte, resistência ou jogo mais seguro',
  chaos: 'os sinais são mistos e apontam para um estilo imprevisível ou híbrido',
  tech: 'há sinais de tecnologia, robótica, armamentos mecânicos ou energia artificial',
};

function cleanText(value?: string | null) {
  return (value || '').replace(/\s+/g, ' ').trim();
}

function isLikelyPortuguese(text?: string | null) {
  const normalized = ` ${cleanText(text).toLowerCase()} `;
  if (!normalized.trim()) return false;

  const ptHits = PORTUGUESE_MARKERS.filter((marker) => normalized.includes(marker)).length;
  const enHits = ENGLISH_MARKERS.filter((marker) => normalized.includes(marker)).length;

  return ptHits > 0 && ptHits >= enHits;
}

function listToSentence(items: string[]) {
  if (items.length === 0) return 'os metadados disponíveis';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} e ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

function summarizeSources(context: AITextContext, includeMoves = false) {
  const sources: string[] = [];

  if (includeMoves && context.moveNames?.length) {
    const sample = context.moveNames.filter(Boolean).slice(0, 3).join(', ');
    sources.push(sample ? `os golpes analisados (${sample})` : 'os golpes analisados');
  }

  if (context.documentationFiles?.length) sources.push('a documentação da pasta');
  if (context.comments?.length) sources.push('os comentários do .def');
  if (context.displayname || context.name) sources.push('o nome informado');

  return listToSentence(sources);
}

export function normalizeRenameResult<T extends RenameLike>(result: T, context: AITextContext): T {
  const reasoning = cleanText(result.reasoning);
  if (isLikelyPortuguese(reasoning)) {
    return { ...result, reasoning };
  }

  const displayName = result.displayName || context.displayname || context.name || 'não informado';
  const folderName = result.folderName || context.folderName || 'não informado';
  const sources = summarizeSources(context);
  const franchiseText = result.franchise && result.franchise.toLowerCase() !== 'original'
    ? `Os indícios apontam para a franquia "${result.franchise}".`
    : 'Os indícios apontam para um personagem original, então a franquia foi mantida como "original".';

  return {
    ...result,
    reasoning: `Usei ${sources} para padronizar o nome como "${displayName}" e a pasta como "${folderName}". ${franchiseText}`,
  };
}

export function normalizeClassifyResult<T extends ClassifyLike>(result: T, context: AITextContext): T {
  const reasoning = cleanText(result.reasoning);
  if (isLikelyPortuguese(reasoning)) {
    return { ...result, reasoning };
  }

  const subject = cleanText(context.displayname || context.name || context.folderName) || 'o personagem';
  const sources = summarizeSources(context, true);
  const explanation = CLASSIFY_TYPE_EXPLANATIONS[result.primaryType] || 'os indícios gerais apontam mais para esse arquétipo do que para os demais tipos disponíveis';
  const secondaryText = result.secondaryType ? ` Há sinais secundários de "${result.secondaryType}".` : '';

  return {
    ...result,
    reasoning: `Com base em ${sources}, ${subject === 'o personagem' ? subject : `"${subject}"`} se encaixa melhor em "${result.primaryType}" porque ${explanation}.${secondaryText}`,
  };
}