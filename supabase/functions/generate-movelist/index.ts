// v6.0 - 2026-03-24 - ALL CODE INLINED - no _shared imports
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function sanitizeText(v: string | undefined) {
  return (v || "").replace(/\u0000/g, "").replace(/\r/g, "").replace(/\t/g, " ").replace(/ +/g, " ").trim();
}

type CmdEntry = { name: string; command: string; commandReadable?: string };
type DocFile = { name: string; content: string };
type Section = "special" | "hyper" | "extra" | "other";
type Move = { name: string; section: Exclude<Section, "other">; details: string[]; source: string };

const LABELS = new Set(["fraco", "medio", "médio", "forte", "perto", "moderado", "longe", "curto alcance", "médio alcance", "medio alcance", "longo alcance"]);

function normLine(v: string) { return sanitizeText(v).replace(/[\u0006®•]/g, "").replace(/\s+/g, " ").trim(); }

function detectSec(line: string): Section {
  const n = line.toLowerCase();
  if (/golpes especiais|special moves|special attacks|specials/.test(n)) return "special";
  if (/hypers|super moves|super attacks|desperation|hyper moves/.test(n)) return "hyper";
  if (/ex motions|extras|extra techniques|misc|outras tecnicas/.test(n)) return "extra";
  return "other";
}

function isCmd(line: string) {
  const n = line.toLowerCase();
  return (/(d|df|db|f|b|u|qcf|qcb|hcf|hcb|dp|360|start)/i.test(line) && /[+,]/.test(line))
    || /(quando defender|quando atacado|pressione|hold|vale no ar)/i.test(n)
    || /^[fbudxyzabc+\/,\s]+$/i.test(line);
}

function isMoveName(line: string) {
  if (!line || line.length < 3 || line.length > 70 || line.includes("=") || isCmd(line)) return false;
  if (LABELS.has(line.toLowerCase())) return false;
  if (/^(cores|instala[cç][aã]o|obrigado por jogar|enredo|data de lan|character version|mugenversion|author|obs|para usa)/i.test(line)) return false;
  if (/^\.+$/.test(line)) return false;
  return /[A-Za-zÀ-ÿ]/.test(line);
}

function fmtCmd(line: string) {
  return normLine(line).replace(/\bD\b/g, "↓").replace(/\bDF\b/g, "↘").replace(/\bDB\b/g, "↙").replace(/\bF\b/g, "→").replace(/\bB\b/g, "←").replace(/\bU\b/g, "↑")
    .replace(/\s*\+\s*/g, " + ").replace(/\s*,\s*/g, ", ")
    .replace(/\ba\b/g, "A").replace(/\bb\b/g, "B").replace(/\bc\b/g, "C").replace(/\bx\b/g, "X").replace(/\by\b/g, "Y").replace(/\bz\b/g, "Z").replace(/\bs\b/g, "Start").trim();
}

function renderDetails(details: string[]) {
  const r: string[] = [];
  for (let i = 0; i < details.length; i++) {
    const cur = details[i], nxt = details[i + 1];
    if (nxt && !isCmd(cur) && isCmd(nxt)) { r.push(`  ${cur} — ${fmtCmd(nxt)}`); i++; continue; }
    r.push(`  ${isCmd(cur) ? fmtCmd(cur) : cur}`);
  }
  return r;
}

function dedupe(items: string[]) { const s = new Set<string>(); return items.filter(i => { const k = i.toLowerCase(); if (s.has(k)) return false; s.add(k); return true; }); }

function mergeMoves(moves: Move[]) {
  const g = new Map<string, Move>();
  for (const m of moves) {
    const k = `${m.section}:${m.name.toLowerCase()}`;
    const ex = g.get(k);
    if (ex) { ex.details = dedupe([...ex.details, ...m.details]); continue; }
    g.set(k, { ...m, details: dedupe(m.details) });
  }
  return [...g.values()];
}

function extractFromDocs(docs: DocFile[]) {
  const results: Move[] = [];
  for (const doc of docs) {
    let sec: Section = "other", cur: Move | null = null;
    for (const raw of doc.content.split(/\n/)) {
      const line = normLine(raw); if (!line) continue;
      const ds = detectSec(line);
      if (ds !== "other") { sec = ds; cur = null; continue; }
      if (sec === "other") continue;
      if (isMoveName(line)) { cur = { name: line, section: sec, details: [], source: doc.name }; results.push(cur); continue; }
      if (!cur) continue;
      if (isCmd(line) || line.length <= 40) cur.details.push(line);
    }
  }
  return mergeMoves(results).filter(m => m.details.length > 0 || m.name.length > 0);
}

function fallbackFromCmd(cmds: CmdEntry[]) {
  return cmds.filter(e => /qcf2|qcf|qcb|dp|pile|bqcd|holdfwd2|holdback2|holdup2|roll|counter|recover/i.test(e.name))
    .map<Move>(e => ({ name: e.name, section: /qcf2/i.test(e.name) ? "hyper" : /roll|counter|recover|hold/i.test(e.name) ? "extra" : "special", details: [e.commandReadable || e.command], source: ".cmd" }));
}

function renderSection(title: string, moves: Move[]) {
  if (!moves.length) return "";
  return [`<#f0f000>:${title}:</>`, ...moves.flatMap(m => [`<#00ff00>${m.name}</>`, ...(m.details.length ? renderDetails(m.details) : ["  (extraído do .cmd)"])]), ""].join("\n");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { name, displayname, author, commands, documentationFiles } = await req.json();
    const cmds = (commands || []) as CmdEntry[];
    const docs = ((documentationFiles || []) as DocFile[]).slice(0, 20);

    console.log("[generate-movelist v6.0] docs:", docs.map(d => d.name));

    const docMoves = extractFromDocs(docs);
    console.log("[generate-movelist v6.0] documented moves:", docMoves.map(m => `${m.section}:${m.name}`));

    const fb = docMoves.length ? [] : fallbackFromCmd(cmds);
    const all = mergeMoves([...docMoves, ...fb]);

    const specials = all.filter(m => m.section === "special");
    const hypers = all.filter(m => m.section === "hyper");
    const extras = all.filter(m => m.section === "extra");

    const charName = sanitizeText(displayname || name || "Personagem");
    const movelistDat = [
      `<#f0f000>:${charName}:</>`,
      `Author: ${sanitizeText(author || "Não informado")}`,
      "",
      `<#f0f000>:COMMANDS:</>`,
      ` → / ←            Movimento`,
      ` ↓                Agachar`,
      ` → →              Dash`,
      ` ← ←              Back Dash`,
      ` ↓, ↑             Pulo alto / salto`,
      ` A B C / X Y Z    Botões`,
      ` Start            Taunt`,
      "",
      renderSection("SPECIAL ATTACKS", specials),
      renderSection("SUPER MOVES", hypers),
      renderSection("EXTRAS", extras),
      "- End of Commands -",
    ].filter(Boolean).join("\n");

    const conf = Math.max(60, Math.min(99, Math.round((docMoves.length / (all.length || 1)) * 100) || 70));
    return new Response(JSON.stringify({ movelistDat, confidence: conf }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("generate-movelist error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});