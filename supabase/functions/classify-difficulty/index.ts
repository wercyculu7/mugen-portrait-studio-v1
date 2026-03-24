import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, stats, hitdefAnalysis, moveCount, comments } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY não configurada");

    const prompt = `Você é um analista de dificuldade de personagens MUGEN. Com base nos dados abaixo, refine a classificação de dificuldade.

PERSONAGEM: ${displayname || name}

STATS BASE:
- Life: ${stats?.life || 1000}
- Power: ${stats?.power || 3000}
- Attack: ${stats?.attack || 100}
- Defence: ${stats?.defence || 100}

ANÁLISE DE HITDEF (do parser):
- Total HitDefs: ${hitdefAnalysis?.hitdefCount || 0}
- Dano Médio por golpe: ${hitdefAnalysis?.avgDamage || 0}
- Dano Máximo em um golpe: ${hitdefAnalysis?.maxDamage || 0}
- Golpes Imbloqueáveis: ${hitdefAnalysis?.unblockableCount || 0}
- Taxa de Knockdown: ${((hitdefAnalysis?.knockdownRatio || 0) * 100).toFixed(1)}%
- Pausetime Médio do Inimigo: ${hitdefAnalysis?.avgPausetime || 0} frames
- Custom P2 States (armadilhas de combo): ${hitdefAnalysis?.customStateCount || 0}
- Score baseado em stats: ${hitdefAnalysis?.statsScore || 0}/30
- Total de Golpes: ${moveCount || 0}

SCORE DO PARSER: ${hitdefAnalysis?.totalScore || 0}/100

COMENTÁRIOS DOS ARQUIVOS: ${(comments || []).slice(0, 10).join(' | ')}

Com base em TODOS esses dados, determine:
1. A ORDER final (1, 3, 4 ou 5) para o select.def do MUGEN
2. O LEVEL (1-5) para o badge do portrait
3. O BADGE (Normal, Hard, Burst, God, Unfightable)
4. Uma breve explicação em português

Guia de ORDER:
- Order 1 (Lv1-2): Personagens normais, stats balanceados, dano justo
- Order 3 (Lv3): Semi-boss, stats ou dano acima da média, alguns golpes baratos
- Order 4 (Lv4): Boss, stats muito altos, muitos imbloqueáveis ou dano alto
- Order 5 (Lv5): Injogável, impossível de vencer, tudo extremo

IMPORTANTE: O score do parser é um ponto de partida. Use seu conhecimento de jogos de luta para ajustar.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "Você é um analista de dificuldade de personagens MUGEN. Sempre responda usando a ferramenta classify_difficulty. Escreva o reasoning em português brasileiro." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "classify_difficulty",
              description: "Classifica a dificuldade do personagem para o select.def do MUGEN",
              parameters: {
                type: "object",
                properties: {
                  order: { type: "integer", description: "Valor ORDER do select.def do MUGEN (1, 3, 4 ou 5)" },
                  level: { type: "integer", description: "Nível do badge do portrait (1 a 5)" },
                  badge: { type: "string", description: "Nome do badge: Normal, Hard, Burst, God ou Unfightable" },
                  reasoning: { type: "string", description: "Breve explicação em português brasileiro (2-3 frases)" },
                  confidence: { type: "integer", description: "Confiança de 0 a 100" },
                },
                required: ["order", "level", "badge", "reasoning", "confidence"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "classify_difficulty" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido, tente novamente depois." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Pagamento necessário na sua conta OpenAI." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error(`Erro no gateway de IA: ${response.status}`);
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("IA não retornou saída estruturada");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-difficulty error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
