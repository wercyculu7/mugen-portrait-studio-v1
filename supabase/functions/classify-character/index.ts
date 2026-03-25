import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DocumentationFile = {
  name: string;
  content: string;
};

function trimText(value: string | undefined, max = 6000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles, characterDescription } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const docs = (documentationFiles || []) as DocumentationFile[];
    const docsText = docs
      .slice(0, 12)
      .map((doc) => `===== ARQUIVO: ${doc.name} =====\n${trimText(doc.content, 6000)}`)
      .join("\n\n");

    const systemPrompt = `Você é um analista especializado em personagens de luta MUGEN. Sua tarefa é classificar o TIPO elemental/combate de um personagem.

Você recebe TODOS os arquivos de texto da pasta do personagem E opcionalmente uma descrição/história do personagem obtida da web. Você DEVE usar TODAS as fontes disponíveis.

═══════════════════════════════════════════════════════════════
MÉTODO DE ANÁLISE
═══════════════════════════════════════════════════════════════

PASSO 1: LEIA A DESCRIÇÃO/HISTÓRIA DO PERSONAGEM (se disponível)
- Esta é a fonte MAIS CONFIÁVEL para determinar o tipo elemental
- Se a história menciona poderes de fogo, gelo, água, etc., USE ISSO como base principal
- Exemplos: "manipulates flames" → fire, "controls ice" → ice, "water-based powers" → aqua

PASSO 2: LEIA TODOS OS ARQUIVOS DE DOCUMENTAÇÃO
- Leia CADA arquivo de documentação fornecido
- Procure descrições do personagem, seus poderes, elementos, temáticas
- Procure nomes dos golpes que indicam elemento

PASSO 3: ANALISE OS NOMES DOS GOLPES
- Golpes com "fire", "flame", "burn", "blaze", "orochinagi", "rekka" → fire
- Golpes com "ice", "freeze", "cold", "frost" → ice
- Golpes com "thunder", "lightning", "electric", "spark", "plasma" → thunder
- Golpes com "wind", "tornado", "hurricane" → wind
- Golpes com "water", "aqua", "wave", "flood", "hacuray", "posseidon" → aqua
- Golpes com "dark", "shadow", "death", "demon", "magatama" → dark
- Golpes com "light", "holy", "sacred", "divine" → light
- Golpes com "poison", "toxic", "venom", "necro" → necro
- Golpes com "sword", "blade", "slash", "cut" → blade
- Golpes com "gun", "shoot", "bullet", "missile", "beam" → gunner
- Golpes com "psycho", "telekinesis", "mental" → psycho
- Golpes com "robot", "mecha", "laser", "tech" → tech
- Se predomina combate corpo a corpo sem elemento → brawler
- Se tem muitos dashes, rushes → speed
- Se tem muita defesa, counters → guard
- Se é mistura de vários elementos → chaos

PASSO 4: CRUZAR INFORMAÇÕES
- A descrição/história do personagem tem PRIORIDADE sobre nomes de golpes genéricos
- Se a história diz "manipula chamas" mas os golpes têm nomes genéricos → fire (não brawler)
- Se não há história disponível, baseie-se nos golpes e documentação

═══════════════════════════════════════════════════════════════
TIPOS DISPONÍVEIS (NÃO TRADUZA — mantenha em inglês)
═══════════════════════════════════════════════════════════════
fire, ice, thunder, wind, aqua, dark, light, necro, blade, gunner, brawler, psycho, speed, guard, chaos, tech

═══════════════════════════════════════════════════════════════
REGRAS
═══════════════════════════════════════════════════════════════
1. Todo personagem DEVE ter um primaryType
2. secondaryType é opcional ("none" se não houver)
3. "brawler" é o padrão APENAS se não houver nenhum elemento claro em NENHUMA fonte
4. O campo reasoning DEVE ser em português brasileiro
5. Prioridade: descrição/história > documentação > nomes dos golpes > nome do personagem
6. NÃO traduza os tipos para português — use os nomes em inglês

Você DEVE responder usando a ferramenta fornecida.`;

    // Build the user prompt with optional description
    const descriptionSection = characterDescription
      ? `\n═══════════════════════════════════════
DESCRIÇÃO/HISTÓRIA DO PERSONAGEM (da web)
═══════════════════════════════════════
${trimText(characterDescription, 4000)}\n`
      : "";

    const userPrompt = `Classifique o tipo elemental/combate deste personagem MUGEN.
Leia TODAS as fontes abaixo para entender os poderes e temática do personagem.

═══════════════════════════════════════
DADOS DO .DEF
═══════════════════════════════════════
- Nome: "${displayname || name || "não informado"}"
- Autor: "${author || "desconhecido"}"
- Pasta: "${folderName || "não informado"}"
- Comentários: ${(comments || []).slice(0, 15).join(" | ") || "nenhum"}
${descriptionSection}
═══════════════════════════════════════
NOMES DOS GOLPES (.cmd)
═══════════════════════════════════════
${(moveNames || []).slice(0, 50).join(", ") || "nenhum golpe encontrado"}

═══════════════════════════════════════
TODOS OS ARQUIVOS DE TEXTO DA PASTA
═══════════════════════════════════════
${docsText || "Nenhum arquivo de documentação encontrado."}

Determine o tipo primário e secundário com base em TUDO que você leu. Dê PRIORIDADE à descrição/história se disponível.`;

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
              name: "set_character_type",
              description: "Define a classificação de tipo elemental/combate do personagem",
              parameters: {
                type: "object",
                properties: {
                  primaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos", "tech"],
                  },
                  secondaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos", "tech", "none"],
                  },
                  confidence: { type: "number", description: "Confiança 0-100" },
                  reasoning: { type: "string", description: "Explicação detalhada em português brasileiro. Cite quais fontes leu (história, arquivos, golpes) e quais evidências encontrou." },
                },
                required: ["primaryType", "secondaryType", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_type" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("classify-character AI error:", response.status, errorText);
      throw new Error("Erro no gateway de IA");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("Sem resposta estruturada da IA");
    }

    const result = JSON.parse(toolCall.function.arguments);
    if (result.secondaryType === "none") result.secondaryType = null;

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
