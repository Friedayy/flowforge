import { pino } from 'pino';
import { loadConfig, type Config } from './config/env.ts';
import { startServer } from './server.ts';

function main() {
  let config: Config;
  try {
    config = loadConfig();
  } catch (error) {
    pino().fatal(
      error instanceof Error ? error.message : 'Invalid API configuration',
    );
    process.exitCode = 1;
    return;
  }
  startServer(config);
}

main();
