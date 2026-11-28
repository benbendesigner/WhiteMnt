/**
 * Make an admin account entry for the ADMIN_ACCOUNTS setting in Vercel.
 *
 *   npx tsx scripts/add-admin.ts
 *
 * Asks for a name, email and password (typed twice, never shown), then prints
 * one JSON entry holding a bcrypt hash of the password. Nothing is saved or
 * sent anywhere: copy the entry into ADMIN_ACCOUNTS in Vercel yourself.
 */
import bcrypt from "bcryptjs";
import readline from "node:readline";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });

// When muted, typed characters aren't echoed.
let muted = false;
const rlOut = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
const write = rlOut._writeToOutput.bind(rl);
rlOut._writeToOutput = (s: string) => {
  if (!muted || s.includes("\n") || s.startsWith("\r")) write(s);
};

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      if (hidden) muted = false;
      resolve(answer.trim());
    });
    if (hidden) muted = true;
  });
}

async function main() {
  console.log("\nNew admin account for Commission Partners\n");

  const name = await ask("Name: ");
  const email = (await ask("Email: ")).toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("\nA name and a valid email are needed.");
    process.exit(1);
  }

  const password = await ask("Password (12+ characters, not shown): ", true);
  if (password.length < 12) {
    console.error("Use at least 12 characters.");
    process.exit(1);
  }
  const again = await ask("Same password again: ", true);
  if (again !== password) {
    console.error("The passwords didn't match.");
    process.exit(1);
  }
  rl.close();

  const hash = await bcrypt.hash(password, 12);
  const entry = JSON.stringify({ name, email, hash });

  console.log(`
Add this entry to ADMIN_ACCOUNTS in Vercel
(Project → Settings → Environment Variables), then redeploy.

${entry}

ADMIN_ACCOUNTS is a list, so the whole value looks like:
[${entry}, {...next person...}]
`);
}

main();
