// Creates (or resets the password of) a user in D1.
//   npm run user:create -- you@company.com master            -> local D1
//   npm run user:create -- you@company.com master --remote   -> production D1
// Roles: master (everything), admin (Dashboard only), flyash (Flyash pages only).
// The password is prompted for, so it never lands in shell history.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import readline from 'node:readline';

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const [email, role = 'admin'] = args.filter((a) => !a.startsWith('--'));

if (!email || !/^[^@\s]+@[^@\s]+$/.test(email) || !['admin', 'master', 'flyash'].includes(role)) {
  console.error('Usage: npm run user:create -- <email> <admin|master|flyash> [--remote]');
  process.exit(1);
}

function askHidden(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => {
      if (s.includes(q)) process.stdout.write(s);
    };
    rl.question(q, (a) => {
      rl.close();
      process.stdout.write('\n');
      resolve(a);
    });
  });
}

const password = process.env.GGPS_PASSWORD || (await askHidden('Password (min 10 characters): '));
if (password.length < 10) {
  console.error('Password must be at least 10 characters.');
  process.exit(1);
}

const ITER = 100000; // must match worker/index.js
const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITER, 32, 'sha256');
const stored = `pbkdf2$${ITER}$${salt.toString('base64')}$${hash.toString('base64')}`;

const q = (s) => `'${s.replace(/'/g, "''")}'`;
const sql =
  `INSERT INTO users (email, password_hash, role) VALUES (${q(email.toLowerCase())}, ${q(stored)}, ${q(role)}) ` +
  `ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role; ` +
  `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ${q(email.toLowerCase())});`;

execFileSync('npx', ['wrangler', 'd1', 'execute', 'ggps', remote ? '--remote' : '--local', '--command', sql], {
  stdio: 'inherit'
});
console.log(`${role} user ${email} saved${remote ? ' (remote)' : ' (local)'}.`);
