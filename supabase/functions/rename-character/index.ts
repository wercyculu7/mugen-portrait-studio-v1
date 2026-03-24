// v6.0 - 2026-03-24 - ALL CODE INLINED - no _shared imports
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ===== INLINED mugenExtraction =====
type DocFile = { name: string; content: string };
type Candidate = { value: string; score: number; reasons: string[] };

const NAME_BLOCKLIST = ["fighter factory", "created in fighter factory ultimate", "personagem original", "mugenicos", "mgbr", "virtualltek", "read this file", "leia este arquivo"];
const ALIAS_BLOCKLIST = ["fighter factory", "created in fighter factory ultimate", "personagem original", "mugenicos", "virtualltek", "read this file", "leia este arquivo"];

function sanitizeText(v: string | undefined) {
  return (v || "").replace(/\u0000/g, "").replace(/\r/g, "").replace(/\t/g, " ").replace(/ +/g, " ").trim();
}
function norm(v: string) { return sanitizeText(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, " ").trim().toLowerCase(); }
function titleCase(v: string) {
  if (!v) return v;
  if (/[A-Z].*[A-Z]/.test(v) || /[a-z][A-Z]/.test(v)) return v.trim();
  return v.toLowerCase().split(/\s+/).filter(Boolean).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}
function cleanDeco(v: string) { return sanitizeText(v).replace(/^[;*#=\\/|_.°<>()\[\]\-\s]+/, "").replace(/[;*#=\\/|_.°<>()\[\]\-\s]+$/, "").replace(/\s{2,}/g, " ").trim(); }
function stripPrefixes(v: string) { return sanitizeText(v).replace(/^chars\//i, "").replace(/^chars-/i, "").replace(/^originals-/i, "").replace(/^roster-/i, "").replace(/^mugen-/i, "").trim(); }
function cleanCandidate(raw: string) {
  let v = cleanDeco(raw).replace(/^name\s*=\s*/i, "").replace(/^displayname\s*=\s*/i, "").replace(/^character\s+name\s*[:=]\s*/i, "").replace(/^chars\//i, "").replace(/^data\/select\.def.*$/i, "").replace(/^["']+|["']+$/g, "").replace(/_/g, " ").trim();
  if (v.includes("/")) v = v.split("/").pop() || v;
  v = v.replace(/\.def$/i, "").replace(/\s+/g, " ").trim();
  return titleCase(v);
}
function cleanAlias(raw: string) { return cleanDeco(raw).replace(/^conhecido como\s*[:=-]?\s*/i, "").replace(/^known as\s*[:=-]?\s*/i, "").replace(/^alias\s*[:=-]?\s*/i, "").replace(/^aka\s*[:=-]?\s*/i, "").replace(/^["']+|["']+$/g, "").replace(/\s+/g, " ").trim(); }
function blocked(v: string, list: string[]) { const n = norm(v); return !n || list.some(i => n.includes(i)); }
function isHumanName(v: string) { return /^[A-ZÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ][\p{L}'-]+(?:\s+[A-ZÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ][\p{L}'-]+)+$/u.test(v); }

function addCand(map: Map<string, Candidate>, raw: string, score: number, reason: string) {
  const v = cleanCandidate(raw); const n = norm(v);
  if (!v || v.length < 2 || v.length > 48 || blocked(v, NAME_BLOCKLIST) || /^https?:/i.test(v) || /^(fraco|medio|m[eé]dio|forte|perto|longe)$/i.test(v)) return;
  const penalty = /(?:^|[\s-])(ex|beta|alpha|final|demo|test|v\d+)$/i.test(v) ? 1 : 0;
  const s = score - penalty;
  const ex = map.get(n);
  if (ex) { ex.score += s; ex.reasons.push(reason); if (v.length < ex.value.length && !isHumanName(v)) ex.value = v; return; }
  map.set(n, { value: v, score: s, reasons: [reason] });
}

function addAlias(list: Candidate[], raw: string, score: number, reason: string, dn?: string) {
  const v = cleanAlias(raw); const n = norm(v);
  if (!v || v.length < 3 || v.length > 60 || blocked(v, ALIAS_BLOCKLIST) || (dn && norm(dn) === n) || isHumanName(v)) return;
  const ex = list.find(i => norm(i.value) === n);
  if (ex) { ex.score += score; ex.reasons.push(reason); return; }
  list.push({ value: titleCase(v), score, reasons: [reason] });
}

function authorCharName(author: string) {
  const c = sanitizeText(author).replace(/^["']+|["']+$/g, "");
  if (!c) return "";
  if (c.includes("(")) return c.split("(")[0].trim();
  if (c.includes(" - ")) return c.split(" - ")[0].trim();
  if (c.includes(" – ")) return c.split(" – ")[0].trim();
  return c.trim();
}

function detectPrefix(f?: string) { const l = (f || "").toLowerCase(); return l.startsWith("originals-") ? "originals-" : l.startsWith("chars-") ? "chars-" : "originals-"; }
function slugify(v: string) { return sanitizeText(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "").toLowerCase(); }

function inferTitle(dn: string, moves: string[], docs: DocFile[]) {
  const corpus = `${moves.join(" ")} ${docs.map(d => d.content).join(" ")}`.toLowerCase();
  if (/water|aqua|poseidon|acqua|agua/.test(corpus)) return "O Guardião das Águas";
  if (/fire|flame|burn|fogo/.test(corpus)) return "A Chama Implacável";
  if (/thunder|lightning|electric/.test(corpus)) return "O Senhor dos Trovões";
  if (/shadow|dark|trevas/.test(corpus)) return "A Sombra Imortal";
  if (/crivon/.test(corpus)) return "Crivon Hero";
  return `A Lenda de ${dn}`;
}

function extractIdentity(input: { name?: string; displayname?: string; author?: string; folderName?: string; comments?: string[]; moveNames?: string[]; documentationFiles?: DocFile[] }) {
  const docs = (input.documentationFiles || []).slice(0, 20);
  const comments = (input.comments || []).map(sanitizeText).filter(Boolean);
  const evidence: string[] = [];
  const candidates = new Map<string, Candidate>();

  if (input.author) { const a = authorCharName(input.author); addCand(candidates, a, 9, `author => '${a}'`); }
  if (input.displayname) addCand(candidates, input.displayname, 5, `displayname: '${input.displayname}'`);
  if (input.name) addCand(candidates, stripPrefixes(input.name), 4, `name: '${input.name}'`);
  if (input.folderName) addCand(candidates, stripPrefixes(input.folderName), 6, `pasta: '${input.folderName}'`);

  for (const doc of docs) {
    doc.content.split(/\n/).forEach((raw, i) => {
      const line = sanitizeText(raw); if (!line) return;
      const cr = line.match(/©+\s*([^©\n]+?)\s*©+/i);
      if (cr?.[1]) addCand(candidates, cr[1], 10, `${doc.name}:${i + 1} copyright`);
      for (const m of line.matchAll(/chars\/([A-Za-z0-9._-]+)/gi)) addCand(candidates, m[1], 9, `${doc.name}:${i + 1} chars/${m[1]}`);
      const al = line.match(/^author\s*[=:]\s*(.+)$/i);
      if (al?.[1]) addCand(candidates, authorCharName(al[1]), 9, `${doc.name}:${i + 1} Author`);
      const bn = line.match(/^_-\s*([^_]+?)\s*-_$/i);
      if (bn?.[1]) addCand(candidates, bn[1], 7, `${doc.name}:${i + 1} banner`);
    });
  }

  const sorted = [...candidates.values()].sort((a, b) => b.score - a.score || a.value.length - b.value.length);
  const top = sorted[0];
  const displayName = top?.value || titleCase(stripPrefixes(input.folderName || input.name || "personagem"));
  evidence.push(...(top?.reasons || [`fallback: '${displayName}'`]).slice(0, 8));

  // knownAs from comments and docs
  const aliasCands: Candidate[] = [];
  for (const c of comments) addAlias(aliasCands, c, 10, `comentário .def`, displayName);
  for (const doc of docs) {
    sanitizeText(doc.content).split("\n").slice(0, 80).forEach((line, i) => {
      const c = sanitizeText(line); if (!c) return;
      const ea = c.match(/(?:conhecido como|known as|aka|alias)\s*[:=-]?\s*(.+)$/i);
      if (ea?.[1]) { addAlias(aliasCands, ea[1], 12, `${doc.name}:${i + 1}`, displayName); return; }
      if (i < 20) addAlias(aliasCands, c, 4, `${doc.name}:${i + 1}`, displayName);
    });
  }
  aliasCands.sort((a, b) => b.score - a.score || a.value.length - b.value.length);
  const alias = aliasCands[0];

  const slug = slugify(displayName);
  const folderName = `${detectPrefix(input.folderName)}${slug}`;
  const isOriginal = (input.folderName || "").toLowerCase().startsWith("originals-") || docs.some(d => d.content.toLowerCase().includes("personagem original"));

  return {
    displayName, knownAs: alias?.value || "", slug, folderName,
    franchise: isOriginal ? "original" : "original",
    confidence: top ? Math.min(99, 70 + Math.round(top.score * 2.2)) : 55,
    reasoningLines: evidence,
    needsWebKnownAs: !alias,
    generatedKnownAsFallback: inferTitle(displayName, input.moveNames || [], docs),
  };
}
// ===== END INLINED =====

function collectOutputText(data: any) {
  const texts: string[] = [];
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const content of item.content || []) {
      if (content?.type === "output_text" && content.text) texts.push(content.text);
    }
  }
  return texts.join("\n").trim();
}

async function runWebResearch(apiKey: string, context: { displayName: string; author?: string }) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4.1",
      tools: [{ type: "web_search" }],
      input: `Pesquise na web SOMENTE para complementar um personagem MUGEN já identificado localmente.\n\nNome confirmado localmente: ${context.displayName}\nAutor relacionado: ${sanitizeText(context.author || "não informado")}\n\nREGRAS:\n- NÃO tente renomear o personagem.\n- Procure apenas um possible knownAs/apelido/título e se ele é original ou pertence a alguma franquia.\n- Se não houver evidência clara, escreva vazio.\n\nResponda EXATAMENTE neste formato:\nknownAs: <valor ou vazio>\nfranchise: <valor ou original>\nevidence: <1 frase curta em português>`,
    }),
  });
  if (!response.ok) { console.error("web search error:", response.status, await response.text()); return { knownAs: "", franchise: "", evidence: "Pesquisa web indisponível." }; }
  const text = collectOutputText(await response.json());
  return {
    knownAs: text.match(/knownAs:\s*(.*)/i)?.[1]?.trim() || "",
    franchise: text.match(/franchise:\s*(.*)/i)?.[1]?.trim() || "",
    evidence: text.match(/evidence:\s*(.*)/i)?.[1]?.trim() || "Pesquisa web sem evidência útil.",
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();
    console.log("[rename-character v6.0] INPUT:", JSON.stringify({ name, displayname, author, folderName }));

    const local = extractIdentity({ name, displayname, author, folderName, comments, moveNames, documentationFiles });
    console.log("[rename-character v6.0] LOCAL:", JSON.stringify({ displayName: local.displayName, knownAs: local.knownAs, slug: local.slug, needsWeb: local.needsWebKnownAs }));

    let webKnownAs = "", webFranchise = "", webEvidence = "Pesquisa web não foi necessária.";
    if (local.needsWebKnownAs) {
      const key = Deno.env.get("OPENAI_API_KEY");
      if (key) {
        const web = await runWebResearch(key, { displayName: local.displayName, author });
        webKnownAs = sanitizeText(web.knownAs); webFranchise = sanitizeText(web.franchise); webEvidence = web.evidence;
      }
    }

    const knownAs = local.knownAs || webKnownAs || local.generatedKnownAsFallback;
    const franchise = local.franchise !== "original" ? local.franchise : sanitizeText(webFranchise || "original");
    console.log("[rename-character v6.0] FINAL:", JSON.stringify({ displayName: local.displayName, knownAs, franchise }));

    const reasoning = [
      `[v6.0] Nome principal: '${local.displayName}'.`,
      ...local.reasoningLines.map(l => `- ${l}`),
      local.knownAs ? `KnownAs local: '${local.knownAs}'.` : "KnownAs não encontrado nos arquivos.",
      webKnownAs ? `Web: '${webKnownAs}'.` : "Web não trouxe apelido; fallback usado.",
      `Franquia: '${franchise}'. Evidência web: ${webEvidence}`,
    ].join("\n");

    return new Response(JSON.stringify({ displayName: local.displayName, knownAs, slug: local.slug, folderName: local.folderName, franchise, confidence: local.confidence, reasoning }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rename-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
