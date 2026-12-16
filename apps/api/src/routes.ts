import type { FastifyInstance, FastifyPluginAsync } from 'fastify';

import authRoutes from './domain/auth/routes';
import rootRoutes from './domain/base/routes';
import galleryRoutes from './domain/gallery/routes';
import queueRoutes from './domain/queue/routes';

const routes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({ error: true, message: '404 - Route Not Found' });
  });

  await app.register(rootRoutes);
  await app.register(authRoutes, { prefix: '/v1/auth' });
  await app.register(galleryRoutes, { prefix: '/v1/gallery' });
  await app.register(queueRoutes, { prefix: '/v1/queue' });
};

export default routes;
