// v5.0 - 2026-03-24 - FORCE REDEPLOY - Extração determinística, golpes SÓ da documentação
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { extractCharacterIdentityLocally, sanitizeText } from "../_shared/mugenExtraction.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type CommandEntry = {
  name: string;
  command: string;
  commandReadable?: string;
};

type DocumentationFile = {
  name: string;
  content: string;
};

type SectionName = "special" | "hyper" | "extra" | "other";

type MoveEntry = {
  name: string;
  section: Exclude<SectionName, "other">;
  details: string[];
  source: string;
};

const LABEL_ONLY_LINES = new Set([
  "fraco", "medio", "médio", "forte", "perto", "moderado", "longe", "curto alcance", "médio alcance", "medio alcance",
]);

function dedupe(items: string[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeLine(value: string) {
  return sanitizeText(value)
    .replace(/[\u0006®•]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function detectSection(line: string): SectionName {
  const normalized = line.toLowerCase();
  if (/golpes especiais|special moves|special attacks|specials/.test(normalized)) return "special";
  if (/hypers|super moves|super attacks|desperation|hyper moves/.test(normalized)) return "hyper";
  if (/ex motions|extras|extra techniques|misc|outras tecnicas/.test(normalized)) return "extra";
  return "other";
}

function isCommandLike(line: string) {
  const normalized = line.toLowerCase();
  return /(d|df|db|f|b|u|qcf|qcb|hcf|hcb|dp|360|start)/i.test(line) && /[+,]/.test(line)
    || /(quando defender|quando atacado|pressione|hold|vale no ar)/i.test(normalized)
    || /^[fbudxyzabc+\/,\s]+$/i.test(line);
}

function isLikelyMoveName(line: string) {
  if (!line || line.length < 3 || line.length > 70) return false;
  if (line.includes("=")) return false;
  if (isCommandLike(line)) return false;
  if (LABEL_ONLY_LINES.has(line.toLowerCase())) return false;
  if (/^(cores|instala[cç][aã]o|obrigado por jogar|enredo|data de lan|character version|mugenversion|author)/i.test(line)) return false;
  return /[A-Za-zÀ-ÿ]/.test(line);
}

function formatCommandText(line: string) {
  return normalizeLine(line)
    .replace(/\bD\b/g, "↓")
    .replace(/\bDF\b/g, "↘")
    .replace(/\bDB\b/g, "↙")
    .replace(/\bF\b/g, "→")
    .replace(/\bB\b/g, "←")
    .replace(/\bU\b/g, "↑")
    .replace(/\s*\+\s*/g, " + ")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\ba\b/g, "A")
    .replace(/\bb\b/g, "B")
    .replace(/\bc\b/g, "C")
    .replace(/\bx\b/g, "X")
    .replace(/\by\b/g, "Y")
    .replace(/\bz\b/g, "Z")
    .replace(/\bs\b/g, "Start")
    .trim();
}

function renderDetails(details: string[]) {
  const rendered: string[] = [];
  for (let index = 0; index < details.length; index += 1) {
    const current = details[index];
    const next = details[index + 1];

    if (next && !isCommandLike(current) && isCommandLike(next)) {
      rendered.push(`  ${current} — ${formatCommandText(next)}`);
      index += 1;
      continue;
    }

    rendered.push(`  ${isCommandLike(current) ? formatCommandText(current) : current}`);
  }
  return rendered;
}

function mergeMoves(moves: MoveEntry[]) {
  const grouped = new Map<string, MoveEntry>();

  for (const move of moves) {
    const key = `${move.section}:${move.name.toLowerCase()}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.details = dedupe([...existing.details, ...move.details]);
      continue;
    }

    grouped.set(key, { ...move, details: dedupe(move.details) });
  }

  return [...grouped.values()];
}

function extractMovesFromDocs(documentationFiles: DocumentationFile[]) {
  const results: MoveEntry[] = [];

  for (const doc of documentationFiles) {
    const lines = doc.content.split(/\n/);
    let currentSection: SectionName = "other";
    let currentMove: MoveEntry | null = null;

    for (const rawLine of lines) {
      const line = normalizeLine(rawLine);
      if (!line) continue;

      const detectedSection = detectSection(line);
      if (detectedSection !== "other") {
        currentSection = detectedSection;
        currentMove = null;
        continue;
      }

      if (currentSection === "other") continue;

      if (isLikelyMoveName(line)) {
        currentMove = {
          name: line,
          section: currentSection,
          details: [],
          source: doc.name,
        };
        results.push(currentMove);
        continue;
      }

      if (!currentMove) continue;
      if (isCommandLike(line) || line.length <= 40) {
        currentMove.details.push(line);
      }
    }
  }

  return mergeMoves(results).filter((move) => move.details.length > 0 || move.name.length > 0);
}

function inferFallbackMoves(commands: CommandEntry[]) {
  return commands
    .filter((entry) => /qcf2|qcf|qcb|dp|pile|bqcd|holdfwd2|holdback2|holdup2|roll|counter|recover/i.test(entry.name))
    .map<MoveEntry>((entry) => ({
      name: entry.name,
      section: /qcf2/i.test(entry.name) ? "hyper" : /roll|counter|recover|hold/i.test(entry.name) ? "extra" : "special",
      details: [entry.commandReadable || entry.command],
      source: ".cmd",
    }));
}

function renderSection(title: string, moves: MoveEntry[]) {
  if (!moves.length) return "";
  return [
    `<#f0f000>:${title}:</>`,
    ...moves.flatMap((move) => [
      `<#00ff00>${move.name}</>`,
      ...(move.details.length ? renderDetails(move.details) : ["  (sem detalhe textual; extraído do .cmd)"]),
    ]),
    "",
  ].join("\n");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      name, displayname, author, folderName, comments,
      commands, documentationFiles,
    } = await req.json();

    const normalizedCommands = (commands || []) as CommandEntry[];
    const normalizedDocs = ((documentationFiles || []) as DocumentationFile[]).slice(0, 20);

    console.log("[generate-movelist v5.0] docs:", normalizedDocs.map(d => d.name));

    const identity = extractCharacterIdentityLocally({
      name,
      displayname,
      author,
      folderName,
      comments,
      moveNames: normalizedCommands.map((entry) => entry.name),
      documentationFiles: normalizedDocs,
    });

    const documentedMoves = extractMovesFromDocs(normalizedDocs);
    console.log("[generate-movelist v5.0] documented moves:", documentedMoves.map(m => `${m.section}:${m.name}`));

    const fallbackMoves = documentedMoves.length ? [] : inferFallbackMoves(normalizedCommands);
    const allMoves = mergeMoves([...documentedMoves, ...fallbackMoves]);

    const specialMoves = allMoves.filter((move) => move.section === "special");
    const hyperMoves = allMoves.filter((move) => move.section === "hyper");
    const extraMoves = allMoves.filter((move) => move.section === "extra");

    const headerName = identity.knownAs ? `${identity.displayName} (${identity.knownAs})` : identity.displayName;
    const movelistDat = [
      `<#f0f000>:${headerName}:</>`,
      `Author: ${sanitizeText(author || "Não informado")}`,
      "",
      `<#f0f000>:COMMANDS:</>`,
      ` → / ←            Movimento`,
      ` ↓                Agachar`,
      ` → →              Dash`,
      ` ← ←              Back Dash`,
      ` ↓, ↑             Pulo alto / salto`,
      ` A B C / X Y Z    Botões do personagem`,
      ` Start            Taunt`,
      "",
      renderSection("SPECIAL ATTACKS", specialMoves),
      renderSection("SUPER MOVES", hyperMoves),
      renderSection("EXTRAS", extraMoves),
      "- End of Commands -",
    ].filter(Boolean).join("\n");

    const documentedCount = documentedMoves.length;
    const totalCount = allMoves.length || 1;
    const confidence = Math.max(60, Math.min(99, Math.round((documentedCount / totalCount) * 100) || 70));

    return new Response(JSON.stringify({ movelistDat, confidence }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-movelist error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});