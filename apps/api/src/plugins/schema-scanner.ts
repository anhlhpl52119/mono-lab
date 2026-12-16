import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';

type SchemaJSON = {
  $id?: string;
  title?: string;
  [key: string]: unknown;
};

type SchemaModelLike = SchemaJSON & {
  toJSON?: () => SchemaJSON;
  valueOf?: () => SchemaJSON;
};

type SchemaModule = {
  models?: SchemaModelLike[];
  default?: {
    models?: SchemaModelLike[];
  };
};

const ROOT_DIR = `${import.meta.dir}/..`;
const DOMAIN_DIR = `${ROOT_DIR}/domain`;
const CONFIG_DIR = `${ROOT_DIR}/config`;

const schemaGlob = new Bun.Glob('**/{schema,schemas,*.schema,*.schemas}.{ts,js}');

async function scanSchemaModules(): Promise<string[]> {
  const configJs = `${CONFIG_DIR}/schema.js`;
  const configTs = `${CONFIG_DIR}/schema.ts`;

  const configPath = (await Bun.file(configJs).exists()) ? configJs : configTs;

  const modulePaths = [configPath];

  for await (const modulePath of schemaGlob.scan({
    cwd: DOMAIN_DIR,
    absolute: true,
    onlyFiles: true,
  })) {
    modulePaths.push(modulePath);
  }

  return modulePaths.sort((a, b) => a.localeCompare(b));
}

async function registerSchemaScanner(fastify: FastifyInstance) {
  const registeredIds = new Set<string>();
  const modulePaths = await scanSchemaModules();

  for (const modulePath of modulePaths) {
    const schemaModule = (await import(modulePath)) as SchemaModule;

    const models = Array.isArray(schemaModule.models)
      ? schemaModule.models
      : (schemaModule.default?.models ?? []);

    for (const model of models) {
      const json = model?.toJSON?.() ?? model?.valueOf?.() ?? model;
      const schemaId = json?.$id;

      if (!schemaId) {
        throw new Error(`Schema model in ${modulePath} is missing "$id".`);
      }

      if (registeredIds.has(schemaId)) {
        throw new Error(`Duplicate schema id "${schemaId}" found while loading ${modulePath}.`);
      }

      fastify.addSchema({
        ...json,
        title: json.title || schemaId,
      });

      registeredIds.add(schemaId);
    }
  }
}

export default fp(registerSchemaScanner, {
  fastify: '>=5.0.0',
  name: 'schemas',
});
