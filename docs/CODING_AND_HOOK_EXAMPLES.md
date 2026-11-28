# Sổ Tay Quy Chuẩn & Ràng Buộc (Kèm Ví Dụ Đúng / Sai)

Tài liệu này giải thích **tất cả các ràng buộc tự động** (Git Hooks, ESLint, `check_hygiene.py`, Fail-Fast Config) đang bảo vệ hệ thống framework, kèm ví dụ **❌ SAI (bị chặn)** và **✅ ĐÚNG (được phép)** để mọi thành viên và AI nhìn vào là làm đúng ngay.

---

## 1. Kích hoạt Git Hook sau khi clone repo (1 lệnh duy nhất)

```bash
git config core.hooksPath .githooks
```

Sau khi chạy lệnh này, mọi lần `git commit` sẽ tự động chạy:
1. `.githooks/pre-commit` → gọi `scripts/check_hygiene.py`
2. `.githooks/commit-msg` → kiểm tra chuẩn **Conventional Commits**

---

## 2. Chuẩn Commit Message (`.githooks/commit-msg`)

Mọi commit bắt buộc viết bằng **Tiếng Anh** theo cấu trúc:
`<type>(<scope tuỳ chọn>): <mô tả ngắn gọn <= 72 ký tự, không dấu chấm cuối câu>`

- **Type hợp lệ:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`

```text
❌ SAI:
  "them chuc nang login"                         # thiếu type, viết tiếng Việt không dấu
  "feat(mobile): thêm khoá màn hình"             # có dấu tiếng Việt
  "Update config."                               # không đúng type, có dấu chấm cuối

✅ ĐÚNG:
  "feat(mobile): add safe screen lock teardown"
  "fix(config): enforce CLI env precedence over config-local"
  "docs(rules): add coding and hook examples"
```

---

## 3. Ngôn ngữ Code vs Comment ("Why, not What")

- **Code thực thi** (tên class, hàm, biến, locator logic, log, `throw new Error(...)`): **100% Tiếng Anh**.
- **JSDoc/Javadoc & comment giải thích**: **Tiếng Việt**, giải thích **TẠI SAO (Why)** (bẫy OS, luồng nghiệp vụ, bảo mật), không lặp lại tên hàm.

```typescript
// ❌ SAI: tiếng Việt lọt vào code/exception (bị check_hygiene.py chặn [vietnamese-in-code])
throw new Error('Không tìm thấy nút đăng nhập');
console.log('Đang bấm nút lưu');

// ❌ SAI: comment vô nghĩa chỉ lặp lại tên hàm
/** Tap vào nút lưu */
async tapSave() { ... }

// ✅ ĐÚNG: code/lỗi tiếng Anh, comment tiếng Việt giải thích cơ chế & lý do
/**
 * Chạm nút lưu kèm `within` để tự cuộn nếu nút bị bàn phím ảo hoặc thanh tab che khuất trên iOS.
 */
async tapSave(): Promise<void> {
  await this.tap(this.saveButton, { within: this.formScrollArea });
}
```

---

## 4. Không Hardcode & Thứ tự nạp cấu hình (`requireEnv`, `loadEnvFiles`)

Thứ tự ưu tiên luôn là: **Biến CLI / CI (`process.env`) → `config-local` (gitignore) → `config` (placeholder)**.

```typescript
// ❌ SAI: fallback ngầm sang URL thật — quên set env ở UAT sẽ âm thầm bắn nhầm sang Dev!
const baseUrl = process.env.BASE_URL || 'https://dev-internal.example';

// ❌ SAI: dùng dotenv override: true làm config-local đè mất lệnh `npm run test:ios` từ CLI
dotenv.config({ path: 'config' });
dotenv.config({ path: 'config-local', override: true });

// ✅ ĐÚNG: nạp từ cao xuống thấp không ghi đè CLI, và fail-fast nếu thiếu hoặc còn placeholder
import { loadEnvFiles, requireEnv } from '@ots/playwright-core-ts';

loadEnvFiles(['config-local', 'config']);
const baseUrl = requireEnv('BASE_URL');
```

---

## 5. Ranh giới Spec ↔ Page/Screen (ESLint AST Guardrails)

File test (`tests/**/*.spec.ts`, `workflows/**/*.spec.ts`) chỉ mô tả kịch bản và assertion, tuyệt đối không tự import runner gốc hoặc viết selector trực tiếp.

```typescript
// ❌ SAI: import thẳng từ @playwright/test / @mobilewright/test (bị ESLint no-restricted-imports chặn)
import { test, expect } from '@playwright/test';

// ❌ SAI: viết selector thô trong spec (bị ESLint no-restricted-syntax chặn cả page.locator lẫn this.page.locator)
test('logs in', async ({ page, samplePage }) => {
  await page.getByTestId('email').fill('qa@example.test');
  await samplePage.page.locator('#submit').click();
});

// ✅ ĐÚNG: import từ fixtures.ts của dự án và gọi method có ngữ nghĩa của Page/Screen Object
import { test, expect } from '../../../fixtures.js';

test('submits login form', async ({ loginScreen }) => {
  await loginScreen.waitUntilLoaded();
  await loginScreen.submitCredentials('qa@example.test', 'S3cret!Pass');
  await expect(loginScreen.homeTitle).toBeVisible();
});
```

---

## 6. Chống Xanh Giả & Chống Flaky (ESLint Playwright Rules)

```typescript
// ❌ SAI: quên `await` -> test kết thúc xanh giả trước khi assertion chạy (chặn bởi no-floating-promises)
expect(loginPage.heading).toBeVisible();

// ❌ SAI: bọc assertion trong `if (isVisible())` -> element biến mất thì test vẫn pass (chặn bởi no-conditional-expect)
if (await page.errorBanner.isVisible()) {
  await expect(page.errorBanner).toHaveText('Invalid');
}

// ❌ SAI: sleep cứng gây chậm và flaky (chặn bởi playwright/no-wait-for-timeout)
await page.waitForTimeout(3000);

// ✅ ĐÚNG: luôn await assertion web-first có auto-retry
await expect(loginPage.heading).toBeVisible();
```

---

## 7. Bảo mật Evidence & An toàn Thiết bị Mobile

```typescript
// ❌ SAI: dùng `this.fill(...)` cho mật khẩu -> lộ giá trị mật khẩu trong HTML report
await this.fill(this.passwordField, secret);

// ❌ SAI: chạy song song nhiều thao tác trên CÙNG một điện thoại (agent từ chối / race condition)
await Promise.all([this.fill(this.userField, 'qa'), this.tap(this.submitBtn)]);

// ✅ ĐÚNG: dùng `fillSensitive` (report chỉ ghi locator.fill("<redacted>")) và thực thi tuần tự
await this.fill(this.userField, account, { verify: true });
await this.fillSensitive(this.passwordField, secret);
await this.tap(this.submitBtn);
```

---

## 8. Kiểm tra Hygiene & Đồng bộ Rule (`scripts/check_hygiene.py`)

- Khi sửa file rule gốc trong `.agents/rules/*.md`, chạy 1 lệnh để đồng bộ toàn bộ subproject & consumer templates:
  ```bash
  python3 scripts/check_hygiene.py --sync-rules
  ```
- Chạy kiểm tra thủ công toàn bộ ràng buộc trước khi đẩy code:
  ```bash
  python3 scripts/check_hygiene.py
  ```
