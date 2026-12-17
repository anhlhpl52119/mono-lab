import type { FastifyCorsOptions } from '@fastify/cors';
import type { FastifyMultipartBaseOptions } from '@fastify/multipart';
import type { SwaggerOptions } from '@fastify/swagger';
import type { FastifyUnderPressureOptions } from '@fastify/under-pressure';
import type { FastifyInstance } from 'fastify';
import type { ClientOptions } from 'minio';
import type { SendMailOptions, TransportOptions } from 'nodemailer';
import type { PoolConfig } from 'pg';
import type { ConstructorOptions } from 'pg-boss';
import { Type } from 'typebox';
import { Value } from 'typebox/value';

const EnvSchema = Type.Object({
  NODE_ENV: Type.Union(
    [Type.Literal('development'), Type.Literal('production'), Type.Literal('test')],
    {
      default: 'development',
    },
  ),

  HOST: Type.String({ default: '0.0.0.0' }),
  PORT: Type.Number({ default: 3000, minimum: 1, maximum: 65535 }),

  SERVER_TLS_CERT: Type.Optional(Type.String()),
  SERVER_TLS_KEY: Type.Optional(Type.String()),
  SERVER_KEEP_ALIVE_TIMEOUT: Type.Number({ default: 60000 }),
  SERVER_REQUEST_TIMEOUT: Type.Number({ default: 30000 }),
  SERVER_BODY_LIMIT: Type.Number({ default: 5 * 1024 * 1024 }),

  DB_NAME: Type.String({ default: 'starterdb' }),
  DB_USER: Type.String({ default: 'starteruser' }),
  DB_PASSWORD: Type.Optional(Type.String()),
  DB_HOST: Type.String({ default: 'localhost' }),
  DB_PORT: Type.Number({ default: 5432 }),
  DB_APP_NAME: Type.String({ default: 'fastify-starter' }),
  DB_TIMEZONE: Type.String({ default: 'UTC' }),
  PG_CONNECTION_STRING: Type.Optional(Type.String()),
  DB_CONNECTION_STRING: Type.Optional(Type.String()),
  DATABASE_URL: Type.Optional(Type.String()),

  DB_POOL_MIN: Type.Number({ default: 1 }),
  DB_POOL_MAX: Type.Number({ default: 10 }),
  DB_POOL_IDLE_TIMEOUT: Type.Number({ default: 10000 }),
  DB_POOL_CONNECTION_TIMEOUT: Type.Number({ default: 5000 }),
  DB_QUERY_TIMEOUT: Type.Number({ default: 30000 }),
  DB_LOCK_TIMEOUT: Type.Number({ default: 5000 }),
  DB_STATEMENT_TIMEOUT: Type.Number({ default: 30000 }),
  DB_KEEP_ALIVE_INITIAL_DELAY: Type.Number({ default: 30000 }),
  DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT: Type.Number({ default: 30000 }),

  PGBOSS_APP_NAME: Type.String({ default: 'fastify-starter-queue' }),
  PGBOSS_SCHEMA: Type.String({ default: 'queue' }),
  PGBOSS_MIGRATE: Type.Boolean({ default: true }),
  PGBOSS_MAX_CONN: Type.Number({ default: 5 }),
  PGBOSS_ARCHIVE_COMPLETED_AFTER: Type.Number({ default: 60 * 60 * 12 }),
  PGBOSS_ARCHIVE_FAILED_AFTER: Type.Number({ default: 60 * 60 * 12 }),
  PGBOSS_DELETE_AFTER_DAYS: Type.Number({ default: 7 }),
  PGBOSS_MONITOR_INTERVAL: Type.Number({ default: 5 }),

  S3_ENDPOINT: Type.String({ default: 'http://localhost:9000' }),
  S3_PUBLIC_ENDPOINT: Type.Optional(Type.String()),
  S3_REGION: Type.String({ default: 'us-east-1' }),
  S3_BUCKET: Type.String({ default: 'starter' }),
  S3_ACCESS_KEY: Type.Optional(Type.String()),
  S3_SECRET_PASSWORD: Type.Optional(Type.String()),

  SMTP_HOST: Type.String({ default: 'localhost' }),
  SMTP_PORT: Type.Number({ default: 1025 }),
  SMTP_SECURE: Type.Boolean({ default: false }),
  SMTP_POOL: Type.Boolean({ default: false }),
  SMTP_MAX_CONNECTIONS: Type.Number({ default: 5 }),
  SMTP_MAX_MESSAGES: Type.Number({ default: 100 }),
  SMTP_CONNECTION_TIMEOUT: Type.Number({ default: 2 * 60 * 1000 }),
  SMTP_SOCKET_TIMEOUT: Type.Number({ default: 10 * 60 * 1000 }),
  SMTP_TLS_REJECT_UNAUTHORIZED: Type.Boolean({ default: true }),
  SMTP_USER: Type.Optional(Type.String()),
  SMTP_PASS: Type.Optional(Type.String()),

  MAILER_DEFAULT_FROM: Type.String({
    default: 'Starter <no-reply@example.com>',
  }),
  MAILER_DEFAULT_SUBJECT: Type.String({ default: 'Starter Notification' }),
  MAILER_DEFAULT_REPLY_TO: Type.Optional(Type.String()),
  MAILER_DEFAULT_PRIORITY: Type.Union(
    [Type.Literal('high'), Type.Literal('normal'), Type.Literal('low')],
    {
      default: 'normal',
    },
  ),

  JWT_PRIVATE_KEY: Type.Optional(Type.String()),
  JWT_PUBLIC_KEY: Type.Optional(Type.String()),
  AUTH_ACCESS_TOKEN_TTL: Type.Number({ default: 600 }),
  AUTH_REFRESH_TOKEN_TTL: Type.Number({ default: 6 * 60 * 60 }),
  AUTH_REFRESH_COOKIE_NAME: Type.String({ default: 'refresh-token' }),

  SEED_ADMIN_EMAIL: Type.String({ default: 'admin@admin.com' }),
  SEED_ADMIN_PASSWORD: Type.Optional(Type.String()),

  MAX_EVENT_LOOP_DELAY: Type.Number({ default: 1000 }),
  MAX_EVENT_LOOP_UTILIZATION: Type.Number({ default: 0.9 }),
  UNDER_PRESSURE_MESSAGE: Type.String({ default: 'Server under pressure!' }),
  RETRY_AFTER: Type.Number({ default: 60 }),
});

const parseEnv = () => {
  const candidate = Value.Clean(
    EnvSchema,
    Value.Convert(EnvSchema, Value.Default(EnvSchema, { ...Bun.env })),
  );

  if (!Value.Check(EnvSchema, candidate)) {
    const details = [...Value.Errors(EnvSchema, candidate)]
      .map((issue) => `  ${issue.instancePath.replace(/^\//, '') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return candidate;
};

const env = parseEnv();

const isDevEnvironment = env.NODE_ENV === 'development';
const isTestEnvironment = env.NODE_ENV === 'test';
const isProdEnvironment = env.NODE_ENV === 'production';

/**
 * Return the variable's value, or a dev/test fallback. In production a
 * missing value is a hard boot failure — secrets must never silently
 * fall back outside local development.
 */
const requireInProd = (name: keyof typeof env, fallback: string): string => {
  const value = env[name];
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }

  if (isProdEnvironment) {
    throw new Error(`Missing required environment variable in production: ${String(name)}`);
  }

  return fallback;
};

const decodeBase64 = (value: string | undefined): string | undefined =>
  value ? Buffer.from(value, 'base64').toString('utf8') : undefined;

interface StorageConfig {
  multer: FastifyMultipartBaseOptions['limits'];
  connection: ClientOptions;
  /** Endpoint the app uses to reach object storage (container-internal). */
  internalEndpoint: string;
  /** Endpoint browsers use — presigned URL hosts are rewritten to this. */
  publicEndpoint: string;
  bucket: string;
}

interface MailerConfig {
  defaults: Partial<SendMailOptions>;
  transport: TransportOptions;
}

interface AuthConfig {
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  refreshCookieName: string;
  privateKeyBase64: string;
  publicKeyBase64: string;
}

interface SeedConfig {
  adminEmail: string;
  adminPassword: string;
}

interface AppConfig {
  host: string;
  port: number;
  serverTlsCert?: string;
  serverTlsKey?: string;
  isDevEnvironment: boolean;
  isTestEnvironment: boolean;
  isProdEnvironment: boolean;
  keepAliveTimeout: number;
  requestTimeout: number;
  bodyLimit: number;
  logRedactPaths: string[];
  auth: AuthConfig;
  cors: FastifyCorsOptions;
  csp: {
    directives: {
      defaultSrc: string[];
      scriptSrc: string[];
      styleSrc: string[];
      fontSrc: string[];
      imgSrc: string[];
      connectSrc: string[];
      objectSrc: string[];
      mediaSrc: string[];
      frameSrc: string[];
    };
  };
  database: {
    pool: PoolConfig;
    queue: ConstructorOptions & Record<string, unknown>;
    timezone: string;
  };
  storage: StorageConfig;
  healthcheck: FastifyUnderPressureOptions;
  mailer: MailerConfig;
  swagger: SwaggerOptions;
  seed: SeedConfig;
}

const dbUrl =
  env.PG_CONNECTION_STRING ||
  env.DB_CONNECTION_STRING ||
  env.DATABASE_URL ||
  `postgres://${env.DB_USER}:${requireInProd('DB_PASSWORD', 'starterpass')}@${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`;

const parseStorageConnection = (): Pick<
  StorageConfig,
  'connection' | 'internalEndpoint' | 'publicEndpoint'
> => {
  const rawEndpoint = env.S3_ENDPOINT.trim();
  const normalizedEndpoint = rawEndpoint.includes('://') ? rawEndpoint : `http://${rawEndpoint}`;
  const parsedEndpoint = new URL(normalizedEndpoint);
  const useSSL = parsedEndpoint.protocol === 'https:';
  const port = parsedEndpoint.port ? Number(parsedEndpoint.port) : useSSL ? 443 : 80;
  const internalEndpoint = `${useSSL ? 'https' : 'http'}://${parsedEndpoint.hostname}${
    parsedEndpoint.port ? `:${parsedEndpoint.port}` : ''
  }`;

  return {
    connection: {
      endPoint: parsedEndpoint.hostname,
      port,
      useSSL,
      region: env.S3_REGION,
      accessKey: requireInProd('S3_ACCESS_KEY', 'minioadmin'),
      secretKey: requireInProd('S3_SECRET_PASSWORD', 'minioadmin'),
      pathStyle: true,
    },
    internalEndpoint,
    publicEndpoint: env.S3_PUBLIC_ENDPOINT?.trim() || internalEndpoint,
  };
};

const storageConnection = parseStorageConnection();

const config: AppConfig = {
  host: env.HOST,
  port: env.PORT,
  isDevEnvironment,
  isTestEnvironment,
  isProdEnvironment,
  serverTlsCert: decodeBase64(env.SERVER_TLS_CERT),
  serverTlsKey: decodeBase64(env.SERVER_TLS_KEY),
  keepAliveTimeout: env.SERVER_KEEP_ALIVE_TIMEOUT,
  requestTimeout: env.SERVER_REQUEST_TIMEOUT,
  bodyLimit: env.SERVER_BODY_LIMIT,
  logRedactPaths: [
    'req.headers.authorization',
    'req.headers.cookie',
    "res.headers['set-cookie']",
    '*.password',
    '*.newPassword',
    '*.token',
    '*.accessToken',
    '*.refreshToken',
    '*.secret',
    '*.secretKey',
    '*.apiKey',
  ],
  auth: {
    accessTokenTtlSeconds: env.AUTH_ACCESS_TOKEN_TTL,
    refreshTokenTtlSeconds: env.AUTH_REFRESH_TOKEN_TTL,
    refreshCookieName: env.AUTH_REFRESH_COOKIE_NAME,
    privateKeyBase64: env.JWT_PRIVATE_KEY || '',
    publicKeyBase64: env.JWT_PUBLIC_KEY || '',
  },
  cors: {
    origin: [],
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Origin',
      'User-Agent',
      'X-Requested-With',
      'If-Modified-Since',
      'Cache-Control',
      'Range',
    ],
    credentials: true,
  },
  csp: {
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'none'"],
      styleSrc: ["'none'"],
      fontSrc: ["'none'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'none'"],
      frameSrc: ["'none'"],
    },
  },
  database: {
    pool: {
      application_name: env.DB_APP_NAME,
      connectionString: dbUrl,
      min: env.DB_POOL_MIN,
      max: env.DB_POOL_MAX,
      idleTimeoutMillis: env.DB_POOL_IDLE_TIMEOUT,
      connectionTimeoutMillis: env.DB_POOL_CONNECTION_TIMEOUT,
      query_timeout: env.DB_QUERY_TIMEOUT,
      lock_timeout: env.DB_LOCK_TIMEOUT,
      statement_timeout: env.DB_STATEMENT_TIMEOUT,
      keepAliveInitialDelayMillis: env.DB_KEEP_ALIVE_INITIAL_DELAY,
      idle_in_transaction_session_timeout: env.DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT,
    },
    queue: {
      connectionString: dbUrl,
      application_name: env.PGBOSS_APP_NAME,
      schema: env.PGBOSS_SCHEMA,
      migrate: env.PGBOSS_MIGRATE,
      max: env.PGBOSS_MAX_CONN,
      archiveCompletedAfterSeconds: env.PGBOSS_ARCHIVE_COMPLETED_AFTER,
      archiveFailedAfterSeconds: env.PGBOSS_ARCHIVE_FAILED_AFTER,
      deleteAfterDays: env.PGBOSS_DELETE_AFTER_DAYS,
      monitorStateIntervalMinutes: env.PGBOSS_MONITOR_INTERVAL,
    } as ConstructorOptions & Record<string, unknown>,
    timezone: env.DB_TIMEZONE,
  },
  storage: {
    multer: {
      fieldNameSize: 100,
      fieldSize: 100,
      fields: 2,
      fileSize: 1_000_000,
      files: 1,
    },
    connection: storageConnection.connection,
    internalEndpoint: storageConnection.internalEndpoint,
    publicEndpoint: storageConnection.publicEndpoint,
    bucket: env.S3_BUCKET,
  },
  healthcheck: {
    maxEventLoopDelay: env.MAX_EVENT_LOOP_DELAY,
    maxEventLoopUtilization: env.MAX_EVENT_LOOP_UTILIZATION,
    message: env.UNDER_PRESSURE_MESSAGE,
    retryAfter: env.RETRY_AFTER,
    exposeStatusRoute: {
      routeOpts: {},
      routeResponseSchemaOpts: {
        metrics: {
          type: 'object',
          properties: {
            eventLoopDelay: { type: 'number' },
            eventLoopUtilized: { type: 'number' },
            rssBytes: { type: 'number' },
            heapUsed: { type: 'number' },
          },
        },
      },
    },
    healthCheck: async (app: FastifyInstance) => ({
      metrics: app.memoryUsage(),
    }),
  },
  mailer: {
    defaults: {
      from: env.MAILER_DEFAULT_FROM,
      subject: env.MAILER_DEFAULT_SUBJECT,
      replyTo: env.MAILER_DEFAULT_REPLY_TO,
      priority: env.MAILER_DEFAULT_PRIORITY,
    },
    transport: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      pool: env.SMTP_POOL,
      maxConnections: env.SMTP_MAX_CONNECTIONS,
      maxMessages: env.SMTP_MAX_MESSAGES,
      connectionTimeout: env.SMTP_CONNECTION_TIMEOUT,
      socketTimeout: env.SMTP_SOCKET_TIMEOUT,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? {
              user: env.SMTP_USER,
              pass: env.SMTP_PASS,
            }
          : undefined,
      tls: {
        rejectUnauthorized: env.SMTP_TLS_REJECT_UNAUTHORIZED,
      },
    } as TransportOptions,
  },
  swagger: {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Fastify TypeScript Starter API',
        description: 'API documentation for the starter backend',
        version: '2.0.0',
      },
      servers: [
        {
          url: `http://localhost:${env.PORT}`,
          description: 'Development server',
        },
      ],
      security: [{ bearerAuth: [] }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Enter JWT Bearer token only',
          },
        },
      },
    },
    refResolver: {
      buildLocalReference(json, _baseUri, fragment, i) {
        if (typeof json.$id === 'string') return json.$id;

        if (typeof json.title === 'string') return json.title;

        if (fragment) {
          const name = fragment.split('/').pop();
          if (name && name !== 'properties' && name !== 'items') {
            return `${name}${i}`;
          }
        }

        return `AutoSchema${i}`;
      },
    },
  },
  seed: {
    adminEmail: env.SEED_ADMIN_EMAIL,
    adminPassword: requireInProd('SEED_ADMIN_PASSWORD', 'changeme-admin-password'),
  },
};

export default config as Readonly<AppConfig>;
