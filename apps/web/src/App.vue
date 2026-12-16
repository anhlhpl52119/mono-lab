<script setup lang="ts">
import { whenever } from '@vueuse/core';
import { computed, defineAsyncComponent } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';

import AlertDialogProvider from '@/components/AlertDialogProvider.vue';
import DialogProvider from '@/components/DialogProvider.vue';
import { useTheme } from '@/composables/useTheme';
import { session } from '@/lib/api';

const DefaultLayout = defineAsyncComponent(() => import('@/layouts/DefaultLayout.vue'));

const route = useRoute();
const router = useRouter();
const layout = computed(() => route.meta.layout ?? DefaultLayout);
const needsLogin = computed(() => route.meta.requiresAuth && !session.isAuthenticated.value);

useTheme();

whenever(needsLogin, () => {
  router.replace({ name: 'login' });
});
</script>

<template>
  <RouterView v-slot="{ Component }">
    <template v-if="Component">
      <component :is="layout" v-if="layout">
        <component :is="Component" v-if="!needsLogin" />
      </component>
      <component :is="Component" v-else-if="!needsLogin" />
    </template>
  </RouterView>
  <DialogProvider />
  <AlertDialogProvider />
</template>
