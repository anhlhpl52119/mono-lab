<script setup lang="ts">
import { ArrowDownIcon, ArrowRightIcon, ArrowUpRightIcon, CheckIcon } from '@lucide/vue';
import { computed, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';

import DialogStackExample from '@/components/DialogStackExample.vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { useDialog } from '@/composables/useDialog';
import { useTheme } from '@/composables/useTheme';

const { state: activeMode } = useTheme();
const { showDialog, showAlert, destroyAll } = useDialog();
const alertResult = shallowRef('Chưa có kết quả alert.');

function openAlertExample(type: 'confirm' | 'info' | 'error') {
  alertResult.value = 'Alert đang mở.';
  if (type === 'confirm') {
    showAlert({
      type,
      title: 'Xóa mục ví dụ?',
      description: 'Đây chỉ là thao tác demo, không có dữ liệu thật nào bị xóa.',
      onConfirm: () => {
        alertResult.value = 'Đã xác nhận.';
      },
      onCancel: () => {
        alertResult.value = 'Đã hủy.';
      },
      onClose: () => {
        alertResult.value += ' Alert đã đóng.';
      },
    });
  } else {
    showAlert({
      type,
      title: type === 'info' ? 'Thông tin' : 'Đã xảy ra lỗi',
      description: type === 'info' ? 'Đây là thông báo ví dụ.' : 'Đây là lỗi ví dụ.',
      onClose: () => {
        alertResult.value = `Đã đóng alert ${type}.`;
      },
    });
  }
}

function openDialogExample(depth = 1) {
  showDialog({
    component: DialogStackExample,
    title: `Dialog cấp ${depth}`,
    width: Math.floor(Math.random() * 361) + 360,
    props: {
      depth,
      onOpenNext: () => openDialogExample(depth + 1),
      onDestroyAll: destroyAll,
    },
  });
}

const completed = shallowRef(false);
const progress = computed(() => (completed.value ? 100 : 75));

const swatches = [
  { token: 'background', label: 'Nền trang', class: 'bg-background' },
  { token: 'foreground', label: 'Chữ chính', class: 'bg-foreground' },
  { token: 'primary', label: 'Hành động chính', class: 'bg-primary' },
  { token: 'secondary', label: 'Hành động phụ', class: 'bg-secondary' },
  { token: 'muted', label: 'Nền dịu', class: 'bg-muted' },
  { token: 'destructive', label: 'Cảnh báo', class: 'bg-destructive' },
];
</script>

<template>
  <main class="mx-auto max-w-6xl px-5 pt-8 pb-12 sm:px-8 sm:pt-12">
    <section
      aria-labelledby="demo-title"
      class="grid gap-9 rounded-3xl border bg-muted/40 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[18px_18px] px-6 py-9 sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-14 lg:p-12"
    >
      <div class="flex flex-col items-start gap-5">
        <Badge variant="outline" class="mb-1">SHADCN-VUE · NOVA</Badge>
        <h1 id="demo-title" class="text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
          Thử giao diện Nova
        </h1>
        <p class="max-w-md text-base leading-relaxed text-muted-foreground">
          Một trang demo với preset Nova và bảng màu Neutral có sẵn. Đổi chế độ sáng hoặc tối để xem
          màu nền, chữ và các component thay đổi cùng nhau.
        </p>
        <Button as-child variant="outline" size="lg" class="mt-1">
          <RouterLink :to="{ name: 'home', hash: '#bang-mau' }">
            Xem bảng màu
            <ArrowDownIcon data-icon="inline-end" aria-hidden="true" />
          </RouterLink>
        </Button>
      </div>

      <Card class="w-full">
        <CardHeader>
          <CardTitle><h2>Chuẩn bị bản phát hành</h2></CardTitle>
          <CardDescription>Một ví dụ tương tác với Card, Progress và Dialog.</CardDescription>
          <CardAction>
            <Badge :variant="completed ? 'default' : 'secondary'" aria-live="polite">
              {{ completed ? 'Hoàn tất' : 'Đang làm' }}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent class="flex flex-col gap-3 py-2">
          <div class="flex items-center justify-between gap-3 text-sm">
            <span id="progress-label">Tiến độ</span>
            <span class="font-mono tabular-nums">{{ progress }}%</span>
          </div>
          <Progress :model-value="progress" aria-labelledby="progress-label" />
          <p class="text-xs text-muted-foreground">
            {{ completed ? '4 trên 4 bước đã xong' : '3 trên 4 bước đã xong' }}
          </p>
        </CardContent>
        <CardFooter class="flex flex-wrap justify-end gap-2">
          <Button variant="outline" :disabled="!completed" @click="completed = false"
            >Đặt lại</Button
          >
          <Dialog>
            <DialogTrigger as-child>
              <Button>
                {{ completed ? 'Xem kết quả' : 'Hoàn thành bước cuối' }}
                <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
              </Button>
            </DialogTrigger>
            <DialogContent :show-close-button="false">
              <DialogHeader>
                <DialogTitle>{{
                  completed ? 'Đã hoàn thành' : 'Xác nhận hoàn thành?'
                }}</DialogTitle>
                <DialogDescription>
                  {{
                    completed
                      ? 'Tất cả 4 bước đã xong.'
                      : 'Xác nhận để cập nhật tiến độ demo lên 100%.'
                  }}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose as-child>
                  <Button variant="outline">{{ completed ? 'Đóng' : 'Hủy' }}</Button>
                </DialogClose>
                <DialogClose v-if="!completed" as-child>
                  <Button @click="completed = true">
                    <CheckIcon data-icon="inline-start" aria-hidden="true" />
                    Xác nhận
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardFooter>
      </Card>
    </section>

    <section aria-labelledby="dialog-example-title" class="mt-12">
      <Card>
        <CardHeader>
          <CardTitle><h2 id="dialog-example-title">Ví dụ useDialog</h2></CardTitle>
          <CardDescription>
            Thử mở nhiều dialog chồng nhau hoặc xác nhận một hành động bằng alert dialog.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p class="text-sm text-muted-foreground" aria-live="polite">
            {{ alertResult }}
          </p>
        </CardContent>
        <CardFooter class="flex flex-wrap gap-2">
          <Button @click="openDialogExample()">Mở dialog ví dụ</Button>
          <Button variant="outline" @click="openAlertExample('confirm')">Alert xác nhận</Button>
          <Button variant="outline" @click="openAlertExample('info')">Alert thông tin</Button>
          <Button variant="outline" @click="openAlertExample('error')">Alert lỗi</Button>
        </CardFooter>
      </Card>
    </section>

    <section id="bang-mau" aria-labelledby="palette-title" class="mt-12 scroll-mt-6">
      <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div class="flex flex-col gap-1">
          <h2 id="palette-title" class="text-2xl font-semibold tracking-tight">Bảng màu Neutral</h2>
          <p class="text-sm text-muted-foreground">
            Các màu bên dưới lấy trực tiếp từ CSS variables của shadcn-vue.
          </p>
        </div>
        <Badge variant="secondary">
          Chế độ đang hiển thị: {{ activeMode === 'dark' ? 'Tối' : 'Sáng' }}
        </Badge>
      </div>

      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Các token màu">
        <li
          v-for="swatch in swatches"
          :key="swatch.token"
          class="min-w-0 rounded-xl border bg-card p-2 text-card-foreground"
        >
          <div :class="['h-14 rounded-md border', swatch.class]" aria-hidden="true" />
          <div class="flex flex-col gap-0.5 px-1 pt-2 pb-1">
            <code class="text-xs font-medium">{{ swatch.token }}</code>
            <span class="text-xs text-muted-foreground">{{ swatch.label }}</span>
          </div>
        </li>
      </ul>
    </section>

    <Separator class="mt-10 mb-4" />

    <footer class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-muted-foreground">Mono Lab · Vue 3 · Tailwind CSS 4</p>
      <Button as-child variant="ghost" size="sm">
        <a
          href="https://shadcn-vue.com/docs/introduction"
          target="_blank"
          rel="noopener noreferrer"
        >
          Tài liệu shadcn-vue
          <ArrowUpRightIcon data-icon="inline-end" aria-hidden="true" />
        </a>
      </Button>
    </footer>
  </main>
</template>
