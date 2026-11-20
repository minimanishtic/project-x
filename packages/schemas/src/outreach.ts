// Outreach messages (email or LinkedIn). The reviewer's verdict on a set is kept on its first message (D214).
import { z } from "zod";

/**
 * mixed_quality: the set still had a blocking problem after two tries; it is shown to the user to edit before
 * sending, with the reasons in `unresolved`. notes: the reviewer's minor points on a set that passed.
 */
export const OutreachReview = z.object({
  mixed_quality: z.boolean(),
  unresolved: z.array(z.string()),
  notes: z.array(z.string()),
});
export type OutreachReview = z.infer<typeof OutreachReview>;
