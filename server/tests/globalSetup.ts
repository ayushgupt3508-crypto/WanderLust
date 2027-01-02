import { execSync } from 'node:child_process';
import path from 'node:path';
import dotenv from 'dotenv';

export default function globalSetup() {
  const serverRoot = path.resolve(__dirname, '..');
  dotenv.config({ path: path.join(serverRoot, '.env.test') });

  execSync('npx prisma migrate deploy', {
    cwd: serverRoot,
    stdio: 'inherit',
    env: process.env,
  });
}

