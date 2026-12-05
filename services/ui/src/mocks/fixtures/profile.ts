import type { Profile } from "../../api/types";

export const DEFAULT_PROFILE: Profile = {
  user_id: "u_student_01",
  skills: ["TypeScript", "Python", "React", "PostgreSQL"],
  hours_per_week: 10,
  weeks_available: 12,
  team_size: 2,
  compute: "laptop",
  goal: "portfolio",
  interests: ["developer tools", "academic workflows"],
};
