// v6.0 - 2026-03-24 - Added AI aggressiveness analysis + Shift-JIS encoding fix
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DifficultyInput = {
  name?: string;
  displayname?: string;
  stats?: {
    life?: number;
    power?: number;
    attack?: number;
    defence?: number;
  };
  hitdefAnalysis?: {
    avgDamage?: number;
    maxDamage?: number;
    unblockableCount?: number;
    knockdownRatio?: number;
    avgPausetime?: number;
    customStateCount?: number;
    lowCostSuperCount?: number;
    hitdefCount?: number;
    statsScore?: number;
    totalScore?: number;
  };
  aiAnalysis?: {
    aiCommandCount?: number;
    hasAIFile?: boolean;
    aiChangeStateCount?: number;
    aiTriggerComplexity?: number;
  };
  moveCount?: number;
  comments?: string[];
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function buildHeuristicResult(input: DifficultyInput) {
  const stats = input.stats || {};
  const analysis = input.hitdefAnalysis || {};
  const ai = input.aiAnalysis || {};

  const life = stats.life || 1000;
  const power = stats.power || 3000;
  const attack = stats.attack || 100;
  const defence = stats.defence || 100;
  const totalScore = analysis.totalScore || 0;
  const maxDamage = analysis.maxDamage || 0;
  const unblockables = analysis.unblockableCount || 0;
  const customStates = analysis.customStateCount || 0;
  const aiCmds = ai.aiCommandCount || 0;
  const hasAIFile = ai.hasAIFile || false;
  const aiChanges = ai.aiChangeStateCount || 0;
  const aiTriggers = ai.aiTriggerComplexity || 0;

  // AI aggressiveness score — DOMINANT FACTOR
  let aiScore = (hasAIFile ? 15 : 0);
  if (aiCmds > 60) aiScore += 15; else if (aiCmds > 30) aiScore += 10; else if (aiCmds > 10) aiScore += 5;
  if (aiChanges > 40) aiScore += 10; else if (aiChanges > 20) aiScore += 7; else if (aiChanges > 10) aiScore += 3;
  if (aiTriggers > 40) aiScore += 10; else if (aiTriggers > 20) aiScore += 7; else if (aiTriggers > 5) aiScore += 3;

  // Power score
  let powerPts = 0;
  if (power >= 7000) powerPts = 20; else if (power > 3000) powerPts = 10;

  const compositeScore = aiScore + powerPts + Math.min((maxDamage > 250 ? 5 : 0) + (unblockables > 3 ? 5 : 0) + (customStates > 3 ? 5 : 0), 15);

  let order = 1;
  if (compositeScore >= 85 || (aiScore >= 40)) {
    order = 5;
  } else if (compositeScore >= 60 || (aiScore >= 25 && power >= 5000)) {
    order = 4;
  } else if (compositeScore >= 30 || (aiScore >= 15)) {
    order = 3;
  }

  const level = clamp(Math.max(1, Math.floor(power / 1000)), 1, 5);
  const badgeMap: Record<number, string> = {
    1: "Normal",
    3: "Hard",
    4: "Extreme",
    5: "Good",
  };

  const aiNote = hasAIFile ? ` IA dedicada com ${aiChanges} ChangeStates e ${aiTriggers} triggers inteligentes.` : "";

  const reasoningMap: Record<number, string> = {
    1: `Classificação heurística: os dados indicam um personagem dentro do padrão normal, com power ${power}, life ${life} e pressão ofensiva controlada.${aiNote}`,
    3: `Classificação heurística: o personagem já mostra sinais de ameaça acima da média, com power ${power}, dano máximo ${maxDamage} e recursos suficientes para funcionar como desafio forte.${aiNote}`,
    4: `Classificação heurística: os números apontam perfil extremo, com muita pressão ofensiva ou ferramentas injustas, exigindo order elevada para o select.def.${aiNote}`,
    5: `Classificação heurística: os dados sugerem um personagem não-enfrentável (good), com atributos ou mecânicas muito acima do padrão competitivo.${aiNote}`,
  };

  return {
    order,
    level,
    badge: badgeMap[order],
    reasoning: reasoningMap[order],
    confidence: order === 1 ? 68 : 64,
  };
}

function normalizeResult(raw: any, fallback: ReturnType<typeof buildHeuristicResult>) {
  const allowedOrders = [1, 3, 4, 5];
  let order = allowedOrders.includes(raw?.order) ? raw.order : fallback.order;
  // AI cannot downgrade below heuristic floor
  if (fallback.order > order) order = fallback.order;
  const level = Number.isFinite(raw?.level) ? clamp(Math.round(raw.level), 1, 5) : fallback.level;
  const badge = typeof raw?.badge === "string" && raw.badge.trim() ? raw.badge.trim() : fallback.badge;
  const reasoning = typeof raw?.reasoning === "string" && raw.reasoning.trim() ? raw.reasoning.trim() : fallback.reasoning;
  const confidence = Number.isFinite(raw?.confidence) ? clamp(Math.round(raw.confidence), 0, 100) : fallback.confidence;

  return { order, level, badge, reasoning, confidence };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const input = await req.json() as DifficultyInput;
    const fallback = buildHeuristicResult(input);

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      return new Response(JSON.stringify(fallback), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const stats = input.stats || {};
    const analysis = input.hitdefAnalysis || {};
    const ai = input.aiAnalysis || {};
    const prompt = `Você é um analista de dificuldade de personagens MUGEN. Com base nos dados abaixo, refine a classificação de dificuldade.

PERSONAGEM: ${input.displayname || input.name || "não informado"}

STATS BASE:
- Life: ${stats.life || 1000}
- Power: ${stats.power || 3000}
- Attack: ${stats.attack || 100}
- Defence: ${stats.defence || 100}

ANÁLISE DE HITDEF:
- Total HitDefs: ${analysis.hitdefCount || 0}
- Dano Médio por golpe: ${analysis.avgDamage || 0}
- Dano Máximo em um golpe: ${analysis.maxDamage || 0}
- Golpes Imbloqueáveis: ${analysis.unblockableCount || 0}
- Taxa de Knockdown: ${(((analysis.knockdownRatio || 0) as number) * 100).toFixed(1)}%
- Pausetime Médio do Inimigo: ${analysis.avgPausetime || 0} frames
- Custom P2 States: ${analysis.customStateCount || 0}
- Score baseado em stats: ${analysis.statsScore || 0}/30
- Total de Golpes: ${input.moveCount || 0}
- Score total do parser: ${analysis.totalScore || 0}/100

ANÁLISE DE IA/AGRESSIVIDADE:
- Comandos de IA no .cmd: ${ai.aiCommandCount || 0}
- Arquivo de IA dedicado: ${ai.hasAIFile ? "SIM" : "NÃO"}
- ChangeStates na IA: ${ai.aiChangeStateCount || 0}
- Triggers inteligentes (p2dist, p2movetype, enemynear): ${ai.aiTriggerComplexity || 0}
${ai.hasAIFile ? "⚠️ ATENÇÃO: Este personagem possui IA dedicada, o que indica comportamento agressivo e calculado. Personagens com IA dedicada geralmente são mais difíceis." : ""}

COMENTÁRIOS DOS ARQUIVOS:
${(input.comments || []).slice(0, 8).join(" | ").slice(0, 2000) || "Nenhum comentário relevante"}

Determine:
1. ORDER final (1, 3, 4 ou 5)
2. LEVEL (1-5)
3. BADGE (Normal, Hard, Extreme ou Good)
4. Explicação curta em português brasileiro (mencione a agressividade da IA se relevante)
5. Confiança de 0 a 100`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1",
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
                  badge: { type: "string", description: "Nome do badge: Normal, Hard, Extreme ou Good" },
                  reasoning: { type: "string", description: "Breve explicação em português brasileiro (2-3 frases)" },
                  confidence: { type: "number", description: "Confiança de 0 a 100" },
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
      const errorText = await response.text();
      console.error("classify-difficulty AI error:", response.status, errorText);
      console.log("[classify-difficulty v5.0] AI falhou, usando heurística local");
      return new Response(JSON.stringify({ ...fallback, reasoning: fallback.reasoning + " (IA indisponível, usado cálculo local)" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      return new Response(JSON.stringify(fallback), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const result = normalizeResult(JSON.parse(toolCall.function.arguments), fallback);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-difficulty error:", e);

    return new Response(JSON.stringify({
      order: 1,
      level: 1,
      badge: "Normal",
      reasoning: "Falha na análise avançada; retornando classificação segura padrão.",
      confidence: 40,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});