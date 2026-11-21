// Shared by the browser tests: reads the sign-in email from the local test mailbox (Mailpit).

/**
 * The sign-in link in the newest email to an address. Two link shapes are accepted: the one that goes to our own
 * /auth/callback with a token (D235), and Supabase's own /auth/v1/verify link that was sent before it.
 */
export async function signInLink(to: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text?: string; HTML?: string };
      const link = `${msg.Text}\n${msg.HTML}`.match(/https?:\/\/[^\s"'<>]+(?:\/auth\/callback\?|\/auth\/v1\/verify)[^\s"'<>]+/)?.[0];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no sign-in email");
}
