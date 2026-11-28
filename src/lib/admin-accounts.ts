import bcrypt from "bcryptjs";

/**
 * Admin sign-in accounts, all kept in Vercel environment variables:
 *
 * - ADMIN_EMAIL + ADMIN_PASSWORD_HASH: the original single login. Still works.
 * - ADMIN_ACCOUNTS: extra people, as a JSON list:
 *     [{"name":"Alan","email":"alan@example.com","hash":"$2b$12$..."}]
 *   Make an entry with `npx tsx scripts/add-admin.ts`.
 *
 * Only bcrypt hashes are stored, never passwords.
 */
type Account = { name: string; email: string; hash: string };

function configuredAccounts(): Account[] {
  const out: Account[] = [];

  const email = process.env.ADMIN_EMAIL;
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (email && hash) out.push({ name: "Admin", email, hash });

  const raw = process.env.ADMIN_ACCOUNTS;
  if (raw) {
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        for (const a of list) {
          if (a && typeof a.email === "string" && typeof a.hash === "string") {
            out.push({ name: typeof a.name === "string" && a.name ? a.name : a.email, email: a.email, hash: a.hash });
          }
        }
      }
    } catch {
      // A typo in the setting shouldn't lock out the original admin.
      console.error("ADMIN_ACCOUNTS is not valid JSON; ignoring it.");
    }
  }
  return out;
}

/** The account for this email and password, or null. */
export async function verifyAdmin(email: string, password: string) {
  const wanted = email.trim().toLowerCase();
  const account = configuredAccounts().find((a) => a.email.trim().toLowerCase() === wanted);
  if (!account) return null;
  if (!(await bcrypt.compare(password, account.hash))) return null;
  return { id: account.email.toLowerCase(), email: account.email, name: account.name };
}
