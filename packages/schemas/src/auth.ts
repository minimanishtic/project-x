// Sign-in form input. The email is trimmed before it is checked; the form's other fields are plain flags.
import { z } from "zod";

export const SignInEmail = z.string().trim().pipe(z.email());
