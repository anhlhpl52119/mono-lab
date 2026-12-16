import type { Component } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';

import { session } from '@/lib/api';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    /** Omit for DefaultLayout, use false for no layout, or pass a component with a default slot. */
    layout?: Component | false;
  }
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      meta: { requiresAuth: true },
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      meta: { layout: false },
      component: () => import('@/views/LoginView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'home' } },
  ],
  scrollBehavior(to, _from, savedPosition) {
    return savedPosition ?? (to.hash ? { el: to.hash } : { top: 0 });
  },
});

router.beforeEach(async (to) => {
  await session.restore();
  if (to.meta.requiresAuth && !session.isAuthenticated.value) return { name: 'login' };
  if (to.name === 'login' && session.isAuthenticated.value) return { name: 'home' };
});
