# Web API client

`openapi-typescript` generates the types from the backend's OpenAPI 3.1 schema. `openapi-fetch` uses those types with native Fetch, so no Axios or ofetch layer is needed.

## Development

From the repository root, use `dev` to start Vite with the checked-in types. It does not fetch the schema. Open `http://localhost:5173`:

```sh
bun run --cwd apps/web dev
```

- `VITE_API_BASE_URL` is the browser client's base URL (default: `/api`). To bypass the proxy in development, set it to `http://localhost:3000`. The API must allow the frontend origin with credentialed CORS.
- `VITE_API_PROXY_TARGET` is the Vite dev proxy's upstream (default: `http://localhost:3000`).

Set these in `apps/web/.env.local` or the shell as needed. `VITE_*` values are public; never put secrets in them. The dev proxy strips `/api` before forwarding, and rewrites the refresh cookie's `Path=/v1/auth` to `Path=/api/v1/auth`. TLS verification stays enabled.

In production, configure the same `/api` routing and cookie-path rewrite on your reverse proxy if you use the default base URL. If you instead use an absolute cross-origin API URL, the backend must allow the web origin with credentialed CORS, and the frontend and backend must still be same-site for the refresh cookie (`SameSite=Strict`).

Vue Router uses HTML5 history. Serve the built `index.html` for direct app-route requests such as `/login`; do not apply this fallback to `/api` or static asset requests.

## Global dialogs

`DialogProvider` is mounted once in `App.vue`. Call `useDialog()` in component setup to share its dialog state through VueUse's `createSharedComposable`; no plugin registration is needed. Dialog contents are rendered under the root app, so app-level plugins, router and provides work; providers local to the caller are not inherited. The shared state is intended for this client-side app and is shared across Vue instances; VueUse does not share it during SSR.

```ts
import EditProfile from '@/components/EditProfile.vue';
import { useDialog } from '@/composables/useDialog';

const { showDialog, destroyAll } = useDialog();
const handle = showDialog({
  component: EditProfile,
  title: 'Edit profile', // required accessible name, visually hidden
  width: 600, // pixels; a CSS width such as '40rem' is also accepted
  props: { userId: '123', onSaved: (id: string) => console.log(id) },
  onClose: () => console.log('closed'),
});
handle.close(); // idempotent, closes this dialog only
// destroyAll() closes all current dialogs and alerts, top first.
```

`props` is type-checked against the component's declared props and emitted-event listeners; omit it when there are no required props. Inside the content, use the existing `<DialogClose as-child>` around a button to close its own dialog, or pass a callback/listener as a prop. The host supplies the accessible title and close button, Escape/outside dismissal and focus handling. Dialogs stack in opening order, and widths are capped to the viewport. `onClose` runs once for every dismissal, including `destroyAll`; callbacks may open new dialogs, which are not part of that `destroyAll` operation. All snapshot callbacks run even if one throws, then the first error is rethrown.

Closing a non-top dialog leaves focus alone and passes its return target to the next dialog in the stack. Closing the top dialog restores its target on the next Vue tick, provided the stack has not changed and the target remains connected; `destroyAll` similarly restores the bottom dialog's target. A callback that opens or closes another dialog cancels stale pending restoration. On provider unmount, the service is permanently disposed: existing dialogs are closed top first, all callbacks are attempted, and attempts to open new dialogs throw. Mount the provider once for the lifetime of the app; the shared state is released when its last subscribed scope is disposed.

For a browser smoke test, temporarily call `showDialog` from a button with a content component that opens another dialog, then check keyboard focus, Escape and outside-click dismissal of the top dialog, focus restoration, small-screen width, and `destroyAll`; remove the temporary test UI afterwards.

## Global alert dialogs

`AlertDialogProvider` is mounted in `App.vue`. `showAlert` renders built-in Reka alert-dialog buttons; no content component is required.

```ts
const { showAlert } = useDialog();
const handle = showAlert({
  type: 'confirm',
  title: 'Xóa mục này?',
  description: 'Không thể hoàn tác thao tác này.',
  confirmLabel: 'Xóa', // defaults to Xác nhận
  cancelLabel: 'Hủy', // default
  width: 480, // pixels or CSS width, default 384px
  onConfirm: () => console.log('confirmed'),
  onCancel: () => console.log('cancelled'),
  onClose: () => console.log('closed'),
});
showAlert({ type: 'info', title: 'Thông tin', description: 'Đã lưu.', closeLabel: 'Đóng' });
showAlert({
  type: 'error',
  title: 'Lỗi',
  description: 'Không thể lưu.',
  onClose: () => console.log('closed'),
});
```

Confirm has two buttons; info and error have one close button (destructive for error). The cancel or close button receives initial focus. Outside interaction cannot dismiss alerts; Escape cancels a confirmation or closes info/error. `onConfirm` runs only for confirmation, `onCancel` only for the cancel button or Escape, and `onClose` runs once after either callback on every closure. `handle.close()`, `destroyAll()`, and provider disposal invoke only `onClose`, not `onCancel` or `onConfirm`. Closures are idempotent, and `onClose` still runs if the action callback throws.

Alert and ordinary dialogs share opening order, z-index and focus restoration; `destroyAll` closes both kinds in top-first order. Callback-opened dialogs are not included in the current `destroyAll` snapshot. On unmount each provider closes its own entries and rejects subsequent opens.

## Update the types

The backend serves `/openapi.json` only in development. Regenerate after API contract changes and commit `src/lib/api/schema.d.ts` as generated; install, type-check, and build do not fetch the schema.

```sh
bun run --cwd apps/web api:generate http://localhost:3000/openapi.json
```

You can substitute a trusted local JSON or YAML schema file (use an absolute path when running from the repository root). Append `--check` to verify the checked-in output without replacing it.

## Make requests

```ts
import { api, publicApi } from '@/lib/api';

const health = await publicApi.GET('/');
const profile = await api.GET('/v1/auth/me');
```

- Use `publicApi` for public endpoints: it never adds a bearer or renews a session.
- Use `api` for authenticated endpoints: it attaches the in-memory bearer only for the configured API origin. Keep the default transport for authenticated calls; a per-call `fetch` override replaces it.
- Both clients use `credentials: 'include'`. The browser manages the HttpOnly refresh cookie; the access token is lost on reload and is never written to browser storage.

Vue Router waits for one session restore on startup. The login form and logout button use `session.login()` and `session.logout()`, which exchange credentials or the refresh cookie without a bearer. A protected response with status 401 can trigger one shared refresh and one retry of the original request. A 401 from the refresh endpoint clears the in-memory session and sends users on protected routes to `/login`. A transient refresh failure rejects the request without signing the user out. Other HTTP statuses and failed network requests aren't retried, and failed logout does not claim the cookie was cleared.

Check `response.ok` or `response.status` on openapi-fetch's `{ data, error, response }`: some non-2xx responses are missing from the OpenAPI contract. Handle rejected promises (e.g. network, decoding, or transient refresh errors) separately.

Run the frontend session tests from the repository root:

```sh
bun test apps/web/tests/session.test.ts
```
