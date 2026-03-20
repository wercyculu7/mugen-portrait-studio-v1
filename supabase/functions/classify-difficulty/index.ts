import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, stats, hitdefAnalysis, moveCount, comments } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const prompt = `You are a MUGEN fighting game character analyst. Based on the data below, refine the difficulty classification.

CHARACTER: ${displayname || name}

BASE STATS:
- Life: ${stats.life}
- Power: ${stats.power}
- Attack: ${stats.attack}
- Defence: ${stats.defence}

HITDEF ANALYSIS (from parser):
- Total HitDefs: ${hitdefAnalysis.hitdefCount}
- Average Damage per hit: ${hitdefAnalysis.avgDamage}
- Max Single Hit Damage: ${hitdefAnalysis.maxDamage}
- Unblockable Moves: ${hitdefAnalysis.unblockableCount}
- Knockdown Ratio: ${hitdefAnalysis.knockdownRatio * 100}%
- Average Enemy Pausetime: ${hitdefAnalysis.avgPausetime} frames
- Custom P2 States (combo traps): ${hitdefAnalysis.customStateCount}
- Stats-based Score: ${hitdefAnalysis.statsScore}/30
- Total Moves: ${moveCount}

PARSER SCORE: ${hitdefAnalysis.totalScore}/100

COMMENTS FROM FILES: ${(comments || []).slice(0, 10).join(' | ')}

Based on ALL this data, determine:
1. The final ORDER (1, 3, 4, or 5) for the MUGEN select.def
2. The LEVEL (1-5) for the portrait badge
3. The BADGE name (Normal, Hard, Burst, God, Unfightable)
4. A brief reasoning in Portuguese

ORDER guide:
- Order 1 (Lv1-2): Normal chars, balanced stats, fair damage
- Order 3 (Lv3): Semi-boss, above average stats or damage, some cheap moves
- Order 4 (Lv4): Boss, very high stats, lots of unblockables or high damage
- Order 5 (Lv5): Unfightable, impossible to beat, extreme everything

IMPORTANT: The parser score is a starting point. Use your knowledge of fighting games to adjust. A char with 1000 life but 300 damage per hit is still dangerous. A char with 2000 life but 20 damage is tanky but not necessarily a boss.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a MUGEN character difficulty analyst. Always respond using the classify_difficulty tool." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "classify_difficulty",
              description: "Classify the character difficulty for MUGEN select.def",
              parameters: {
                type: "object",
                properties: {
                  order: { type: "number", enum: [1, 3, 4, 5], description: "MUGEN select.def ORDER value" },
                  level: { type: "number", enum: [1, 2, 3, 4, 5], description: "Portrait badge level" },
                  badge: { type: "string", enum: ["Normal", "Hard", "Burst", "God", "Unfightable"], description: "Badge name" },
                  reasoning: { type: "string", description: "Brief reasoning in Portuguese (2-3 sentences)" },
                  confidence: { type: "number", description: "Confidence 0-100" },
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
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Add funds at Settings > Workspace > Usage." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const aiData = await response.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("AI did not return structured output");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-difficulty error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
