// Makes an existing account the OWNER of the academic CMS (the person who approves and publishes).
// Usage: pnpm db:make-owner -- you@example.com
// The person must have signed in to the website once, so the account exists. This command is the
// only way to create an Owner: there is no default password, hidden address or setting for it.
// The action is written to the audit trail. Running it again changes nothing.
import pg from 'pg';

try {
  process.loadEnvFile();
} catch {
  // no .env file - rely on the process environment
}
const args = process.argv.slice(2).filter((a) => a !== '--');
const email = args[0]?.trim().toLowerCase();
if (!process.env.DATABASE_URL || !email || !email.includes('@')) {
  console.error('Usage: pnpm db:make-owner -- you@example.com\n(DATABASE_URL must be set.)');
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const { rows } = await client.query(
    `SELECT id, email, role, "disabledAt" FROM "User" WHERE lower(email) = $1`,
    [email],
  );
  if (rows.length === 0) {
    throw new Error(
      `No account with the e-mail ${email}. Sign in to the website with it once, then run this again.`,
    );
  }
  const user = rows[0];
  if (user.disabledAt) throw new Error('That account is disabled.');
  if (user.role === 'OWNER') {
    console.log(`${user.email} is already an Owner. Nothing changed.`);
  } else {
    await client.query(`UPDATE "User" SET "role" = 'OWNER', "updatedAt" = now() WHERE id = $1`, [
      user.id,
    ]);
    await client.query(
      `INSERT INTO "ContentEvent" ("id","entityType","entityId","action","fromStatus","toStatus","comment")
       VALUES (gen_random_uuid()::text,'STAFF',$1,'OWNER_GRANTED',$2,'OWNER','Made Owner with db:make-owner')`,
      [user.id, user.role],
    );
    console.log(`${user.email} is now an Owner (was ${user.role}).`);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
