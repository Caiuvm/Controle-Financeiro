import { initDb, db } from './index.js';
import { runMigrations } from './migrator.js';

try {
  await initDb();
  await runMigrations();
  console.log('Migrations concluídas.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
