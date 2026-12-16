<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { DialogClose } from '@/components/ui/dialog';

defineProps<{
  depth: number;
  onOpenNext: () => void;
  onDestroyAll: () => void;
}>();
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-1">
      <h2 class="text-lg font-semibold">Dialog cấp {{ depth }}</h2>
      <p class="text-sm text-muted-foreground">
        Mở thêm dialog để xem cách các cửa sổ xếp chồng. Đóng dialog trên cùng để quay lại cấp
        trước.
      </p>
    </div>
    <div class="flex flex-wrap gap-2">
      <Button @click="onOpenNext">Mở dialog cấp {{ depth + 1 }}</Button>
      <DialogClose as-child>
        <Button variant="outline">Đóng dialog này</Button>
      </DialogClose>
      <Button variant="destructive" @click="onDestroyAll">Đóng tất cả</Button>
    </div>
  </div>
</template>
