import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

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

function trimText(value: string | undefined, max = 4000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Extract REAL move names from documentation files (README, TXT, etc.)
 * This is the PRIMARY source of truth for move names.
 */
function extractDocumentedMoves(docs: DocumentationFile[]): string {
  const allText = docs.map(d => d.content || "").join("\n");
  
  // Look for sections with move names and commands
  const lines = allText.split("\n");
  const moveLines: string[] = [];
  let inMoveSection = false;
  
  for (const line of lines) {
    const trimmed = line.trim();
    // Detect move section headers
    if (/golpes|specials|hypers|motions|moves|comandos|attacks|supers/i.test(trimmed)) {
      inMoveSection = true;
      moveLines.push(`--- ${trimmed} ---`);
      continue;
    }
    // Detect section end markers
    if (/^\.{3,}|^-{3,}|^={3,}|^cores:|^enredo:|^paleta|^instalação|^já conclu/i.test(trimmed)) {
      if (inMoveSection && moveLines.length > 2) {
        inMoveSection = false;
      }
      continue;
    }
    // Capture move names (lines with ® or move-like patterns)
    if (trimmed.length > 0 && trimmed.length < 120) {
      // Lines with ® symbol, or containing command notation (D, DF, F, etc.)
      if (/®|[DFBU],\s*[DFBU]|[+][XYZABC]/i.test(trimmed) || 
          (inMoveSection && trimmed.length > 1)) {
        moveLines.push(trimmed);
      }
    }
  }
  
  return moveLines.join("\n");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      name, displayname, author, folderName, comments,
      commands, versiondate, documentationFiles, defFields,
    } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const normalizedCommands = (commands || []) as CommandEntry[];
    const normalizedDocs = ((documentationFiles || []) as DocumentationFile[]).slice(0, 10);
    const docsStr = normalizedDocs.length
      ? normalizedDocs.map((doc) => `### ${doc.name}\n${trimText(doc.content, 9000)}`).join("\n\n")
      : "Nenhum documento auxiliar encontrado.";
    const commandsStr = normalizedCommands
      .map((c) => `${c.name}: ${c.command} (legível: ${c.commandReadable || c.command})`)
      .join("\n") || "none";

    // Extract REAL move names from docs BEFORE sending to AI
    const documentedMoves = extractDocumentedMoves(normalizedDocs);

    const systemPrompt = `Você é um especialista em personagens MUGEN. Gere o movelist.dat para este personagem.

## REGRAS ABSOLUTAS — NUNCA VIOLE ESTAS REGRAS:

1. **NUNCA INVENTE NOMES DE GOLPES.** Use APENAS os nomes que aparecem na documentação (README, TXT) ou nos comandos do .cmd.
2. Se o README diz "Cani Zahau", o movelist DEVE dizer "Cani Zahau" — NÃO "Scaner Fire", NÃO "Linear Blade", NÃO traduza.
3. Se o README diz "LoopPress Pargoyle", use EXATAMENTE "LoopPress Pargoyle".
4. Se o README diz "CrivonStar", use EXATAMENTE "CrivonStar".
5. Se o README diz "Hacuray Aquarius (Posseidon)", use EXATAMENTE esse nome.
6. Se o README diz "Vector CrivonStar", use EXATAMENTE "Vector CrivonStar".
7. Se o README diz "Vector Hyakuretsu-Shinken", use EXATAMENTE "Vector Hyakuretsu-Shinken".
8. **NÃO traduza** nomes de golpes. "Spinning Pile Drive" continua "Spinning Pile Drive", NÃO "Heavy Pile Driver".
9. **NÃO renomeie** golpes para ficar "mais bonito". Use o nome ORIGINAL.
10. Se um golpe aparece no .cmd mas NÃO tem nome no README, use o nome técnico do .cmd (ex: "QCF_x").
11. Os comandos devem usar a notação com setas: ↓ ↘ → ↙ ← ↑, e botões X/Y/Z/A/B/C.
12. Formato do movelist.dat: cabeçalhos com <#f0f000>:TÍTULO:</>, em INGLÊS para os títulos das seções.
13. O conteúdo dentro das seções pode manter os nomes originais (que podem ser em qualquer idioma).

## FONTES DE DADOS (em ordem de prioridade):
1. GOLPES DOCUMENTADOS (README/TXT) — fonte PRINCIPAL, nomes EXATOS
2. Comandos do .cmd — para comandos que não estão no README
3. NUNCA invente a partir do nada`;

    const userPrompt = `Gere o movelist.dat para este personagem MUGEN.

METADADOS:
- Nome: "${displayname || name || "Não informado"}"
- Autor: "${author || "Não informado"}"
- Pasta: "${folderName || "Não informado"}"

═══════════════════════════════════════
GOLPES REAIS EXTRAÍDOS DA DOCUMENTAÇÃO (USE ESTES NOMES EXATOS!)
═══════════════════════════════════════
${documentedMoves || "Nenhum golpe encontrado na documentação."}

═══════════════════════════════════════
DOCUMENTAÇÃO COMPLETA
═══════════════════════════════════════
${docsStr}

═══════════════════════════════════════
COMANDOS DO .CMD (nomes técnicos)
═══════════════════════════════════════
${commandsStr}

LEMBRE-SE: Use os nomes EXATOS dos golpes da documentação. NÃO invente nomes novos. NÃO traduza nomes de golpes.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_movelist",
              description: "Define o movelist.dat do personagem usando nomes REAIS da documentação",
              parameters: {
                type: "object",
                properties: {
                  movelistDat: {
                    type: "string",
                    description: "Conteúdo completo do movelist.dat. Use nomes EXATOS dos golpes da documentação. NUNCA invente nomes.",
                  },
                  confidence: {
                    type: "number",
                    description: "Confiança de 0 a 100",
                  },
                },
                required: ["movelistDat", "confidence"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_movelist" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("generate-movelist AI error:", response.status, errorText);
      throw new Error("Erro no gateway de IA");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("Sem resposta estruturada da IA");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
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
