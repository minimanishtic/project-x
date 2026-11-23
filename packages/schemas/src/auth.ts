// Sign-in form input. The email is trimmed before it is checked; the form's other fields are plain flags.
import { z } from "zod";

export const SignInEmail = z.string().trim().pipe(z.email());

/** Shortest password we accept for a new account or a new password. Supabase's own floor is set to the same number. */
export const PASSWORD_MIN = 8;
/** Supabase Auth stores a bcrypt hash, which reads at most 72 bytes; anything longer is refused rather than cut. */
export const PASSWORD_MAX = 72;

/**
 * A password being chosen (sign-up, or after "Forgot password"). Never trimmed: spaces are part of a password.
 * A password being typed to sign in is not checked against this, because only the service knows if it is right.
 */
export const NewPassword = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
