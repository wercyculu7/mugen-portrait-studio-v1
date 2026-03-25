/**
 * MUGEN HitDef Parser
 * Extracts [HitDef] data from .st/.cns state files to calculate a "power score"
 * that determines how overpowered a character is.
 */

export interface HitDefData {
  damage: number[];       // [hit, guard] damage values
  guardflag: string;      // empty = unblockable
  fall: boolean;          // forces knockdown
  pausetime: number[];    // [self, enemy] pause frames
  p2stateno: number | null; // custom state for opponent
  powerCost: number;      // power required (from trigger: power >= X)
  statedefId: number;     // which statedef this belongs to
}

export interface AIAggressiveness {
  aiCommandCount: number;
  hasAIFile: boolean;
  aiChangeStateCount: number;
  aiTriggerComplexity: number;
  aggressionPatternCount: number;
}

export interface PowerScore {
  totalScore: number;
  tier: 'normal' | 'semi-boss' | 'boss' | 'unfightable';
  order: 1 | 3 | 4 | 5;
  level: number; // 1-5
  badge: string;
  breakdown: {
    avgDamage: number;
    maxDamage: number;
    unblockableCount: number;
    knockdownRatio: number;
    avgPausetime: number;
    customStateCount: number;
    lowCostSuperCount: number;
    hitdefCount: number;
    statsScore: number;
    aiScore: number;
    powerScore: number;
    damageScore: number;
    pressureScore: number;
  };
}

export interface StatsInput {
  life: number;
  power: number;
  attack: number;
  defence: number;
}

/**
 * Parse all [HitDef] controllers from state file content (.st or .cns)
 */
export function parseHitDefs(text: string): HitDefData[] {
  const hitdefs: HitDefData[] = [];
  const lines = text.split('\n');
  
  let currentStatedef = -1;
  let inHitDef = false;
  let currentHitDef: Partial<HitDefData> = {};

  let inStateBlock = false;
  let stateBlockHasType = false;

  for (const rawLine of lines) {
    const line = rawLine.split(';')[0].trim();
    if (!line) continue;

    // Detect [Statedef X]
    const statedefMatch = line.match(/^\[statedef\s+(-?\d+)\s*\]/i);
    if (statedefMatch) {
      currentStatedef = parseInt(statedefMatch[1]);
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = false;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Detect [State X, HitDef] (explicit header)
    const hitdefMatch = line.match(/^\[state\s+.*,\s*hitdef\s*\]/i);
    if (hitdefMatch) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = true;
      inStateBlock = true;
      stateBlockHasType = false;
      currentHitDef = { statedefId: currentStatedef };
      continue;
    }

    // Detect any other [State X, ...] block
    const stateMatch = line.match(/^\[state\s/i);
    if (stateMatch) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = true;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Detect any other section header = end of state block
    if (line.match(/^\[/i)) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = false;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Inside a [State] block, detect "type = HitDef" (inline type declaration)
    if (inStateBlock && !inHitDef && !stateBlockHasType) {
      const typeMatch = line.match(/^type\s*=\s*hitdef\s*$/i);
      if (typeMatch) {
        inHitDef = true;
        stateBlockHasType = true;
        currentHitDef = { statedefId: currentStatedef };
        continue;
      }
      // Mark if we see any type = X (not hitdef), so we stop looking
      const otherTypeMatch = line.match(/^type\s*=\s*\S+/i);
      if (otherTypeMatch) {
        stateBlockHasType = true;
        continue;
      }
    }

    if (!inHitDef) continue;

    // Parse hitdef params
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const value = line.slice(eqIdx + 1).trim();

    switch (key) {
      case 'damage':
        currentHitDef.damage = value.split(',').map(v => {
          const n = parseInt(v.trim());
          return isNaN(n) ? 0 : n;
        });
        break;
      case 'guardflag':
        currentHitDef.guardflag = value.replace(/"/g, '').trim();
        break;
      case 'fall':
        currentHitDef.fall = value.trim() === '1';
        break;
      case 'pausetime':
      case 'guard.pausetime':
        if (!currentHitDef.pausetime) {
          currentHitDef.pausetime = value.split(',').map(v => {
            const n = parseInt(v.trim());
            return isNaN(n) ? 0 : n;
          });
        }
        break;
      case 'p2stateno':
        const stateNo = parseInt(value);
        if (!isNaN(stateNo)) currentHitDef.p2stateno = stateNo;
        break;
    }
  }

  // Don't forget last hitdef
  if (inHitDef && currentHitDef.damage) {
    hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
  }

  return hitdefs;
}

function finalizeHitDef(partial: Partial<HitDefData>, statedefId: number): HitDefData {
  return {
    damage: partial.damage || [0, 0],
    guardflag: partial.guardflag ?? 'MA',
    fall: partial.fall ?? false,
    pausetime: partial.pausetime || [0, 0],
    p2stateno: partial.p2stateno ?? null,
    powerCost: partial.powerCost ?? 0,
    statedefId: partial.statedefId ?? statedefId,
  };
}

/**
 * Calculate a "power score" from parsed HitDefs + character stats.
 * Higher score = more overpowered.
 */
export function calculatePowerScore(
  hitdefs: HitDefData[],
  stats: StatsInput,
  aiData?: AIAggressiveness
): PowerScore {
  const hitdefCount = hitdefs.length;
  const ai = aiData || { aiCommandCount: 0, hasAIFile: false, aiChangeStateCount: 0, aiTriggerComplexity: 0, aggressionPatternCount: 0 };

  // AI aggressiveness score (0-60 points) — dominant factor
  let aiScore = 0;
  if (ai.aiCommandCount > 70) aiScore += 20;
  else if (ai.aiCommandCount > 40) aiScore += 15;
  else if (ai.aiCommandCount > 20) aiScore += 10;
  else if (ai.aiCommandCount > 10) aiScore += 5;

  if (ai.aiChangeStateCount > 40) aiScore += 20;
  else if (ai.aiChangeStateCount > 25) aiScore += 15;
  else if (ai.aiChangeStateCount > 10) aiScore += 8;
  else if (ai.aiChangeStateCount > 5) aiScore += 4;

  if (ai.aiTriggerComplexity > 20) aiScore += 15;
  else if (ai.aiTriggerComplexity > 0) aiScore += 10;

  if (ai.hasAIFile) aiScore += 10;

  if (ai.aggressionPatternCount > 30) aiScore += 10;
  else if (ai.aggressionPatternCount > 15) aiScore += 7;
  else if (ai.aggressionPatternCount > 5) aiScore += 4;

  aiScore = Math.min(60, Math.round(aiScore));

  if (hitdefCount === 0 && aiScore === 0) {
    return {
      totalScore: 0,
      tier: 'normal',
      order: 1,
      level: 2,
      badge: 'Normal',
      breakdown: {
        avgDamage: 0, maxDamage: 0, unblockableCount: 0,
        knockdownRatio: 0, avgPausetime: 0, customStateCount: 0,
        lowCostSuperCount: 0, hitdefCount: 0, statsScore: 0, aiScore: 0,
        powerScore: 0, damageScore: 0, pressureScore: 0,
      },
    };
  }

  // Calculate metrics
  const damages = hitdefs.map(h => h.damage[0] || 0);
  const avgDamage = hitdefCount > 0 ? damages.reduce((a, b) => a + b, 0) / hitdefCount : 0;
  const maxDamage = hitdefCount > 0 ? Math.max(...damages) : 0;

  const unblockableCount = hitdefs.filter(h => !h.guardflag || h.guardflag === '').length;
  const knockdownCount = hitdefs.filter(h => h.fall).length;
  const knockdownRatio = hitdefCount > 0 ? knockdownCount / hitdefCount : 0;

  const pausetimes = hitdefs.map(h => (h.pausetime[1] || 0));
  const avgPausetime = hitdefCount > 0 ? pausetimes.reduce((a, b) => a + b, 0) / hitdefCount : 0;

  const customStateCount = hitdefs.filter(h => h.p2stateno !== null).length;
  const lowCostSuperCount = 0;

  // Power score (0-20 points)
  let powerScore = 0;
  if (stats.power >= 9000) powerScore = 20;
  else if (stats.power >= 5000) powerScore = 15;
  else if (stats.power >= 3000) powerScore = 10;
  else if (stats.power >= 1000) powerScore = 5;

  // Stats are informational only now — no longer a dominant factor
  let statsScore = 0;
  if (stats.life > 1500) statsScore += Math.min((stats.life - 1000) / 250, 4);
  if (stats.attack > 120) statsScore += Math.min((stats.attack - 100) / 25, 3);
  if (stats.defence > 120) statsScore += Math.min((stats.defence - 100) / 25, 3);

  // Damage score (0-10 points) — minor factor
  let damageScore = 0;
  if (avgDamage >= 80) damageScore += 5;
  if (maxDamage >= 400) damageScore += 5;

  // Real pressure score (0-10)
  let pressureFlags = 0;
  if (knockdownRatio >= 0.4) pressureFlags += 1;
  if (avgPausetime > 0 && avgPausetime <= 12) pressureFlags += 1;
  if (ai.aggressionPatternCount >= 15 || ai.aiChangeStateCount >= 25) pressureFlags += 1;
  const pressureScore = pressureFlags >= 2 ? 10 : pressureFlags === 1 ? 5 : 0;

  const totalScore = Math.min(100, Math.round(
    aiScore + powerScore + damageScore + pressureScore
  ));

  // Determine tier
  let tier: PowerScore['tier'];
  let order: PowerScore['order'];
  let level: number;
  let badge: string;
  const overwhelmingAggression = aiScore >= 50 && (pressureScore >= 10 || ai.aggressionPatternCount >= 20);
  const forcedExtreme = aiScore >= 45 && stats.power >= 5000 && pressureScore >= 10;

  if (overwhelmingAggression && (stats.power >= 5000 || ai.aiTriggerComplexity >= 10)) {
    tier = 'unfightable'; order = 5; level = 5; badge = 'Good';
  } else if (totalScore <= 50) {
    tier = 'normal'; order = 1; level = 2; badge = 'Normal';
  } else if (totalScore <= 65) {
    tier = 'semi-boss'; order = 3; level = 3; badge = 'Hard';
  } else if (totalScore <= 80) {
    tier = 'boss'; order = 4; level = 4; badge = 'Extreme';
  } else {
    tier = 'unfightable'; order = 5; level = 5; badge = 'Good';
  }

  if (forcedExtreme && order < 4) {
    tier = 'boss'; order = 4; level = 4; badge = 'Extreme';
  }

  return {
    totalScore,
    tier,
    order,
    level,
    badge,
    breakdown: {
      avgDamage: Math.round(avgDamage),
      maxDamage,
      unblockableCount,
      knockdownRatio: Math.round(knockdownRatio * 100) / 100,
      avgPausetime: Math.round(avgPausetime * 10) / 10,
      customStateCount,
      lowCostSuperCount,
      hitdefCount,
      statsScore: Math.round(statsScore),
      aiScore,
      powerScore,
      damageScore,
      pressureScore,
    },
  };
}
