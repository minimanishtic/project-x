import { z } from "zod";
import { Preferences } from "./preferences";

// Functions a user can pick in the app (C3, D143): PMM only until it shows early product-market fit. The other engines
// stay in the repo, hidden. A second entry here is what puts a function picker back in onboarding.
export const OfferedFunction = z.enum(["pmm"]);
export type OfferedFunction = z.infer<typeof OfferedFunction>;
/** The function a new profile gets before onboarding saves one (CV parsing runs first, D139). */
export const LAUNCH_FUNCTION: OfferedFunction = "pmm";

// POST /api/profile body. US only at launch (S.4, D99): India stays in Market for the code paths, not for users.
// Lanes are checked against the engine's own lanes in the route, since they come from engine.yaml.
export const ProfileUpdate = z.object({
  function: OfferedFunction,
  preferences: Preferences.extend({
    target_markets: z.array(z.literal("US")).min(1),
    salary_floor: z.object({ amount: z.number().positive(), currency: z.literal("USD") }).nullable(),
  }),
});
export type ProfileUpdate = z.infer<typeof ProfileUpdate>;
