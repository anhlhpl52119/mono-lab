<script setup lang="ts">
import { AlertDialogOverlay, AlertDialogPortal, AlertDialogRoot } from 'reka-ui';
import { onBeforeUnmount } from 'vue';

import { useAlertDialogState } from '@/composables/useDialog';

const { dialogs, dispose, zIndex } = useAlertDialogState();
onBeforeUnmount(dispose);
</script>

<template>
  <!-- Content is rendered with ordinary dialogs in their shared opening order. -->
  <AlertDialogRoot :open="dialogs.length > 0">
    <AlertDialogPortal>
      <AlertDialogOverlay
        :style="{ zIndex: dialogs.length ? zIndex(dialogs[dialogs.length - 1]!.id) - 1 : 50 }"
        class="fixed inset-0 isolate bg-foreground/10 supports-backdrop-filter:backdrop-blur-xs"
      />
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
