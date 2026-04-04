import type { SkillDef } from "./types.js";
import skillsJson from "./data/skills.json" with { type: "json" };

const data = skillsJson as { skills: SkillDef[] };

export const DEFAULT_SKILLS: SkillDef[] = data.skills;

export function minSkillCost(skills: SkillDef[]): number {
  return Math.min(...skills.map((s) => s.cost));
}

export function getSkill(skills: SkillDef[], id: string): SkillDef | undefined {
  return skills.find((s) => s.id === id);
}
