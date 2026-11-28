# 📱 Mobile Playwright + TypeScript Consumer Template

> Bộ khung mẫu khởi tạo dự án kiểm thử tự động ứng dụng Mobile (Android & iOS) trên nền Playwright Test + Mobilewright, tích hợp sẵn thư viện hạ tầng `@ots/playwright-mobile-ts`.

---

## 1. Phân Biệt Trách Nhiệm

| Thành phần | Trách nhiệm |
| :--- | :--- |
| **`@ots/playwright-mobile-ts`** | Hạ tầng dùng chung: `BaseScreen`, `BaseMobileComponent`, locator động & xuyên nền tảng (`dynamicLocator`, `platformLocator`), thao tác & cử chỉ an toàn theo khung, quản lý vòng đời/reset app, che dữ liệu nhạy cảm `<redacted>`, validate cấu hình fail-fast |
| **`template-consumer-mobile-typescript`** | Bộ khung khởi tạo rỗng: cấu trúc thư mục theo `portal/module`, cấu hình `config` / `config-local`, `fixtures.ts` và bài mẫu placeholder |
| **Dự án sản phẩm thật** | Sở hữu `screens/`, `components/`, `tests/`, `bundleId`, đường dẫn `.apk`/`.ipa`, UDID thiết bị và tài khoản kiểm thử |

---

## 2. Cấu Trúc Thư Mục Consumer

Tuân thủ [Consumer Source Layout](../docs/CONSUMER_SOURCE_LAYOUT.md), đồng bộ mô hình sở hữu `portal/module` với Web TypeScript và Appium Java:

```text
template-consumer-mobile-typescript/
├── screens/<portal>/<module>/                # Screen Objects kế thừa BaseScreen
├── components/<portal>/<module>/             # Vùng UI dùng lại kế thừa BaseMobileComponent
├── tests/<portal>/<module>/*.spec.ts         # Kịch bản kiểm thử theo module
├── workflows/<workflow>/*.spec.ts            # Hành trình đi qua nhiều module
├── fixtures.ts                               # Mở rộng test/expect từ @ots/playwright-mobile-ts
├── mobilewright.config.ts                    # Cấu hình runner qua defineMobileConfig
├── config                                    # Cấu hình mặc định an toàn (commit vào Git)
├── config-local.example                      # Mẫu cấu hình máy cá nhân / lab
└── package.json / tsconfig.json
```

---

## 3. Thiết Lập Môi Trường (`config` vs `config-local`)

1. Sao chép file cấu hình cá nhân (đã được `.gitignore` loại trừ khỏi Git):
   ```bash
   cp config-local.example config-local
   ```
2. Điền thông tin thiết bị và bản cài đặt trên máy cá nhân:
   ```properties
   MOBILE_PLATFORM=android
   MOBILE_BUNDLE_ID=com.yourcompany.app
   MOBILE_DEVICE_ID=emulator-5554
   MOBILE_APP_PATH=/absolute/path/to/app.apk
   TEST_USERNAME=REPLACE_ME
   TEST_PASSWORD=REPLACE_ME
   ```
3. Với thiết bị cắm tại máy lab từ xa qua SSH tunnel:
   ```properties
   MOBILE_REMOTE_SERVER_URL=localhost:12100
   ```

---

## 4. Lệnh Thực Thi

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run typecheck` | Kiểm tra kiểu dữ liệu TypeScript |
| `npm run lint` | Kiểm tra ràng buộc kiến trúc ESLint (chặn quên `await`, chặn selector inline, ép đi qua `fixtures.ts`) |
| `npm test` | Chạy bộ kiểm thử mobile theo `MOBILE_PLATFORM` hiện hành |
| `npm run test:android` | Chạy bộ kiểm thử trên Android |
| `npm run test:ios` | Chạy bộ kiểm thử trên iOS |
| `npm run report` | Mở báo cáo HTML của Mobilewright |
