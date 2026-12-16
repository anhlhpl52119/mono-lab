<script setup lang="ts">
import { useForm } from 'vee-validate';
import { shallowRef } from 'vue';
import { useRouter } from 'vue-router';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { SessionError, session } from '@/lib/api';

defineProps<{
  depth: number;
  onOpenNext: () => void;
  onDestroyAll: () => void;
}>();

const router = useRouter();
const message = shallowRef('');
const { restoreFailed } = session;
const { defineField, errors, handleSubmit, isSubmitting } = useForm({
  initialValues: { email: '', password: '' },
  validationSchema: {
    email: (input: string) => {
      const email = input.trim();
      return (
        (email.length >= 6 && email.length <= 100 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        'Nhập địa chỉ email hợp lệ (6–100 ký tự).'
      );
    },
    password: (password: string) =>
      (password.length >= 8 && password.length <= 128) || 'Mật khẩu phải có từ 8 đến 128 ký tự.',
  },
});
const [email, emailProps] = defineField('email');
const [password, passwordProps] = defineField('password');

const submit = handleSubmit(async ({ email, password }) => {
  try {
    await session.login({ email: email.trim(), password });
  } catch (error) {
    switch (error instanceof SessionError ? error.reason : null) {
      case 'credentials':
        message.value = 'Email hoặc mật khẩu không đúng.';
        break;
      case 'invalid-input':
        message.value = 'Thông tin đăng nhập không hợp lệ. Vui lòng kiểm tra lại.';
        break;
      case 'forbidden':
        message.value = 'Tài khoản này không thể đăng nhập.';
        break;
      case 'rate-limit':
        message.value = 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.';
        break;
      default:
        message.value = 'Không thể kết nối với dịch vụ đăng nhập. Vui lòng thử lại.';
    }
    return;
  }
  await router.replace({ name: 'home' });
});

function onSubmit(event: SubmitEvent) {
  if (isSubmitting.value) return;
  message.value = '';
  return submit(event);
}
</script>

<template>
  <div>
    <Card class="w-full max-w-sm">
      <CardHeader>
        <CardTitle><h1>Đăng nhập</h1></CardTitle>
        <CardDescription>Đăng nhập vào Mono Lab bằng tài khoản của bạn.</CardDescription>
      </CardHeader>
      <CardContent>
        <form id="login-form" method="post" novalidate @submit.prevent="onSubmit">
          <FieldGroup>
            <Field
              :data-disabled="isSubmitting || undefined"
              :data-invalid="!!errors.email || undefined"
            >
              <FieldLabel for="login-email">Email</FieldLabel>
              <Input
                id="login-email"
                v-model="email"
                v-bind="emailProps"
                name="email"
                type="email"
                autocomplete="username"
                autocapitalize="none"
                required
                :maxlength="100"
                :disabled="isSubmitting"
                :aria-invalid="!!errors.email"
                :aria-describedby="errors.email ? 'login-email-error' : undefined"
              />
              <FieldError v-if="errors.email" id="login-email-error" :errors="[errors.email]" />
            </Field>
            <Field
              :data-disabled="isSubmitting || undefined"
              :data-invalid="!!errors.password || undefined"
            >
              <FieldLabel for="login-password">Mật khẩu</FieldLabel>
              <Input
                id="login-password"
                v-model="password"
                v-bind="passwordProps"
                name="password"
                type="password"
                autocomplete="current-password"
                required
                :maxlength="128"
                :disabled="isSubmitting"
                :aria-invalid="!!errors.password"
                :aria-describedby="errors.password ? 'login-password-error' : undefined"
              />
              <FieldError
                v-if="errors.password"
                id="login-password-error"
                :errors="[errors.password]"
              />
            </Field>
            <Alert v-if="message" variant="destructive">
              <AlertDescription>{{ message }}</AlertDescription>
            </Alert>
            <Alert v-else-if="restoreFailed">
              <AlertDescription>
                Chưa thể khôi phục phiên đăng nhập. Bạn có thể tải lại trang để thử lại hoặc đăng
                nhập bên dưới.
              </AlertDescription>
            </Alert>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter>
        <Button type="submit" form="login-form" class="w-full" :disabled="isSubmitting">
          <Spinner v-if="isSubmitting" data-icon="inline-start" aria-hidden="true" />
          {{ isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập' }}
        </Button>
      </CardFooter>
    </Card>
  </div>
</template>
