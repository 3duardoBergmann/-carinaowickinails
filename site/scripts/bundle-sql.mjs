// Embute as migrações e o seed em um módulo TypeScript, para que funções
// serverless (Netlify) tenham o SQL sem depender de arquivos em disco.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('supabase', 'migrations');
const migrations = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: fs.readFileSync(path.join(dir, name), 'utf8') }));
const seed = fs.readFileSync(path.resolve('supabase', 'seed.sql'), 'utf8');

const out = `// Arquivo gerado por scripts/bundle-sql.mjs. Não editar à mão.
export const MIGRATIONS: { name: string; sql: string }[] = ${JSON.stringify(migrations, null, 2)};
export const SEED_SQL: string = ${JSON.stringify(seed)};
`;
const target = path.resolve('src', 'lib', 'db', 'sql-bundle.generated.ts');
if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== out) fs.writeFileSync(target, out);
console.log(`SQL embutido: ${migrations.length} migrações + seed`);
