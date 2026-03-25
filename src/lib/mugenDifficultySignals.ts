import type { AIAggressiveness } from '@/lib/mugenHitdefParser';

const AI_COMMAND_REGEX = /\b(?:ailevel|var\(59\)|triggerall\s*=\s*(?:var\(59\)|ailevel)|ai[_.]?(?:act|guard|level|on)|random\b)\b/gi;
const AI_STATE_BLOCK_REGEX = /^\[state\s+[^\]]*ai[^\]]*\]/gim;
const CHANGE_STATE_REGEX = /\bchangestate\b/gi;
const PLAYER_READING_REGEX = /\b(?:p2dist|p2bodydist|p2movetype|p2statetype|enemynear|enemy,?near|playeridexist|inguarddist)\b/gi;
const AGGRESSION_REGEX = /\b(?:movecontact|movehit|animelem|ctrl\s*=\s*1|statetype\s*!=\s*a|time\s*[<>=]|hitcount|numtarget)\b/gi;

function countMatches(text: string, regex: RegExp) {
  return text.match(regex)?.length || 0;
}

export function createEmptyAIAggressiveness(): AIAggressiveness {
  return {
    aiCommandCount: 0,
    hasAIFile: false,
    aiChangeStateCount: 0,
    aiTriggerComplexity: 0,
    aggressionPatternCount: 0,
  };
}

export function analyzeAIDifficultySignals(
  content: string,
  path: string,
  current: AIAggressiveness,
): AIAggressiveness {
  const lowerPath = path.toLowerCase();
  const aiCommandCount = countMatches(content, AI_COMMAND_REGEX) + countMatches(content, AI_STATE_BLOCK_REGEX);
  const aiChangeStateCount = countMatches(content, CHANGE_STATE_REGEX);
  const aiTriggerComplexity = countMatches(content, PLAYER_READING_REGEX);
  const aggressionPatternCount = countMatches(content, AGGRESSION_REGEX);

  const hasDedicatedAIFile =
    lowerPath.includes('ai') ||
    (aiCommandCount >= 25 && aiChangeStateCount >= 10) ||
    (aiChangeStateCount >= 20 && aiTriggerComplexity >= 5) ||
    aggressionPatternCount >= 25;

  return {
    aiCommandCount: current.aiCommandCount + aiCommandCount,
    hasAIFile: current.hasAIFile || hasDedicatedAIFile,
    aiChangeStateCount: current.aiChangeStateCount + aiChangeStateCount,
    aiTriggerComplexity: current.aiTriggerComplexity + aiTriggerComplexity,
    aggressionPatternCount: current.aggressionPatternCount + aggressionPatternCount,
  };
}