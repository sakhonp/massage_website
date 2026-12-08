import { execSync } from 'node:child_process';

/** Applique les migrations (non destructif) sur la base de test ; les tests vident ensuite les tables eux-mêmes. */
export default function globalSetup() {
  const url = process.env.DATABASE_URL_TEST ?? 'mysql://root:root@127.0.0.1:3306/backend_massage_test';
  if (!/test/i.test(url)) throw new Error('DATABASE_URL_TEST doit désigner une base de test (son nom doit contenir "test")');
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } });
}
