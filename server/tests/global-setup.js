import { execSync } from 'node:child_process';

// Brings the test database up to the latest migration before any test runs.
export default function setup({ provide }) {
  const url = process.env.TEST_DATABASE_URL || 'postgresql://postgres@localhost:5433/projectsync_test';
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  provide?.('ready', true);
}
