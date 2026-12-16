<script setup lang="ts">
import { XIcon } from '@lucide/vue';
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
  DialogContent,
  DialogPortal,
} from 'reka-ui';
import { onBeforeUnmount } from 'vue';

import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogOverlay, DialogTitle } from '@/components/ui/dialog';
import { useDialogStackInternal, useDialogState } from '@/composables/useDialog';

const { dialogs, dispose, zIndex } = useDialogState();
const { entries, close } = useDialogStackInternal();
onBeforeUnmount(dispose);
</script>

<template>
  <!-- Keep each kind's overlay alive while its stack is nonempty. -->
  <Dialog :open="dialogs.length > 0">
    <DialogPortal>
      <DialogOverlay
        :style="{ zIndex: dialogs.length ? zIndex(dialogs[dialogs.length - 1]!.id) - 1 : 50 }"
      />
    </DialogPortal>
  </Dialog>

  <!-- One ordered list keeps Reka's focus/dismissable layers in opening order across kinds. -->
  <template v-for="dialog in entries" :key="dialog.id">
    <Dialog v-if="dialog.kind === 'dialog'" :open="true" @update:open="!$event && close(dialog.id)">
      <DialogPortal>
        <DialogContent
          :aria-describedby="undefined"
          :style="{ zIndex: zIndex(dialog.id), width: dialog.width }"
          class="fixed top-1/2 left-1/2 grid max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl bg-popover p-4 pt-10 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none"
          @close-auto-focus.prevent
        >
          <DialogTitle class="sr-only">{{ dialog.title }}</DialogTitle>
          <component :is="dialog.component" v-bind="dialog.props" />
          <DialogClose as-child>
            <Button variant="ghost" class="absolute top-2 right-2" size="icon-sm">
              <XIcon />
              <span class="sr-only">Close</span>
            </Button>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </Dialog>
    <AlertDialogRoot v-else :open="true" @update:open="!$event && close(dialog.id, 'cancel')">
      <AlertDialogPortal>
        <AlertDialogContent
          :style="{ zIndex: zIndex(dialog.id), width: dialog.width }"
          class="fixed top-1/2 left-1/2 grid max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none"
          @close-auto-focus.prevent
        >
          <div class="flex flex-col gap-2">
            <AlertDialogTitle class="text-lg font-semibold">{{ dialog.title }}</AlertDialogTitle>
            <AlertDialogDescription class="text-muted-foreground">{{
              dialog.description
            }}</AlertDialogDescription>
          </div>
          <div v-if="dialog.alert" class="flex flex-wrap justify-end gap-2">
            <AlertDialogCancel as-child>
              <Button
                :variant="
                  dialog.alert.type === 'error'
                    ? 'destructive'
                    : dialog.alert.type === 'confirm'
                      ? 'outline'
                      : 'default'
                "
                @click="close(dialog.id, 'cancel')"
              >
                {{
                  dialog.alert.type === 'confirm'
                    ? (dialog.alert.cancelLabel ?? 'Hủy')
                    : (dialog.alert.closeLabel ?? 'Đóng')
                }}
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction v-if="dialog.alert.type === 'confirm'" as-child>
              <Button @click="close(dialog.id, 'confirm')">{{
                dialog.alert.confirmLabel ?? 'Xác nhận'
              }}</Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialogPortal>
    </AlertDialogRoot>
  </template>
</template>
