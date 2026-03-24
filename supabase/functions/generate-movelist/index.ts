// v3.0 - 2026-03-24 - Nomes exatos dos golpes da documentação, nunca inventar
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

function trimText(value: string | undefined, max = 8000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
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
    const normalizedDocs = ((documentationFiles || []) as DocumentationFile[]).slice(0, 15);
    const docsStr = normalizedDocs.length
      ? normalizedDocs.map((doc) => `===== ARQUIVO: ${doc.name} =====\n${trimText(doc.content, 10000)}`).join("\n\n")
      : "Nenhum documento encontrado.";
    const commandsStr = normalizedCommands
      .map((c) => `${c.name}: ${c.command} (legível: ${c.commandReadable || c.command})`)
      .join("\n") || "nenhum comando encontrado";

    const systemPrompt = `Você é um especialista em personagens MUGEN responsável por gerar o arquivo movelist.dat.
Você recebe TODOS os arquivos de texto da pasta do personagem (README, TXT, NFO, DEF, HTML, etc.) e também os comandos parseados do arquivo .cmd.

═══════════════════════════════════════════════════════════════
SUA MISSÃO
═══════════════════════════════════════════════════════════════
Gerar o conteúdo completo do arquivo movelist.dat, que é exibido no jogo MUGEN quando o jogador pressiona a tecla de movelist durante a luta.

═══════════════════════════════════════════════════════════════
MÉTODO DE TRABALHO — SIGA RIGOROSAMENTE
═══════════════════════════════════════════════════════════════

PASSO 1: LEIA TODOS OS ARQUIVOS DE DOCUMENTAÇÃO
- Leia CADA arquivo fornecido, LINHA POR LINHA
- Procure seções como:
  * "Golpes Especiais" / "Special Moves" / "Specials"
  * "Hypers" / "Supers" / "Super Moves" / "Desperation Moves"
  * "Motions" / "EX Motions" / "Extras"
  * "Controles" / "Controls" / "Buttons"
  * Qualquer seção que liste golpes com seus comandos
- Para CADA golpe encontrado, anote:
  * Nome EXATO como escrito no documento (ex: "Cani Zahau", não "Scaner Fire")
  * Comando EXATO (ex: "D, DF, F+X")
  * Variações (fraco, médio, forte) se existirem
  * Em qual nível de poder é necessário (1000, 2000, 3000, etc.)

PASSO 2: CRUZE COM OS COMANDOS DO .CMD
- Compare os golpes encontrados na documentação com os comandos do .cmd
- Se um golpe está na documentação E no .cmd → USE O NOME DA DOCUMENTAÇÃO
- Se um golpe está no .cmd mas NÃO na documentação → use o nome técnico do .cmd como está
- Se um golpe está na documentação mas NÃO no .cmd → inclua mesmo assim, pode ser um golpe automático

PASSO 3: ORGANIZE NO FORMATO MOVELIST.DAT
Use este formato exato:

<#f0f000>:NOME DO PERSONAGEM:</>
<#f0f000>:Author: Nome do Autor:</>

<#f0f000>:BASIC MOVES:</>
Controles básicos (socos, chutes, pulos, corrida, etc.)

<#f0f000>:SPECIAL MOVES:</>
Golpes especiais com comandos

<#f0f000>:HYPER MOVES (Level 1 - 1000 Power):</>
Supers de nível 1

<#f0f000>:HYPER MOVES (Level 2 - 2000 Power):</>
Supers de nível 2 (se existirem)

<#f0f000>:HYPER MOVES (Level 3 - 3000 Power):</>
Supers de nível 3 (se existirem)

<#f0f000>:EXTRAS:</>
Provocações, agarrões, esquivas, etc.

═══════════════════════════════════════════════════════════════
REGRAS ABSOLUTAS — NUNCA VIOLE
═══════════════════════════════════════════════════════════════

1. NUNCA INVENTE NOMES DE GOLPES. Se você não encontrou o nome em nenhum arquivo, use o nome técnico do .cmd.
2. Se o README diz "Cani Zahau", o movelist DEVE dizer "Cani Zahau" — NÃO "Scaner Fire", NÃO "Linear Blade".
3. Se o README diz "LoopPress Pargoyle", use EXATAMENTE "LoopPress Pargoyle" — NÃO "Loop Press", NÃO "Pargoyle Strike".
4. Se o README diz "CrivonStar", use EXATAMENTE "CrivonStar" — NÃO "Crivon Star", NÃO "Star Slash".
5. Se o README diz "Hacuray Aquarius (Posseidon)", use EXATAMENTE esse nome — NÃO "Aqua Attack", NÃO "Water Geyser".
6. NÃO traduza nomes de golpes. "Spinning Pile Drive" continua "Spinning Pile Drive" — NÃO "Pilão Giratório".
7. NÃO renomeie golpes para ficar "mais bonito" ou "mais profissional". Use o nome ORIGINAL.
8. NÃO adicione golpes que não existem nos arquivos ou no .cmd.
9. Se o README tem variações (fraco/médio/forte), inclua TODAS as variações.
10. Use notação com setas Unicode: ↓ ↘ → ↙ ← ↑ ↗ ↖
11. Use botões: X, Y, Z (socos), A, B, C (chutes), Start
12. Títulos de seções em INGLÊS (SPECIAL MOVES, HYPER MOVES, etc.)
13. Nomes dos golpes NO IDIOMA ORIGINAL do documento (não traduza)
14. Se o README tem informações sobre paletas de cor, inclua uma seção PALETTES
15. Se o README tem curiosidades ou atualizações, inclua no final

═══════════════════════════════════════════════════════════════
FORMATO DE CADA GOLPE NO MOVELIST
═══════════════════════════════════════════════════════════════
<#00ff00>Nome Exato do Golpe</>
  ↓ ↘ → + X (fraco)
  ← ↓ ↙ → + Y (médio)  
  ← ↓ ↙ → + Z (forte)

Se tem variação com descrição:
<#00ff00>Nome do Golpe</> (no ar)
  ↘ ↓ ↙ + X

═══════════════════════════════════════════════════════════════
REGRA DE OURO
═══════════════════════════════════════════════════════════════
Se você leu "Debonair Knuckle" no README, o movelist TEM que dizer "Debonair Knuckle".
Se você leu "Vector CrivonStar" no README, o movelist TEM que dizer "Vector CrivonStar".
Se o README não menciona um golpe, e o .cmd tem "QCF_x", use "QCF_x" no movelist.
NUNCA invente um nome novo. NUNCA.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Gere o movelist.dat para este personagem MUGEN.
Leia TODOS os arquivos abaixo com atenção MÁXIMA para encontrar os nomes REAIS dos golpes.

═══════════════════════════════════════
METADADOS
═══════════════════════════════════════
- Nome: "${displayname || name || "Não informado"}"
- Autor: "${author || "Não informado"}"
- Pasta: "${folderName || "Não informado"}"
- Versão: "${versiondate || "não informada"}"
- Comentários do .def: ${(comments || []).slice(0, 15).join(" | ") || "nenhum"}

═══════════════════════════════════════
TODOS OS ARQUIVOS DE TEXTO DA PASTA
Leia CADA UM. Os nomes dos golpes estão AQUI.
═══════════════════════════════════════
${docsStr}

═══════════════════════════════════════
COMANDOS PARSEADOS DO ARQUIVO .CMD
(nomes técnicos — use APENAS se não houver nome melhor na documentação)
═══════════════════════════════════════
${commandsStr}

AGORA: Leia os arquivos, encontre os nomes REAIS dos golpes, e gere o movelist.dat COMPLETO usando os nomes EXATOS da documentação.`;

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
                    description: "Conteúdo completo do movelist.dat. Nomes EXATOS dos golpes como encontrados nos arquivos. NUNCA invente nomes.",
                  },
                  confidence: {
                    type: "number",
                    description: "Confiança de 0 a 100. Alta se os golpes vieram da documentação. Baixa se vieram apenas do .cmd.",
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
