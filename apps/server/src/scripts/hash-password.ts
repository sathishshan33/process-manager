import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import bcrypt from 'bcryptjs';

async function main(): Promise<void> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const password = await rl.question('Admin password: ');
    if (password.length < 12) {
      throw new Error('Choose a password with at least 12 characters.');
    }
    const confirm = await rl.question('Confirm password: ');
    if (password !== confirm) throw new Error('Passwords do not match.');
    const hash = await bcrypt.hash(password, 12);
    process.stdout.write(`\nPROCESS_MANAGER_ADMIN_PASSWORD_HASH=${hash}\n\n`);
  } finally {
    rl.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
