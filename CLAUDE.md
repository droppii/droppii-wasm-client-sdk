# droppii-wasm-client-sdk

Wrapper TypeScript của OpenIM cho trình duyệt, phát hành lên npm là `@droppii-org/wasm-client-sdk`. Gói nạp lõi Go đã build thành `openIM.wasm` (từ `droppii/openimsdk-core`), lưu dữ liệu cục bộ bằng sql.js trên IndexedDB trong Web Worker và chuyển callback của lõi về ứng dụng. Consumer trực tiếp là `packages/chat-sdk` trong `droppii/chat` (livechat trên web desk CRM, Biz web, Mall web, PDP Portal, OBEFE).

## Lệnh

npm với `package-lock.json`; repo không có `.nvmrc`, job publish dùng Node 20.

| Việc | Lệnh |
| --- | --- |
| Cài dependency | `npm ci` |
| Type-check | `npm run typecheck` |
| Lint | `npm run lint` (chạy `eslint --fix`, sửa file: xem diff sau khi chạy) |
| Build `lib/` | `npm run build` |
| Unit test | `npm test` (Jest; test đặt ở `test/` theo cấu trúc `src/`, hàm DB chạy với sql.js thật trong bộ nhớ qua `test/support/database.ts`) |
| Test script của skill đồng bộ | `python3 -m unittest discover -s .claude/skills/droppii-wasm-core-sync/scripts/tests` |

Repo không có workflow CI trên pull request; không có lệnh chạy local vì gói chỉ chạy trong ứng dụng host.

## Layout

| Đường dẫn | Nội dung |
| --- | --- |
| `src/sdk/index.ts`, `src/index.ts` | Public API, `getSDK({ coreWasmPath })` và các method gọi sang Go |
| `src/types/`, `src/constant/` | Kiểu dữ liệu, enum, event; phải khớp struct và hằng của lõi Go |
| `src/sqls/` | Câu lệnh create-table của từng bảng cục bộ |
| `src/api/database/` | Hàm đọc/ghi từng bảng mà lõi Go gọi; `alter.ts` giữ migration thêm cột |
| `src/api/worker.ts`, `src/api/index.ts` | Web Worker và kết nối DB; bundle thành `lib/worker.js` theo `rollup.config.js` |
| `assets/` | `sql-wasm.wasm`, `wasm_exec.js` đi kèm gói (không có `openIM.wasm`) |
| `.core-sync-state.json`, `SYNC-CHANGELOG.md` | Trạng thái và nhật ký đồng bộ với lõi Go |

## Quy ước và bẫy

- Gói không chứa `openIM.wasm`: host tự phục vụ binary theo URL truyền vào `coreWasmPath`. Binary trên môi trường và bản JS của consumer vì vậy có thể lệch nhau.
- Khi lõi Go thêm cột DB vào model, thêm cột vào create-table trong `src/sqls/` VÀ một hàm `alter*` mới trong `src/api/database/alter.ts`. Thiếu `alter*` thì trình duyệt đã có dữ liệu cũ lỗi ở mọi lần ghi qua sql.js.
- Go ghi slice nil thành `"null"`: hàm trong `src/api/database/` nhận danh sách dạng chuỗi JSON phải đọc bằng `parseList` (`src/utils/value.ts`).
- Suy chữ ký method và field từ diff Go thực tế, không đoán theo tên nhánh hay tên hàm. Đồng bộ từ lõi dùng skill `droppii-wasm-core-sync`; cập nhật `.core-sync-state.json` và `SYNC-CHANGELOG.md` trong cùng pull request.
- Không sửa `lib/` (bundle sinh ra) thay cho mã nguồn. Đổi public API phải kiểm ở `packages/chat-sdk` của `droppii/chat`.
- Thay đổi SQL cần test ở `test/api/database/`. Lớp IndexedDB và tham số gọi Go chưa có test tự động: kiểm trên consumer, ghi cách kiểm vào pull request và `SYNC-CHANGELOG.md`.

## Vùng không tự ý sửa và cách kiểm trước khi merge

- `version` trong `package.json`: đổi trên `main` là phát hành (xem Delivery). Không chạy `npm publish` từ máy local.
- `assets/wasm_exec.js`, `assets/sql-wasm.wasm`: phải tương thích với bản Go và sql.js đang dùng; không thay riêng lẻ.
- Trước khi merge: `npm run typecheck`, `npm run build`; với thay đổi bảng cục bộ, kiểm cả trình duyệt còn dữ liệu IndexedDB cũ, nhiều tab và reconnect. Ghi lệnh đã chạy và phạm vi đã kiểm vào pull request.

## Delivery

Trunk là `main`. Workflow `publish.yml` chạy khi push `main` có đổi `package.json`: nếu `version` khác bản trên npm thì build, publish, chờ registry phục vụ bản mới, rồi mở pull request ở `droppii/chat` nâng dependency của `packages/chat-sdk`. Thay đổi tới người dùng khi `chat-sdk` publish và từng ứng dụng host nâng `chat-sdk`, đi theo đường delivery của ứng dụng đó.

## Standards

Handbook là nguồn của mọi quy tắc; file này không nhắc lại quy tắc.

- [coding](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/coding.md)
- [dependencies](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/dependencies.md)
- [testing](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/testing.md)
- [delivery](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/delivery.md)
- [data-protection](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/data-protection.md)
- [documentation](https://github.com/droppii/engineering-knowledge/blob/main/handbook/standards/rules/documentation.md)

## Tài liệu

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): điểm bắt đầu trong mã, chuỗi phát hành web, hợp đồng dữ liệu với các tầng chat khác
- [SYNC-CHANGELOG.md](SYNC-CHANGELOG.md): từng lần đồng bộ từ lõi Go
