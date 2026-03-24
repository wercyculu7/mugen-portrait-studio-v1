import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DocumentationFile = {
  name: string;
  content: string;
};

function trimText(value: string | undefined, max = 4000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const docs = (documentationFiles || []) as DocumentationFile[];
    const docsText = docs
      .slice(0, 8)
      .map((doc) => `### ${doc.name}\n${trimText(doc.content, 4000)}`)
      .join("\n\n");

    const systemPrompt = `Você é um analista de personagens de luta MUGEN. Sua tarefa é classificar o tipo elemental/combate de um personagem com base nos nomes dos golpes, nome do personagem, comentários e documentação local.

Tipos disponíveis (escolha 1 primário, opcionalmente 1 secundário):
- fire: Ataques de fogo, explosões, chamas
- ice: Ataques de gelo/congelamento
- thunder: Elétrico/raio
- wind: Vento/aéreo
- aqua: Ataques de água
- dark: Trevas/sombra/demônio
- light: Luz/sagrado/divino
- necro: Morte/veneno/maldição
- blade: Usuário de arma/espada
- gunner: Armas de fogo/projéteis
- brawler: Lutador corpo a corpo puro
- psycho: Psíquico/telecinese/magia
- speed: Velocidade/rush
- guard: Defensivo/tanque
- chaos: Imprevisível/aleatório/multi-elemento
- tech: Robótico/tecnológico/mecânico

Regras:
1. Todo personagem DEVE ter um tipo primário.
2. Tipo secundário é opcional.
3. "brawler" é o padrão se não houver elemento claro.
4. Prioridade de análise: nomes dos golpes > documentação local > nome do personagem > comentários.
5. Personagens robóticos/mecânicos com lasers, mísseis etc. devem ser classificados como "tech".
6. O campo reasoning DEVE ser escrito em português brasileiro.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Classifique este personagem MUGEN:

- Nome: "${displayname || name || "não informado"}"
- Autor: "${author || "desconhecido"}"
- Pasta: "${folderName || "não informado"}"
- Comentários: ${(comments || []).slice(0, 10).join(" | ") || "nenhum"}
- Nomes dos golpes (.cmd): ${(moveNames || []).slice(0, 40).join(", ") || "nenhum"}

DOCUMENTAÇÃO LOCAL:
${docsText || "Nenhuma documentação local adicional encontrada."}

Determine o tipo primário e o tipo secundário opcional.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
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
                  confidence: { type: "number", description: "Nível de confiança 0-100" },
                  reasoning: { type: "string", description: "Breve explicação em português brasileiro" },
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