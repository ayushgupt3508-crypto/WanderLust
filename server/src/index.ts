// Imported first so environment validation runs before the app initializes.
import { env } from './config/env';
import { app } from './app';

app.listen(env.PORT, () => {
  console.log(`WanderLust API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

