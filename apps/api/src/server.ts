import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import closeWithGrace from 'close-with-grace';
import fastify, { type FastifyError, type FastifyInstance, type RawServerBase } from 'fastify';

import conf from './config';
import cache from './plugins/cache';
import db from './plugins/db';
import inputGuard from './plugins/input-guard';
import jwt from './plugins/jwt';
import mailer from './plugins/mailer';
import queue from './plugins/queue';
import schemaScanner from './plugins/schema-scanner';
import storage from './plugins/storage';
import routes from './routes';

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
  process.exit(1);
});

process.setMaxListeners(20);

const devLogger = {
  target: 'pino-pretty',
  options: {
    translateTime: 'HH:MM:ss Z',
    ignore: 'pid,hostname',
  },
} as const;

export const createServer = async () => {
  const { serverTlsCert: cert, serverTlsKey: key } = conf;
  const options = {
    trustProxy: true,
    requestTimeout: conf.requestTimeout,
    keepAliveTimeout: conf.keepAliveTimeout,
    bodyLimit: conf.bodyLimit,
    logger: {
      transport: conf.isDevEnvironment ? devLogger : undefined,
      redact: {
        paths: conf.logRedactPaths,
        censor: '[redacted]',
      },
    },
    disableRequestLogging: conf.isTestEnvironment,
  };

  if (cert && key) {
    return configureServer(
      fastify({
        ...options,
        http2: true,
        https: { allowHTTP1: true, cert, key },
      }),
    );
  }

  return configureServer(fastify(options));
};

const configureServer = async <Server extends RawServerBase>(instance: FastifyInstance<Server>) => {
  const app = instance.withTypeProvider<TypeBoxTypeProvider>();

  if (conf.isDevEnvironment && Array.isArray(conf.cors.origin)) {
    conf.cors.origin.push(/^https?:\/\/localhost(:\d{1,5})?$/);
    conf.cors.origin.push(/^https:\/\/[a-z0-9-]+\.ngrok(-free)?\.app$/);
    conf.cors.origin.push(/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/);
  }

  // 4xx keep their message (clients need it); 5xx are logged in full and
  // genericized so internals never leak, with the request id echoed back
  // for log correlation.
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const statusCode = error.statusCode ?? (reply.statusCode >= 400 ? reply.statusCode : 500);

    if (statusCode < 500) {
      reply.code(statusCode).send({
        error: true,
        statusCode,
        message: error.message,
      });
      return;
    }

    request.log.error({ err: error, reqId: request.id }, 'Unhandled server error');
    reply.code(statusCode).send({
      error: true,
      statusCode,
      message: 'Internal Server Error',
      requestId: request.id,
    });
  });

  /**
   * Plugin registration order is a topological sort of the decorator
   * dependency graph — fastify-plugin enforces it via each plugin's
   * `dependencies`, so a wrong order fails at boot, not at runtime:
   *
   *   security/parsers: helmet → cors → formbody → sensible → cookie
   *   observability:    under-pressure (+ dev: swagger/scalar)
   *   schemas:          shared $id registry (must precede routes)
   *   data:             db → cache → jwt (denylist needs cache)
   *   services:         input-guard → storage → pgboss → mailer
   *   routes:           last
   */
  await app
    .register(import('@fastify/helmet'), {
      global: true,
      contentSecurityPolicy: {
        directives: conf.csp.directives,
      },
    })
    .register(import('@fastify/cors'), conf.cors)
    .register(import('@fastify/formbody'))
    .register(import('@fastify/sensible'))
    .register(import('@fastify/cookie'))
    .register(import('@fastify/under-pressure'), conf.healthcheck);

  if (conf.isDevEnvironment) {
    await app.register(import('@fastify/swagger'), conf.swagger);

    await app.register(async (scope) => {
      scope.get('/openapi.json', async (_req, reply) => reply.send(scope.swagger()));
      await scope.register(import('@scalar/fastify-api-reference'), {
        routePrefix: '/openapi',
        hooks: {
          preHandler: async (request, reply) => {
            const { url } = request.routeOptions;
            if (url !== '/openapi' && url !== '/openapi/') return;

            // Scalar serves its bundle locally, but inlines its bootstrap and styles.
            reply.helmet({
              contentSecurityPolicy: {
                directives: {
                  ...conf.csp.directives,
                  scriptSrc: ["'self'", "'unsafe-inline'"],
                  styleSrc: ["'self'", "'unsafe-inline'"],
                  // treat as localhost when upgrading insecure requests.
                  upgradeInsecureRequests: null,
                },
              },
            });
          },
        },
      });
    });
  }

  await app.register(schemaScanner);
  await app.register(db, conf.database.pool);
  await app.register(cache);
  await app.register(jwt);
  await app.register(inputGuard);
  await app.register(storage);
  await app.register(queue, conf.database.queue);
  await app.register(mailer, conf.mailer);
  await app.register(routes);

  const closeListeners = closeWithGrace({ delay: 2000 }, async ({ signal, err }) => {
    app.log.info('Graceful shutdown initiated');
    if (err) {
      app.log.error(err);
    } else {
      app.log.info(`${signal} received, shutting down server`);
    }

    await app.close();
  });

  app.addHook('onClose', async () => {
    closeListeners.uninstall();
    app.log.info('Graceful shutdown completed');
  });

  await app.ready();
  return app;
};

const startServer = async () => {
  try {
    const app = await createServer();
    await app.listen({
      host: conf.host,
      port: conf.port,
    });
    app.log.info(`Server is running at ${conf.host}:${conf.port}`);
    if (conf.isDevEnvironment) {
      app.log.info(`OpenAPI: http://${conf.host}:${conf.port}/openapi`);
      app.log.info(`OpenAPI JSON: http://localhost:${conf.port}/openapi.json`);
      app.log.info(`Container logger:\t http://localhost:8080`);
      app.log.info(`Mailpit:\t http://localhost:8025`);
      app.log.info(`Minio bucket web UI:\t http://localhost:9001`);
    }

    process.send?.('ready');
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

if (import.meta.main) {
  await startServer();
}
