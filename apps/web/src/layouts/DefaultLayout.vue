<script setup lang="ts">
import { Layers3Icon, MonitorIcon, MoonIcon, SunIcon } from '@lucide/vue';
import { useToggle } from '@vueuse/core';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useTheme } from '@/composables/useTheme';
import { session } from '@/lib/api';

const { store: colorMode } = useTheme();
const { isAuthenticated } = session;
const [loggingOut, setLoggingOut] = useToggle();

const modes = [
  { value: 'light', label: 'Sáng', icon: SunIcon },
  { value: 'dark', label: 'Tối', icon: MoonIcon },
  { value: 'auto', label: 'Theo hệ thống', icon: MonitorIcon },
] as const;

function selectMode(value: unknown) {
  if (value === 'light' || value === 'dark' || value === 'auto') colorMode.value = value;
}

async function logout() {
  if (loggingOut.value) return;

  setLoggingOut(true);
  await session.logout();
  setLoggingOut(false);
}
</script>

<template>
  <header class="border-b">
    <div
      class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8"
    >
      <div class="flex items-center gap-3">
        <span class="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Layers3Icon class="size-4" aria-hidden="true" />
        </span>
        <span class="text-sm font-semibold">
          Mono Lab <span class="text-muted-foreground">/ UI</span>
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          :spacing="1"
          aria-label="Chế độ giao diện"
          :model-value="colorMode"
          @update:model-value="selectMode"
        >
          <ToggleGroupItem v-for="mode in modes" :key="mode.value" :value="mode.value">
            <component :is="mode.icon" aria-hidden="true" data-icon="inline-start" />
            {{ mode.label }}
          </ToggleGroupItem>
        </ToggleGroup>

        <Button
          v-if="isAuthenticated"
          type="button"
          variant="outline"
          :disabled="loggingOut"
          @click="logout"
        >
          <Spinner v-if="loggingOut" data-icon="inline-start" aria-hidden="true" />
          {{ loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất' }}
        </Button>
      </div>
    </div>
  </header>

  <slot />
</template>
