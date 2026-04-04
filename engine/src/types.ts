export type PlayerId = "A" | "B";

/** 供 state_update / UI 展示的掷骰明细（服务端权威） */
export type RollEvent =
  | {
      kind: "ap_roll";
      player: PlayerId;
      majorRound: number;
      dice: number[];
      ap: number;
    }
  | {
      kind: "skill_roll";
      player: PlayerId;
      skillId: string;
      skillRoll: number;
      damageFlat: number;
      damage: number;
    };

export interface SkillDef {
  id: string;
  name: string;
  cost: number;
  damageFlat: number;
}

export function apDiceCount(majorRound: number): 1 | 2 | 3 {
  if (majorRound <= 3) return 1;
  if (majorRound <= 6) return 2;
  return 3;
}

export function sumDice(dice: number[]): number {
  return dice.reduce((a, b) => a + b, 0);
}

export function apFromDice(dice: number[]): number {
  return sumDice(dice) * 2;
}
