import { createSharedComposable } from '@vueuse/core';
import { nanoid } from 'nanoid';
import { computed, nextTick, shallowRef, toRaw } from 'vue';
import type { Component } from 'vue';

export type ComponentProps<T> = T extends new (...args: never[]) => { $props: infer P }
  ? P
  : Record<string, unknown>;

export type ModalOptions<T extends Component> = {
  component: T;
  title: string;
  width?: string | number;
  onClose?: () => void;
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
} & ({} extends ComponentProps<T> ? { props?: ComponentProps<T> } : { props: ComponentProps<T> });

export type AlertOptions = {
  title: string;
  description: string;
  width?: string | number;
  onClose?: () => void;
} & (
  | {
      type: 'confirm';
      confirmLabel?: string;
      cancelLabel?: string;
      onConfirm?: () => void;
      onCancel?: () => void;
    }
  | { type: 'info' | 'error'; closeLabel?: string }
);

type Kind = 'dialog' | 'alert';
type CloseReason = 'confirm' | 'cancel' | 'dismiss';
interface ModalEntry {
  id: string;
  kind: Kind;
  component?: Component;
  props: Record<string, unknown>;
  title: string;
  description?: string;
  alert?: AlertOptions;
  width: string;
  onClose?: () => void;
  opener: HTMLElement | null;
}

/** @internal Isolated stack factory for provider behavior and tests. */
export function createDialogStackInternal() {
  const entries = shallowRef<ModalEntry[]>([]);
  const disposed = new Set<Kind>();

  function restoreFocus(element: HTMLElement | null) {
    const remaining = entries.value;
    void nextTick(() => {
      if (entries.value === remaining && element?.isConnected) element.focus();
    });
  }

  function close(id: string, reason: CloseReason = 'dismiss') {
    const index = entries.value.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const entry = entries.value[index]!;
    const successor = entries.value[index + 1];
    if (successor) successor.opener = entry.opener;
    entries.value = entries.value.filter((item) => item.id !== id);
    if (!successor) restoreFocus(entry.opener);
    try {
      if (entry.alert?.type === 'confirm') {
        if (reason === 'confirm') entry.alert.onConfirm?.();
        if (reason === 'cancel') entry.alert.onCancel?.();
      }
    } finally {
      entry.onClose?.();
    }
  }

  function destroyAll(kind?: Kind) {
    const matches = (entry: ModalEntry) => kind === undefined || entry.kind === kind;
    const snapshot = entries.value.filter(matches);
    if (!snapshot.length) return;
    const original = entries.value;
    for (let index = 0; index < original.length; index++) {
      const entry = original[index]!;
      const successor = original[index + 1];
      if (matches(entry) && successor) successor.opener = entry.opener;
    }
    entries.value = original.filter((entry) => !matches(entry));
    if (matches(original[original.length - 1]!)) {
      let firstRemovedAtTop = original.length - 1;
      while (firstRemovedAtTop > 0 && matches(original[firstRemovedAtTop - 1]!))
        firstRemovedAtTop--;
      restoreFocus(original[firstRemovedAtTop]!.opener);
    }
    let error: unknown;
    let failed = false;
    for (const entry of [...snapshot].reverse()) {
      try {
        entry.onClose?.();
      } catch (cause) {
        if (!failed) error = cause;
        failed = true;
      }
    }
    if (failed) throw error;
  }

  function dispose(kind: Kind) {
    if (disposed.has(kind)) return;
    disposed.add(kind);
    destroyAll(kind);
  }

  function openDialog<T extends Component>(
    kind: Kind,
    options: ModalOptions<T>,
    description?: string,
  ) {
    if (disposed.has(kind))
      throw new Error(
        `${kind === 'dialog' ? 'Dialog' : 'Alert dialog'} provider has been unmounted.`,
      );
    const id = nanoid();
    const opener =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    entries.value = [
      ...entries.value,
      {
        id,
        kind,
        component: toRaw(options.component),
        props: (options.props ?? {}) as Record<string, unknown>,
        title: options.title,
        description,
        width:
          typeof options.width === 'number' ? `${options.width}px` : (options.width ?? '384px'),
        onClose: options.onClose,
        opener,
      },
    ];
    return { close: () => close(id) };
  }

  function openAlert(options: AlertOptions) {
    if (disposed.has('alert')) throw new Error('Alert dialog provider has been unmounted.');
    const id = nanoid();
    const opener =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    entries.value = [
      ...entries.value,
      {
        id,
        kind: 'alert',
        props: {},
        title: options.title,
        description: options.description,
        alert: options,
        width:
          typeof options.width === 'number' ? `${options.width}px` : (options.width ?? '384px'),
        onClose: options.onClose,
        opener,
      },
    ];
    return { close: () => close(id) };
  }

  function state(kind: Kind) {
    return {
      dialogs: computed(() => entries.value.filter((entry) => entry.kind === kind)),
      close,
      destroyAll: () => destroyAll(kind),
      dispose: () => dispose(kind),
      zIndex: (id: string) => 51 + entries.value.findIndex((entry) => entry.id === id) * 2,
    };
  }

  return { openDialog, openAlert, state, entries, close, destroyAll };
}

/** @internal Shared provider state; consumers should use useDialog. */
export const useDialogStackInternal = createSharedComposable(createDialogStackInternal);

/** Internal host state; consumers should use useDialog. */
export function useDialogState() {
  return useDialogStackInternal().state('dialog');
}

/** Internal alert host state; consumers should use useDialog. */
export function useAlertDialogState() {
  return useDialogStackInternal().state('alert');
}

/** Open typed component dialogs and alerts; see the web README. */
export function useDialog() {
  const stack = useDialogStackInternal();
  return {
    showDialog: <T extends Component>(options: ModalOptions<T>) =>
      stack.openDialog('dialog', options),
    showAlert: (options: AlertOptions) => stack.openAlert(options),
    destroyAll: () => stack.destroyAll(),
  };
}
