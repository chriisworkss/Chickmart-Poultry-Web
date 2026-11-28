import { bundleWorker } from './bundle-worker.mjs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

async function migrate(db) {
  const files = readdirSync('migrations')
    .filter((name) => name.endsWith('.sql'))
    .sort();
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)',
    )
    .run();
  const alreadyApplied = await db.prepare('SELECT name FROM d1_migrations').all();
  const applied = new Set(alreadyApplied.results.map((row) => row.name));
  const parser = new DatabaseSync(':memory:');
  try {
    for (const name of files) {
      // SQLite parses complete statements, including semicolons inside trigger bodies.
      const statements = [];
      let remaining = readFileSync(path.join('migrations', name), 'utf8').trim();
      while (remaining) {
        const statement = parser.prepare(remaining);
        statement.run();
        statements.push(statement.sourceSQL);
        remaining = remaining.slice(statement.sourceSQL.length).trimStart();
      }
      if (!applied.has(name)) {
        await db.batch([
          ...statements.map((statement) => db.prepare(statement)),
          db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').bind(name),
        ]);
      }
    }
  } finally {
    parser.close();
  }
}
export async function createRuntime({
  directory = '.runtime/local',
  dist = existsSync('dist/client') ? 'dist/client' : 'dist',
  port = 0,
} = {}) {
  mkdirSync(directory, { recursive: true });
  const scriptPath = path.resolve(directory, 'worker.mjs');
  await bundleWorker(scriptPath, true);
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      compatibilityDate: '2026-07-30',
      compatibilityFlags: ['nodejs_compat'],
      modulesRoot: path.resolve(directory),
      modules: [{ type: 'ESModule', path: scriptPath, contents: readFileSync(scriptPath, 'utf8') }],
      host: '127.0.0.1',
      port,
      d1Databases: { DB: 'chickmart-local' },
      d1Persist: path.resolve(directory, 'd1'),
      assets: {
        directory: path.resolve(dist),
        binding: 'ASSETS',
        assetConfig: { not_found_handling: 'single-page-application' },
        routerConfig: {
          has_user_worker: true,
          static_routing: { user_worker: ['/api', '/api/*'] },
        },
      },
      bindings: { BETTER_AUTH_SECRET: 'chickmart-local-test-secret-for-loopback-only-12345' },
    }),
  );
  try {
    await runtime.ready;
    await migrate(await runtime.getD1Database('DB'));
  } catch (error) {
    await runtime.dispose();
    throw error;
  }
  return runtime;
}
