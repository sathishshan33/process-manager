import { config } from './config.js';
import { logger } from './lib/logger.js';
import { createApplication } from './app.js';

async function main(): Promise<void> {
  const { app, initialize, shutdown } = await createApplication();

  let signalHandled = false;
  const handleSignal = (signal: string) => {
    if (signalHandled) {
      logger.warn({ signal }, 'second shutdown signal received; forcing exit');
      process.exit(1);
    }
    signalHandled = true;
    void shutdown(signal)
      .then(() => process.exit(0))
      .catch((error: unknown) => {
        logger.fatal({ err: error }, 'shutdown failed');
        process.exit(1);
      });
  };

  process.on('SIGTERM', () => handleSignal('SIGTERM'));
  process.on('SIGINT', () => handleSignal('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'uncaught exception');
    void shutdown('uncaughtException').finally(() => process.exit(1));
  });

  try {
    await app.listen({ host: config.host, port: config.port });
    logger.info(
      {
        host: config.host,
        port: config.port,
        projectsRoot: config.projectsRoot,
        dataDir: config.dataDir,
        shutdownMode: config.shutdownMode,
      },
      `Process-manager ${config.version} listening at http://${config.host}:${config.port}`,
    );
    await initialize();
  } catch (error) {
    logger.fatal({ err: error }, 'failed to start Process-manager');
    await shutdown('startup failure').catch(() => undefined);
    process.exit(1);
  }
}

void main();
