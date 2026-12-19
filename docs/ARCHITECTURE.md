# Kiến trúc — droppii-wasm-client-sdk

Wrapper TypeScript/WASM của OpenIM cho trình duyệt.

## Trách nhiệm và luồng xử lý

API TypeScript trao đổi với Go WASM; storage dựa vào sql.js/IndexedDB và callback được chuyển lại cho ứng dụng host. Repo được fork từ OpenIM SDK web; logic nghiệp vụ và mô hình dữ liệu cục bộ đi theo `droppii/openimsdk-core` (trunk `main`), không theo upstream OpenIM.

Package không chứa `openIM.wasm`. Binary này được build ở Go core và host tự phục vụ theo URL truyền vào `getSDK({ coreWasmPath })`; package chỉ mang `sql-wasm.wasm` và `wasm_exec.js` trong [assets](../assets). Vì vậy binary chạy trên môi trường và bản JS consumer đang dùng có thể lệch nhau: khi core thêm cột DB, mọi web consumer phải lên bản JS có cột đó trước khi binary mới được triển khai cho môi trường tương ứng.

Giữ bộ WASM, wasm_exec và protocol tương thích. Kiểm tra tải asset, nhiều tab, reconnect, migration dữ liệu cục bộ và browser support. Không sửa bundle sinh ra để thay mã nguồn; thay public API phải kiểm tra Chat SDK.

### Chuỗi phát hành web

`droppii/openimsdk-core` → `openIM.wasm` → `@droppii-org/wasm-client-sdk` (repo này) → `@droppii-org/chat-sdk` (`droppii/chat`, `packages/chat-sdk`) → ứng dụng host: web desk CRM, Biz web (`b2b-client`), Mall web (`web-mall`), PDP Portal và OBEFE (`dashboards`).

- Thay đổi của lõi được chuyển sang wrapper bằng tay, theo dõi trong [.core-sync-state.json](../.core-sync-state.json) (commit lõi đã đồng bộ, PR đã port và đã bỏ qua).
- `chat-sdk` pin đúng một phiên bản wrapper; các ứng dụng host nâng `chat-sdk` bằng pull request riêng nên có thể ở các phiên bản khác nhau.
- Thay đổi giao thức (loại tin, trường hội thoại, callback) thường phải đi cùng lúc ở `openim-server`, lõi, wrapper và `chat-sdk`; chưa có bảng tương thích phiên bản giữa các tầng.

### Hợp đồng dữ liệu với các tầng khác

Một tính năng chat chạy qua `openim-server`, lõi, wrapper/`chat-sdk` và `chat-service`; mỗi tầng có test riêng nhưng lỗi do hai tầng hiểu khác nhau cùng một giá trị chỉ lộ khi chạy thật. Khi port một tính năng, ghi rõ trong pull request ba điều: danh sách rỗng, `null` và trường vắng mang nghĩa gì; lệnh lưu ghi đè hay áp phần thay đổi; lỗi trả về ở dạng nào. Lỗi của API OpenIM gọi qua lõi về tới client là HTTP 200 với lỗi trong body, và SDK ném `{errCode, errMsg}`: giao diện chọn câu thông báo theo `errCode`, `errMsg` không phải câu cho người dùng. Lỗi của webhook trước (before) mà OpenIM gọi sang `chat-service` cũng về client ở dạng này.

## Điểm bắt đầu trong mã

| Loại thay đổi | Đường dẫn | Phụ thuộc cần xét |
| --- | --- | --- |
| Public API, `getSDK` và method gọi Go | [src/sdk/index.ts](../src/sdk/index.ts), [src/index.ts](../src/index.ts) | Chữ ký export của Go core; consumer `packages/chat-sdk` |
| Kiểu dữ liệu, enum, sự kiện | [src/types](../src/types), [src/constant](../src/constant) | Struct và hằng số của Go core |
| Bảng SQL cục bộ và migration | [src/sqls](../src/sqls), [src/api/database](../src/api/database) | `model_struct` của Go core; dữ liệu IndexedDB đã có trên trình duyệt |
| Worker và kết nối DB | [src/api/worker.ts](../src/api/worker.ts), [src/api/index.ts](../src/api/index.ts) | Bundle `lib/worker.js` trong [rollup.config.js](../rollup.config.js) |
| Đồng bộ với Go core | [.claude/skills/droppii-wasm-core-sync](../.claude/skills/droppii-wasm-core-sync/SKILL.md), [.core-sync-state.json](../.core-sync-state.json), [SYNC-CHANGELOG.md](../SYNC-CHANGELOG.md) | Lịch sử PR core đã port hoặc bỏ qua |

## Phát hành

[publish.yml](../.github/workflows/publish.yml) publish lên npm rồi mở PR nâng dependency ở `packages/chat-sdk` của `droppii/chat` (xem mục Delivery của [CLAUDE.md](../CLAUDE.md)); PR đó chưa tự chạy type-check/build phía chat, người review phải chạy. Phiên bản đang phục vụ xác định từ bản npm và binary `openIM.wasm` đang được host, không chỉ từ default branch.

Thay đổi SQL hoặc tham số gọi Go cần tái hiện bằng sql.js/squel hoặc kiểm trên consumer, rồi ghi cách kiểm vào PR và `SYNC-CHANGELOG.md`.
