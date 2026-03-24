export type DocumentationFile = { name: string; content: string };

type Candidate = {
  value: string;
  score: number;
  reasons: string[];
};

const DISPLAY_NAME_BLOCKLIST = [
  "fighter factory",
  "created in fighter factory ultimate",
  "crivon hero",
  "crivonmugen",
  "personagem original",
  "mugenicos",
  "mgbr",
  "virtualltek",
  "scaner ex",
  "scaner-ex",
  "read this file",
  "leia este arquivo",
  "author",
  "version",
  "mugenversion",
  "data de lancamento",
];

const ALIAS_BLOCKLIST = [
  "fighter factory",
  "created in fighter factory ultimate",
  "personagem original",
  "mugenicos",
  "virtualltek",
  "read this file",
  "leia este arquivo",
  "author",
  "version",
  "mugenversion",
  "data de lancamento",
];

function normalizeForCompare(value: string) {
  return sanitizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase();
}

function titleCaseIfNeeded(value: string) {
  if (!value) return value;
  if (/[A-Z].*[A-Z]/.test(value) || /[a-z][A-Z]/.test(value)) return value.trim();
  return value
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function sanitizeText(value: string | undefined) {
  return (value || "")
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .replace(/ +/g, " ")
    .trim();
}

function cleanupDecorativeLine(value: string) {
  return sanitizeText(value)
    .replace(/^[;*#=\\/|_.°<>()\[\]\-\s]+/, "")
    .replace(/[;*#=\\/|_.°<>()\[\]\-\s]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function stripFolderPrefixes(value: string) {
  return sanitizeText(value)
    .replace(/^chars\//i, "")
    .replace(/^chars-/i, "")
    .replace(/^originals-/i, "")
    .replace(/^roster-/i, "")
    .replace(/^mugen-/i, "")
    .trim();
}

function cleanCharacterCandidate(raw: string) {
  let value = cleanupDecorativeLine(raw)
    .replace(/^name\s*=\s*/i, "")
    .replace(/^displayname\s*=\s*/i, "")
    .replace(/^character\s+name\s*[:=]\s*/i, "")
    .replace(/^chars\//i, "")
    .replace(/^data\/select\.def.*$/i, "")
    .replace(/^["']+|["']+$/g, "")
    .replace(/_/g, " ")
    .trim();

  if (value.includes("/")) value = value.split("/").pop() || value;
  value = value.replace(/\.def$/i, "");
  value = value.replace(/\s+/g, " ").trim();
  return titleCaseIfNeeded(value);
}

function cleanAliasCandidate(raw: string) {
  return cleanupDecorativeLine(raw)
    .replace(/^conhecido como\s*[:=-]?\s*/i, "")
    .replace(/^known as\s*[:=-]?\s*/i, "")
    .replace(/^alias\s*[:=-]?\s*/i, "")
    .replace(/^aka\s*[:=-]?\s*/i, "")
    .replace(/^["']+|["']+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function looksBlocked(value: string, blocklist: string[]) {
  const normalized = normalizeForCompare(value);
  return !normalized || blocklist.some((item) => normalized.includes(item));
}

function looksLikeHumanName(value: string) {
  return /^[A-ZÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ][\p{L}'-]+(?:\s+[A-ZÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ][\p{L}'-]+)+$/u.test(value);
}

function addCandidate(map: Map<string, Candidate>, raw: string, score: number, reason: string) {
  const value = cleanCharacterCandidate(raw);
  const normalized = normalizeForCompare(value);
  if (!value || value.length < 2 || value.length > 48) return;
  if (looksBlocked(value, DISPLAY_NAME_BLOCKLIST)) return;
  if (/^https?:/i.test(value)) return;
  if (/^(fraco|medio|m[eé]dio|forte|perto|longe)$/i.test(value)) return;

  const existing = map.get(normalized);
  const penalty = /(?:^|[\s-])(ex|beta|alpha|final|demo|test|v\d+)$/i.test(value) ? 1 : 0;
  const finalScore = score - penalty;

  if (existing) {
    existing.score += finalScore;
    existing.reasons.push(reason);
    if (value.length < existing.value.length && !looksLikeHumanName(value)) {
      existing.value = value;
    }
    return;
  }

  map.set(normalized, { value, score: finalScore, reasons: [reason] });
}

function addAliasCandidate(candidates: Candidate[], raw: string, score: number, reason: string, displayName?: string) {
  const value = cleanAliasCandidate(raw);
  const normalized = normalizeForCompare(value);
  if (!value || value.length < 3 || value.length > 60) return;
  if (looksBlocked(value, ALIAS_BLOCKLIST)) return;
  if (displayName && normalizeForCompare(displayName) === normalized) return;
  if (looksLikeHumanName(value)) return;

  const existing = candidates.find((item) => normalizeForCompare(item.value) === normalized);
  if (existing) {
    existing.score += score;
    existing.reasons.push(reason);
    return;
  }

  candidates.push({ value: titleCaseIfNeeded(value), score, reasons: [reason] });
}

function extractAuthorCharacterName(author: string) {
  const clean = sanitizeText(author).replace(/^["']+|["']+$/g, "");
  if (!clean) return "";
  if (clean.includes("(")) return clean.split("(")[0].trim();
  if (clean.includes(" - ")) return clean.split(" - ")[0].trim();
  if (clean.includes(" – ")) return clean.split(" – ")[0].trim();
  return clean.trim();
}

function detectPrefix(folderName?: string) {
  const folder = (folderName || "").toLowerCase();
  if (folder.startsWith("originals-")) return "originals-";
  if (folder.startsWith("chars-")) return "chars-";
  return "originals-";
}

function extractKnownAsFromDocs(displayName: string, comments: string[], docs: DocumentationFile[]) {
  const aliasCandidates: Candidate[] = [];

  for (const comment of comments || []) {
    addAliasCandidate(aliasCandidates, comment, 10, `Comentário do .def: ${sanitizeText(comment)}`, displayName);
  }

  for (const doc of docs) {
    const lines = sanitizeText(doc.content).split("\n");
    lines.slice(0, 80).forEach((line, index) => {
      const clean = sanitizeText(line);
      if (!clean) return;

      const explicitAlias = clean.match(/(?:conhecido como|known as|aka|alias)\s*[:=-]?\s*(.+)$/i);
      if (explicitAlias?.[1]) {
        addAliasCandidate(aliasCandidates, explicitAlias[1], 12, `${doc.name} linha ${index + 1}`, displayName);
        return;
      }

      if (index < 20) {
        addAliasCandidate(aliasCandidates, clean, 4, `${doc.name} linha ${index + 1}`, displayName);
      }
    });
  }

  aliasCandidates.sort((a, b) => b.score - a.score || a.value.length - b.value.length);
  return aliasCandidates[0];
}

function detectFranchise(folderName: string | undefined, docs: DocumentationFile[]) {
  const joined = docs.map((doc) => sanitizeText(doc.content)).join("\n").toLowerCase();
  if ((folderName || "").toLowerCase().startsWith("originals-") || joined.includes("personagem original")) {
    return "original";
  }
  return "original";
}

function inferTitleFromTheme(displayName: string, moveNames: string[], docs: DocumentationFile[]) {
  const corpus = `${moveNames.join(" ")} ${docs.map((doc) => doc.content).join(" ")}`.toLowerCase();
  if (corpus.includes("water") || corpus.includes("aqua") || corpus.includes("poseidon") || corpus.includes("acqua") || corpus.includes("agua")) {
    return "O Guardião das Águas";
  }
  if (corpus.includes("fire") || corpus.includes("flame") || corpus.includes("burn") || corpus.includes("fogo")) {
    return "A Chama Implacável";
  }
  if (corpus.includes("thunder") || corpus.includes("lightning") || corpus.includes("electric")) {
    return "O Senhor dos Trovões";
  }
  if (corpus.includes("shadow") || corpus.includes("dark") || corpus.includes("trevas")) {
    return "A Sombra Imortal";
  }
  if (corpus.includes("crivon")) {
    return "Crivon Hero";
  }
  return `A Lenda de ${displayName}`;
}

export function slugifyJoined(value: string) {
  return sanitizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toLowerCase();
}

export function extractCharacterIdentityLocally(input: {
  name?: string;
  displayname?: string;
  author?: string;
  folderName?: string;
  comments?: string[];
  moveNames?: string[];
  documentationFiles?: DocumentationFile[];
}) {
  const docs = (input.documentationFiles || []).slice(0, 20);
  const comments = (input.comments || []).map(sanitizeText).filter(Boolean);
  const evidence: string[] = [];
  const candidates = new Map<string, Candidate>();

  if (input.author) {
    const fromAuthor = extractAuthorCharacterName(input.author);
    addCandidate(candidates, fromAuthor, 9, `Campo author sugere personagem '${fromAuthor}'`);
  }

  if (input.displayname) addCandidate(candidates, input.displayname, 5, `Campo displayname: '${input.displayname}'`);
  if (input.name) addCandidate(candidates, stripFolderPrefixes(input.name), 4, `Campo name: '${input.name}'`);
  if (input.folderName) addCandidate(candidates, stripFolderPrefixes(input.folderName), 6, `Nome da pasta: '${input.folderName}'`);

  for (const doc of docs) {
    const lines = doc.content.split(/\n/);
    lines.forEach((rawLine, index) => {
      const line = sanitizeText(rawLine);
      if (!line) return;

      const copyrightMatch = line.match(/©+\s*([^©\n]+?)\s*©+/i);
      if (copyrightMatch?.[1]) {
        addCandidate(candidates, copyrightMatch[1], 10, `${doc.name} linha ${index + 1}: copyright`);
      }

      const installMatches = [...line.matchAll(/chars\/([A-Za-z0-9._-]+)/gi)];
      installMatches.forEach((match) => {
        addCandidate(candidates, match[1], 9, `${doc.name} linha ${index + 1}: caminho chars/${match[1]}`);
      });

      const authorLineMatch = line.match(/^author\s*[=:]\s*(.+)$/i);
      if (authorLineMatch?.[1]) {
        const fromAuthorLine = extractAuthorCharacterName(authorLineMatch[1]);
        addCandidate(candidates, fromAuthorLine, 9, `${doc.name} linha ${index + 1}: campo Author`);
      }

      const charVersionLine = line.match(/^_-\s*([^_]+?)\s*-_$/i);
      if (charVersionLine?.[1]) {
        addCandidate(candidates, charVersionLine[1], 7, `${doc.name} linha ${index + 1}: banner principal`);
      }
    });
  }

  const sortedCandidates = [...candidates.values()].sort((a, b) => b.score - a.score || a.value.length - b.value.length);
  const top = sortedCandidates[0];
  const displayName = top?.value || titleCaseIfNeeded(stripFolderPrefixes(input.folderName || input.name || "personagem"));
  evidence.push(...(top?.reasons || [`Fallback para nome usando pasta/campo name: '${displayName}'`]).slice(0, 8));

  const aliasCandidate = extractKnownAsFromDocs(displayName, comments, docs);
  if (aliasCandidate) evidence.push(...aliasCandidate.reasons.slice(0, 4).map((reason) => `KnownAs local: ${reason}`));

  const slug = slugifyJoined(displayName);
  const folderName = `${detectPrefix(input.folderName)}${slug}`;
  const franchise = detectFranchise(input.folderName, docs);
  const confidence = top ? Math.min(99, 70 + Math.round(top.score * 2.2)) : 55;

  return {
    displayName,
    knownAs: aliasCandidate?.value || "",
    slug,
    folderName,
    franchise,
    confidence,
    reasoningLines: evidence,
    needsWebKnownAs: !aliasCandidate,
    generatedKnownAsFallback: inferTitleFromTheme(displayName, input.moveNames || [], docs),
  };
}