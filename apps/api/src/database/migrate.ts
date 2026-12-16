import {
  type Migration,
  type MigrationProvider,
  type MigrationResultSet,
  Migrator,
  NO_MIGRATIONS,
} from 'kysely/migration';

import { createDatabase } from './connection';
import { seedAcl } from './seed-acl';
import { seedAdmin } from './seed-admin';

class CustomFileMigrationProvider implements MigrationProvider {
  constructor(private readonly folder: string) {}

  async getMigrations(): Promise<Record<string, Migration>> {
    const glob = new Bun.Glob('*.{ts,js}');

    const files = await Array.fromAsync(
      glob.scan({
        cwd: this.folder,
        onlyFiles: true,
      }),
    );

    return Object.fromEntries(
      await Promise.all(
        files
          .filter((file) => !file.endsWith('.d.ts'))
          .map(async (file) => [
            file.replace(/\.(ts|js)$/, ''),
            await import(`${this.folder}/${file}`),
          ]),
      ),
    );
  }
}

const getMigrator = (db: ReturnType<typeof createDatabase>) =>
  new Migrator({
    db,
    provider: new CustomFileMigrationProvider(`${import.meta.dir}/migrations`),
  });

const handleResult = ({ results, error }: MigrationResultSet) => {
  for (const { status, migrationName } of results ?? []) {
    console.log(`${status} - ${migrationName}`);
  }

  if (error) throw error;
};

const commands = ['up', 'down', 'latest', 'status', 'reset'] as const;

type Command = (typeof commands)[number];

const isCommand = (value: unknown): value is Command =>
  commands.some((command) => command === value);

const run = async (command: Command) => {
  const db = createDatabase();

  try {
    const migrator = getMigrator(db);

    switch (command) {
      case 'status': {
        const migrations = await migrator.getMigrations();

        for (const { executedAt, name } of migrations) {
          console.log(`${executedAt ? 'executed' : 'pending'} - ${name}`);
        }

        return;
      }

      case 'up':
        return handleResult(await migrator.migrateUp());

      case 'down':
        return handleResult(await migrator.migrateDown());

      case 'latest':
        return handleResult(await migrator.migrateToLatest());

      case 'reset': {
        console.log('Rolling back all migrations...');
        handleResult(await migrator.migrateTo(NO_MIGRATIONS));

        console.log('Re-running all migrations...');
        handleResult(await migrator.migrateToLatest());

        console.log('Seeding...');
        await seedAcl(db);
        await seedAdmin(db);

        return;
      }
    }
  } finally {
    await db.destroy();
  }
};

if (import.meta.main) {
  const command = Bun.argv[2];

  if (!isCommand(command)) {
    console.error(`Usage: bun src/database/migrate.ts <${commands.join('|')}>`);
    process.exit(1);
  }

  try {
    await run(command);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
