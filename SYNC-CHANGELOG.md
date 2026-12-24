# Nhật ký đồng bộ Core → JS SDK

## CHAT — Cờ `installed` và danh sách `"null"` ở local DB (0.9.3)

Không port từ Core; sửa phía JS wrapper. Không đổi `.core-sync-state.json`.

- `local_app_sdk_version` có cột `installed`; local DB cũ được thêm cột ở `alter093`, giữ nguyên dữ liệu.
- `setAppSDKVersion` ghi như Core native làm với gorm: chỉ field khác giá trị rỗng (`""`, `false`) mới ghi đè, bảng luôn còn một dòng. `getAppSDKVersion` trả `installed` kiểu boolean.
- Hàm nhận danh sách dạng chuỗi JSON coi `"null"` (slice nil của Go) như `"[]"`. Danh sách rỗng không còn gây lỗi SQL ở các hàm `batchInsert*` và `getStrangerInfo`.
- `markConversationAllMessageAsRead`, `searchAllMessageByContentType`: Core truyền login user ID và một content type, không phải danh sách; với `"null"` và `"[]"` thì không đổi dòng nào và trả kết quả rỗng.

Kiểm chứng: `npm test` chạy các hàm trên với sql.js thật trong bộ nhớ (`test/api/database/`); chưa kiểm trên trình duyệt với IndexedDB.


## DOC-39 — Tin phiên team realtime (0.9.1)

Core chưa merge vào dev (gói openimsdk-core của DOC-39, commit `4b50fe7cbd95`). Audit core-sync kế tiếp sẽ ghi vào `.core-sync-state.json` sau khi core merge. Cần `openIM.wasm` build từ Core có `OnRecvTeamSessionMessage`.

Đã port:
- Event `OnRecvTeamSessionMessage` (`CbEvents`): payload là chuỗi JSON `{key, data}` (kiểu `TeamSessionMessage`); `data` vẫn là chuỗi JSON, consumer `JSON.parse` một lần. Core không ghi DB, không tạo hội thoại, không tính chưa đọc.
- Không có method hay cột DB mới.


## DOC-33 — Reaction tin nhắn (0.9.0)

Core chưa merge vào dev. Audit core-sync kế tiếp sẽ ghi vào `.core-sync-state.json` sau khi core merge. Cần `openIM.wasm` build từ Core có reaction (gói openimsdk-core của DOC-33).

Đã port:
- `toggleMessageReaction({conversationID, clientMsgID, emoji})` → `window.toggleMessageReaction(operationID, conversationID, clientMsgID, emoji)`, trả `MessageReactions` (`{clientMsgID, reactions}`) đã parse.
- `getMessagesReactions({conversationID, clientMsgIDs})` → `window.getMessagesReactions(operationID, conversationID, clientMsgIDsJSON)`; mảng id được `JSON.stringify` vì Go nhận chuỗi JSON. Trả `{items: MessageReactions[]}`.
- Event `OnRecvMessageReactionChanged` (`CbEvents`, payload `MessageReactions`: `reactions` là mảng JSON, không bọc thêm).
- Kiểu `ReactionUser`, `MessageReaction` (`emoji`, `count`, `users`, `firstAddedAt`). Không thêm cột DB.


## DOC-3 — editMessage (0.8.2)

Core đã merge vào `dev` (#90, `296ed119`). Audit core-sync kế tiếp sẽ ghi vào `.core-sync-state.json`. `editMessage` chỉ chạy được khi `openIM.wasm` được build từ Core có #90.

Đã port:
- `editMessage({conversationID, clientMsgID, content})` → `window.editMessage(operationID, conversationID, clientMsgID, content)`, trả `MessageItem` đã cập nhật.
- Event `OnRecvMessageEdited` (`CbEvents`, payload `MessageItem`).
- `MessageItem.isEdited`, `MessageItem.editTime`, `AttachedInfoElem.editTime` (tuỳ chọn). Không thêm cột DB: `editTime` nằm trong `attachedInfo`.

## DOC-20 — Báo lỗi rõ khi tải `openIM.wasm` thất bại (0.8.1)

Không port từ Core; sửa phía JS wrapper. Không đổi `.core-sync-state.json`.

- `initializeWasm` ném lỗi `WASM_INIT_FAILED` thay vì trả `null` khi URL rỗng hoặc fetch/instantiate/`go.run` lỗi, không đặt `initialized`. Khi `instantiateStreaming` lỗi (ví dụ sai MIME) thì thử lại bằng `arrayBuffer()`.
- `login()` và `_invoker` reject `WsResponse` có `errMsg: 'WASM_NOT_INITIALIZED'` khi Go chưa chạy, thay cho `TypeError`.
- `getSDK()` coi `coreWasmPath` rỗng là `/openIM.wasm` và tạo lại instance sau khi khởi tạo thất bại.

## Sync 2026-11-11 — Core dev đến PR#88 (`7fbf8792`)

Core `dev` tiến từ PR#83 (`f1548e41`) lên PR#88 (`7fbf8792`) — 3 PR mới (#85, #86, #88; #84 và #87 không có trên `dev`).

Không port PR nào. Không PR nào đụng `wasm/`, không thêm hay đổi hàm mà wasm export, không đổi struct đi qua ranh giới wasm. PR#88 là squash commit chứ không phải merge commit, nên `scripts/audit_core_prs.py` (lọc `--merges`) không liệt kê; đã tìm thấy qua `git log --first-parent`.

Bỏ qua (không cần hành động):
- #85 (feat/sdk-network-log-debug): thêm log mạng HTTP/WS để debug, gồm `SetNetworkLogListener`/`SetNetworkLogEnabled`, callback `OnNetworkLogListener` và field `IMConfig.networkLogEnabled`. Các hàm này chỉ có cho mobile, `wasm/cmd/main.go` không đăng ký nên web không có chỗ nhận log. Config `initSDK` của JS không gửi field này và Go mặc định là tắt.
- #86 (feat/dp-31177): thêm báo cáo crash (`pkg/crash`, `SetCrashReportListener`/`EnableCrashReport`/`DebugTriggerCrash`, chỉ có cho mobile) và `defer exportGuard` chặn panic ở mọi hàm export. Không đổi tham số hay kiểu trả về của hàm nào wasm gọi tới (`GetLoginStatus` chỉ đặt tên cho giá trị trả về).
- #88 (fix(msg): never send a video message with a local media URL): nếu sau khi upload mà URL video hoặc ảnh snapshot vẫn là `blob:`/`data:`, `sendMessage` báo lỗi `video message still has a local media URL` thay vì gửi tin có link không mở được. Chỉ là logic nội bộ.

**Hành vi web sẽ đổi khi `openIM.wasm` host phục vụ được build từ Core có PR#86/#88** (không cần sửa code JS):
- `sendMessage` gọi khi login chưa xong giờ lỗi `ResourceLoadNotCompleteError`. Trước đây `messageCall_` truyền tên hàm rỗng nên bỏ qua bước kiểm tra login.
- Panic trong Core trả về callback với mã `SdkInternalError` thay vì làm sập wasm; `setXxxListener(null)` không làm gì.
- Gửi video upload lỗi sẽ thất bại thay vì gửi đi tin có URL `blob:`/`data:`.

Kiểm chứng: `GOOS=js GOARCH=wasm go build ./wasm/cmd` tại `7fbf8792` (go1.23.2) build thành công với `pkg/crash` mới.

Version package: không đổi (không có code JS nào thay đổi).

## Sync 2026-10-14 — Core dev đến PR#83 (`f1548e41`)

Core `dev` tiến từ PR#79 (`091d01b1`) lên PR#83 (`f1548e41`) — 4 PR mới (#80-83).

Đã port 1 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#83](https://github.com/droppii/openimsdk-core/pull/83) | feat/DROPPII-30837(pin-thread) | Thêm cột DB thật `LocalConversation.PinTime` (`pin_time`, JSON `pinTime`): thời điểm ghim thread. Conversation syncer, `UpdateConversationForSync` và fallback local của `SetConversation` đều ghi cột này. Danh sách conversation sắp xếp: thread ghim trước, trong nhóm ghim thì ghim mới nhất lên đầu (thread chưa có `pinTime` dùng thời gian tin nhắn/nháp cuối), sau đó tới thread thường theo hoạt động mới nhất | Cột `pin_time` trong create-table + migration `alter080`; `ORDER BY` của `getAllConversationList`/`getConversationListSplit` giống câu SQL native của Core; `unPinConversation` ghi `pin_time` giống Core (ghim lại giữ thời điểm cũ, ghim mới lấy `Date.now()`, bỏ ghim về 0); field `ConversationItem.pinTime` |

**Vì sao bắt buộc phải có cột:** syncer của Core luôn gửi `pin_time` trong map update, `UpdateConversationForSync` luôn gửi `pinTime`, thread đã ghim gửi `pinTime` trong batch insert. Khi bảng `local_conversations` chưa có cột, sql.js báo `no such column: pin_time` / `has no column named pin_time` (đã tái hiện bằng sql.js + squel trên code cũ), nên các lần ghi conversation đó đều lỗi `10001`. Đây là cùng kiểu lỗi với `last_open_time` ở bản 0.6.0.

**Lưu ý triển khai:** `openIM.wasm` trên staging (upload lúc 2026-10-14 10:04 +07) đã có PR#83. Web consumer còn dùng bản ≤ `0.7.1` sẽ lỗi các lần ghi trên cho tới khi lên bản này. Mọi web consumer phải lên bản này trước khi build lại `openIM.wasm` production có PR#83.

Bỏ qua (không cần hành động):
- #80 (fix/get-msg-list-event): lịch sử tin nhắn App giờ giữ cả tin custom có `extension` là `custom_message_event` (so sánh không phân biệt hoa thường), ngoài `Order`/`Product`. Chỉ đổi bộ lọc nội bộ.
- #81 (feat/DROPPII-30924(business-notification)): khi server gửi `detail` dạng object, `OnRecvCustomBusinessMessage` giờ nhận chuỗi JSON thô của object đó (trước đây Core unmarshal lỗi và bỏ notification). Callback vẫn nhận string, không đổi signature. Consumer nên `JSON.parse` `detail` cho cả 2 dạng.
- #82 (feat/move-config-time-to-server): khoảng thời gian không mở thread để ẩn chỉ báo tin chưa đọc của `getFirstUnreadMessage` giờ lấy từ server (`unreadIndicatorIdleSeconds`, mặc định 5 ngày nếu server không trả). Chỉ là logic nội bộ.

Version package: `0.7.1` → `0.8.0` (minor — thêm cột DB + field mới).

## Sync 2026-10-05 — Core dev đến PR#79 (`091d01b1`)

Core `dev` tiến từ PR#76 (`6d568b7b`) lên PR#79 (`091d01b1`) — 3 PR mới (#77-79).

Không port PR nào. Cả 3 PR chỉ đổi `internal/` và `pkg/common/`, không đụng `wasm/`, `open_im_sdk/`, `sdk_struct/`, `pkg/db/` hay `pkg/sdk_params_callback/`.

Bỏ qua (không cần hành động):
- #77 (fix/DROPPII-31052-unjoined-group-fresh-data): với group mà user chưa join, Core lấy max seq lịch sử từ server, và đọc lại thông tin group từ server trong `GetSpecifiedGroupsInfo`/`FetchGroupOrError` (file mới `internal/group/unjoined.go`). Chỉ là logic nội bộ trên các field `LocalGroup` đã port.
- #78 (fix/conversation-listener-nil-ctx-panic): truyền `ctx` vào mọi lời gọi `doUpdateConversation`, và mỗi command tự recover panic trong `DoListener`. Trước đây một panic làm dừng hẳn vòng xử lý conversation, nên `OnSyncServerFinish` không bao giờ bắn sau khi reload. Không có export mới; `common.RunCmdRecovered` là helper Go nội bộ.
- #79 (fix/history-skip-deleted-placeholders): `getAdvancedHistoryMessageList`/`Reverse` bỏ qua bản ghi rỗng server trả cho seq đã xoá (status ≥ `MsgStatusHasDeleted`, không có `clientMsgID`) và thông báo bot bị ẩn, rồi kéo tiếp các đoạn seq cho tới khi đủ `count` tin. Shape trả về `{messageList, isEnd}` giữ nguyên; consumer chỉ không còn nhận các tin `contentType 0` rỗng.

Version package: không đổi (không có code JS nào thay đổi).

## Fix 2026-10-04 — `batchInsertConversationList` lỗi `10001 "{}"`, conversation không vào DB local

Tài khoản CRM staging đăng nhập lần đầu: Core gọi `batchInsertConversationList` với ~300 conversation, cả batch trả về `{"errCode":10001,"errMsg":"{}"}`. Các conversation đó không được lưu local. Lần reload sau Core coi chúng là conversation mới.

**Nguyên nhân:** Core gửi batch bằng `wasm/indexdb/temp_struct.LocalConversation`, mọi field đều `omitempty`, nên mỗi dòng chỉ có các field khác zero (dòng `sn_…` chỉ có 4 field, dòng group có thêm `groupID`/`ex`/`faceURL`, vài dòng có `lastOpenTime`). `squel.setFieldsRows` bắt mọi dòng của 1 câu INSERT phải cùng bộ field, khác là throw `All fields in subsequent rows must match the fields in the first row`. `JSON.stringify(Error)` ra `{}` nên lỗi không có nội dung.

**Đã fix:** `batchInsertConversationList` chia dòng theo bộ field và chạy 1 câu `INSERT OR REPLACE` cho mỗi bộ. Field nào dòng không có thì cột nhận default của schema, giống hệt `insertConversation` từng dòng. Đã chạy lại batch 300 dòng thật bắt được trên staging bằng sql.js + squel: code cũ throw, code mới lưu đủ 300 dòng, kết quả giống hệt insert từng dòng, chạy lại lần 2 vẫn 300 dòng.

**Phạm vi:** chỉ `batchInsertConversationList`. Các batch insert khác dùng `setFieldsRows` (message, group member, unread message) nhận `model_struct` không `omitempty` từ Core nên các dòng luôn cùng bộ field.

Version package: `0.7.0` → `0.7.1` (patch).

## Sync 2026-10-02 — Core dev đến PR#76 (`6d568b7b`)

Core `dev` tiến từ PR#73 (`6ba238b6`) lên PR#76 (`6d568b7b`) — 3 PR mới (#74-76).

Đã port 1 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#75](https://github.com/droppii/openimsdk-core/pull/75) | feat/func-to-set-permission | Export mới `setGroupAdminPermissions(req)` và `setGroupMemberPermissions(req)` — bật/tắt permission cho toàn bộ admin / toàn bộ member thường của group trong 1 lần gọi. `req` là JSON `SetGroupRolePermissionsReq {groupID, enablePermissions, disablePermissions}`; Core báo lỗi nếu cả 2 list đều rỗng. Sau khi gọi API thành công, Core tự sync lại group + member. Thêm constant `NO_PERMISSION` | `setGroupAdminPermissions()`, `setGroupMemberPermissions()`, type `SetGroupRolePermissionsParams`, `window.setGroupAdminPermissions`, `window.setGroupMemberPermissions`, `GroupPermission.NoPermission` |

**Ý nghĩa `NO_PERMISSION`:** Core lưu giá trị này vào `permissions` khi member không có quyền nào. Còn list `permissions` rỗng nghĩa là dùng quyền mặc định theo role. Consumer cần phân biệt 2 trường hợp này khi hiển thị quyền.

Bổ sung thêm (không phải export mới, thêm cho tiện dùng):
- #76 (feat/DROPPII-30924(Handle-change-bot-type)): Core thêm 4 constant trong `pkg/constant` cho giá trị field `key` trong detail của `OnRecvCustomBusinessMessage`. Core chưa dùng các constant này, chỉ khai báo. JS SDK thêm enum `BusinessNotificationKey` (`SessionCreated`, `SessionClosed`, `SessionStateUpdated`, `BotUpdated`) để consumer so sánh `key` qua enum thay vì string.

Bỏ qua (không cần hành động):
- #74 (feat/DROPPII-30564(Unread-message-indicator), follow-up của #73): `getFirstUnreadMessage` giờ bỏ qua message có seq < `minSeq` của conversation; `markConversationMessageAsRead` khi `unreadCount == 0` sẽ kéo `hasReadSeq` lên `maxSeq` từ server thay vì return luôn. Chỉ đổi logic nội bộ, không đổi signature hay shape trả về.

Version package: `0.6.0` → `0.7.0` (minor — thêm method mới).

## Sync 2026-09-30 — Core dev đến PR#73 (`6ba238b6`)

Core `dev` tiến từ PR#72 (`c3779ee1`) lên PR#73 (`6ba238b6`) — 1 PR mới.

Đã port 1 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#73](https://github.com/droppii/openimsdk-core/pull/73) | feat/DROPPII-30564(Unread-message-indicator) | Export mới `getFirstUnreadMessage(conversationID)` (trả `{ message: MsgStruct \| null }`, ghi thời điểm mở thread lên server); field mới `LastOpenTime` trên `LocalConversation` (gorm column `last_open_time`, `wasm/indexdb/temp_struct` có `lastOpenTime,omitempty`) | `getFirstUnreadMessage()`, type `GetFirstUnreadMessageResult`, `window.getFirstUnreadMessage`, `ConversationItem.lastOpenTime`; cột `last_open_time` trong schema `local_conversations` + migration `alter060` |

**Vì sao phải thêm cột SQL (không chỉ type):** khác `peerType`/`members` (gorm `"-"`, không có cột), `LastOpenTime` là cột DB thật — Go ghi qua `UpdateColumnsConversation(..., {"last_open_time": ...})`, syncer conversation cũng so sánh/cập nhật field này. Thiếu cột thì mọi insert/update conversation có `lastOpenTime ≠ 0` fail `table local_conversations has no column named last_open_time` (đã tái hiện bằng sql.js + squel). Trường hợp này xảy ra ngay khi server có `LastOpenTime` cho user — sau lần gọi `getFirstUnreadMessage` đầu tiên từ bất kỳ client nào (web hoặc mobile).

Version package: `0.5.1` → `0.6.0` (minor — thêm method mới).

## Sync 2026-09-24 — Core dev đến PR#72 (`c3779ee1`)

Core `dev` tiến từ PR#67 (`a5c3d59f`) lên PR#72 (`c3779ee1`) — 5 PR mới (#68-72).

Không port PR nào — toàn bộ chỉ đổi `internal/`, không đụng `open_im_sdk/`, `wasm/`, `sdk_struct/`.

Bỏ qua (không cần hành động):
- #68 (feat/handle-sync-bot-data): thêm `fillBotFaceURL` (backfill avatar bot conversation từ field `Ex`/`FaceURL` đã port), thêm `LocalConversation.UnmarshalJSON` lenient-parse (Go giờ chấp nhận số dạng string hoặc number khi parse JSON — chỉ đổi cách Go đọc, không đổi shape Go trả về JS), panic-recovery cho `LongConnMgr`
- #69, #70 (feat/show-member-count-crm): file `bot.go` mới — helper nội bộ refresh member count cho bot group, chỉ dùng field `LocalGroup` đã port sẵn
- #71 (feat/get-seq-msg-user): tái dùng hàm nội bộ có sẵn, không export mới
- #72 (feat/typing-keepalive-2s): chỉnh timing constant cho typing indicator (10s → 2s), không export mới

Version package: không đổi (không có code JS nào thay đổi).

## Fix 2026-09-16 — Consumer báo lỗi `UNIQUE constraint failed: local_conversations.conversation_id` khi mount trang chat

Consumer (CRM) báo lỗi console ngay khi vào trang chat, chưa có action nào của user:
```
Error: UNIQUE constraint failed: local_conversations.conversation_id
```

**Nguyên nhân:** `batchInsertConversationList`/`insertConversation` (`src/sqls/localConversations.ts`) dùng `INSERT` thuần, không xử lý xung đột. Core (`internal/conversation_msg/sync.go`) lọc "cần sync" chỉ dựa vào so sánh seq in-memory, không query SQLite trước khi insert — nếu batch chứa `conversation_id` đã tồn tại local (persisted từ session trước, hoặc 2 lần sync chồng nhau lúc mount) thì insert fail ngay tại primary key `conversation_id`.

**Đã fix:** `batchInsertConversationList`/`insertConversation` đổi sang `INSERT OR REPLACE` (string-replace trên SQL do `squel` không hỗ trợ native SQLite REPLACE) — cùng pattern đã áp dụng cho `insertGroupMember`/`batchInsertGroupMember` ở fix 2026-08-11.

**Phạm vi:** chỉ sửa 2 hàm insert của `local_conversations` — các hàm `insert*()` khác trong `src/sqls/` dùng cùng pattern INSERT thuần nhưng chưa có báo lỗi cụ thể nào, giữ nguyên theo quyết định người dùng trước đó.

Version package: `0.5.0` → `0.5.1` (patch).

## Sync 2026-09-08 — Core dev đến PR#67 (`a5c3d59f`)

Core `dev` tiến từ PR#57 (`b7d6004c`) lên PR#67 (`a5c3d59f`) — 9 PR mới (#58-64, #66, #67; không có #65).

Đã port 1 tính năng (net effect PR#66+#67, cùng branch `feat/DROPPII-30745(tag-member-p2)` — PR#66 dùng shape `urlMsg *MsgStruct` ban đầu, PR#67 sửa lại thành `urls []string` trong cùng ngày):

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| #66, #67 | feat/DROPPII-30745(tag-member-p2) | Thêm param `urls []string` vào `CreateTextAtMessage`, `CreateQuoteMessage`, `CreateAdvancedQuoteMessage`; field `Urls` mới trong `AtTextElem`, `QuoteElem` | `urls?: string[]` trong `AtMsgParams`, `QuoteMsgParams`, `AdvancedQuoteMsgParams`; `urls?: string[]` trong `AtTextElem`, `QuoteElem` (entity) |

Bỏ qua (không cần hành động): #58, #59 (nội bộ `onConversationChanged` enrichment), #60 (nội bộ get-conversation-list-after-leave-group), #61 (nội bộ tag-member phase 1, không export), #62, #63, #64 (nội bộ conversation-list filter/sync) — toàn bộ chỉ thêm hàm helper unexported trên `Conversation`/`Group` struct, không có `js.Global().Set` export mới và không đổi `pkg/db/model_struct/`.

Version package: `0.4.0` → `0.5.0`.

## Fix 2026-08-11 (3) — Consumer báo crash `insertGroupMember` + thiếu `permissions` khi set member

Consumer báo lỗi khi cài package mới:
```
Error: UNIQUE constraint failed: local_group_members.group_id, local_group_members.user_id
```

**Nguyên nhân:** `insertGroupMember`/`batchInsertGroupMember` (`src/sqls/localGroupMembers.ts`) dùng `INSERT` thuần, không xử lý xung đột. Đối chiếu Core (`pkg/syncer/syncer.go`, hàm `Sync()`): Core tự đọc `localData` trước, phân loại insert/update dựa trên record đã có hay chưa — về lý thuyết chỉ gọi `insert()` cho record thật sự mới. Nhưng nếu bước đọc local data (`getGroupMemberListByGroupID`) gặp lỗi runtime, hàm trả `formatResponse(undefined, ...)` → serialize thành `'{}'` (object rỗng) thay vì `'[]'` — Core có thể hiểu nhầm "chưa có member nào local" và insert lại toàn bộ, kể cả member đã tồn tại → crash.

**Đã fix (2 lớp phòng thủ):**
1. `insertGroupMember`/`batchInsertGroupMember` đổi sang `INSERT OR REPLACE` (string-replace trên SQL do `squel` không hỗ trợ native SQLite REPLACE)
2. `getGroupMemberListByGroupID`: nhánh lỗi trả `formatResponse([], ...)` thay vì `formatResponse(undefined, ...)` — đảm bảo Core luôn nhận đúng shape mảng rỗng, không phải object mơ hồ

**Phạm vi:** chỉ sửa `insertGroupMember`/`getGroupMemberListByGroupID` — còn 16 hàm `insert*()` khác trong `src/sqls/` dùng cùng pattern `INSERT` thuần nhưng chưa có báo lỗi cụ thể nào, giữ nguyên theo quyết định người dùng.

### Fix bổ sung phát hiện cùng lúc — thiếu `permissions` khi set group member

Khi rà `setGroupMemberInfo`, phát hiện Go struct `SetGroupMemberInfo` (`protocol/group/group.pb.go`, field 7) có `Permissions []string` nhưng `UpdateMemberInfoParams` JS chưa từng expose field này — nghĩa là port PR#46 (grant-admin-role, tuần trước) chỉ hoàn thành phần đọc (`GroupMemberItem.permissions`), bỏ sót phần ghi. Đã thêm `permissions?: GroupPermission[]` vào `UpdateMemberInfoParams`.

Version package: `0.3.1` → `0.3.2` (patch).

## Sync 2026-08-11 (2) — Core dev đến PR#49 (`389a8940`)

Core `dev` tiến từ PR#47 (`ce755413`) lên PR#49 (`389a8940`) — 2 PR mới, cùng branch `feat/DROPPII-30296(search-public-group)` (follow-up cho `searchPublicGroups` vừa port ở sync trước, chưa kịp publish).

Đã port 2 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#48](https://github.com/droppii/openimsdk-core/pull/48) | feat/DROPPII-30296(search-public-group) | **Breaking Go signature**: `SearchPublicGroups(joinStatus, offset, count)` → `(keyword, joinStatus, offset, count)` | Thêm `keyword: string` vào `SearchPublicGroupsParams`; vì `searchPublicGroups()` chưa publish npm nên đây là sửa trực tiếp, không phải breaking change thật với người dùng |
| [#49](https://github.com/droppii/openimsdk-core/pull/49) | feat/DROPPII-30296(search-public-group) | Logic nội bộ điền `showName`/`members` mặc định cho conversation nhóm khi rỗng | Type mới `ConversationGroupMember`, field `members?: ConversationGroupMember[]` trên `ConversationItem` |

### Gap cũ phát hiện khi audit PR#49

`LocalConversation.Members` (`[]*ConversationGroupMember`, Go) đã tồn tại **từ trước** baseline sync tuần trước (xác nhận có mặt tại `ce755413`) nhưng chưa từng được port vào `ConversationItem` — bỏ sót từ 1 lần sync sớm hơn, không phải do PR#49 tạo mới. Đã bổ sung.

**Không cần fix SQL** như trường hợp `permissions` tuần trước: cả `Members` và `PeerType` đều có tag `gorm:"-"` (không map cột DB, chỉ là field tính toán runtime trả về qua JSON response) — khác với `Permissions` (`gorm:"column:permissions;type:text"`, có cột DB thật).

Version package: `0.3.0` → `0.3.1` (patch — sửa signature params.ts chưa publish + bổ sung field optional, không breaking thật).

## Sync 2026-08-11 — Core dev đến PR#47 (`ce755413`)

Core `dev` tiến từ PR#45 (`bd1e1dfa`) lên PR#47 (`ce755413`) — 2 PR mới.

Đã port 2 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#46](https://github.com/droppii/openimsdk-core/pull/46) | feat/DROPPII-30105(grant-admin-role) | Fix nil-safety `StringArray.Value()`/`Scan()` (không đổi shape); thêm fallback `DefaultPermissions(roleLevel)` khi server không trả `Permissions`; thêm 11 permission-key string constant (`protocol/constant/group_permission.go`) | Enum `GroupPermission` (DX, không bắt buộc kỹ thuật — field `permissions` đã đúng type `string[]` từ PR#45); đổi `permissions` trên `GroupMemberItem`/`SelfUserInfo` sang `GroupPermission[]` |
| [#47](https://github.com/droppii/openimsdk-core/pull/47) | feat/DROPPII-30296(search-public-group) | Export mới `SearchPublicGroups` (`wasm/cmd/main.go`, `wasm/wasm_wrapper/wasm_group.go`) | `searchPublicGroups()`, enum `PublicGroupJoinStatus`, type `SearchPublicGroupsParams`/`SearchPublicGroupInfo`/`SearchPublicGroupMemberInfo`/`SearchPublicGroupsResult` |

Gộp PR#46+#47 vào 1 commit vì PR#46 chỉ đổi type của field đã port (không có shape mới độc lập) và cả 2 PR đụng chung nhiều hunk trong cùng file.

### Fix bổ sung — gap SQL schema cho `permissions` (giống lỗi `visibility` tuần trước)

Trong lúc audit, phát hiện `permissions` (port ở PR#45 tuần trước, dùng cho `LocalGroupMember`/`LocalUser`) có cùng loại gap với `visibility`: SQL schema `local_group_members`/`local_users` (`src/sqls/`) chưa có cột `permissions`, và `alter.ts` chưa có migration. Nghiêm trọng hơn: field `permissions` là **array**, và test trực tiếp xác nhận `squel.setFields()` **throw lỗi cứng** khi gặp giá trị array (`"field value must be a string, number, boolean, null or one of the registered custom value types"`) — nghĩa là bất kỳ insert/update `LocalGroupMember`/`LocalUser` nào có `permissions` sẽ crash runtime, không chỉ thiếu cột.

Đã thêm cột `permissions TEXT` vào schema + migration `alter021`, và helper `serializeArrayFields`/`deserializeArrayFields` (`src/utils/value.ts`) áp dụng tại toàn bộ 4 điểm insert/update và 11 điểm select liên quan trong `groupMember.ts`/`users.ts` — JSON-stringify trước khi insert, JSON-parse khi đọc ra.

Version package: `0.2.1` → `0.3.0` (minor — bổ sung method/type mới `searchPublicGroups`).

## Fix 2026-08-10 — Bổ sung cột `visibility` vào SQL schema `local_groups` (thiếu ở sync PR#44)

Sync `a104f64` (mục "Sync 2026-08-08" bên dưới) port field `visibility` cho PR#44 nhưng chỉ cập nhật type TypeScript (`GroupVisibility` enum, `GroupItem.visibility`) — không cập nhật SQL schema thật của `local_groups` trong `src/sqls/localGroups.ts` (thiếu cột trong `CREATE TABLE`) và `src/api/database/alter.ts` (thiếu `ALTER TABLE` migration cho DB đã tồn tại từ trước). Hậu quả: mọi `insertGroup`/`updateGroup` chứa field `visibility` (đến từ Core WASM qua `wasm/indexdb/group_model.go`) throw lỗi runtime `table local_groups has no column named visibility` trên cả DB mới và DB cũ.

**Đã fix:**
- `src/sqls/localGroups.ts`: thêm cột `'visibility' INTEGER` vào `CREATE TABLE IF NOT EXISTS local_groups`.
- `src/api/database/alter.ts`: thêm `alter383()` — `ALTER TABLE local_groups ADD COLUMN visibility INTEGER;` (đặt tên theo version Core hiện tại `3.8.3`, theo convention `alter351`/`alter380` đã có), gọi trong `alterTable()` cho user có DB cũ từ trước sync PR#44.

Version package: `0.2.0` → `0.2.1` (patch — fix schema, không đổi API/type).

## Sync 2026-08-08 — Core dev đến PR#45 (`bd1e1dfa`)

Core `dev` tiến từ PR#42 (`902c93f1`) lên PR#45 (`bd1e1dfa`) — 2 PR mới, cả 2 đều cần port.

Đã port 2 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#44](https://github.com/droppii/openimsdk-core/pull/44) | feat/DROPPII-29975(Livechat-CRM-Group-Create-group) | Thêm field `Visibility int32` vào `LocalGroup` (`pkg/db/model_struct/data_model_struct.go`, dùng trực tiếp trong `wasm/indexdb/group_model.go`); hằng số `GroupVisibilityPrivate=0`/`GroupVisibilityPublic=1` | Enum `GroupVisibility`, field `visibility?: GroupVisibility` trên `GroupItem` |
| [#45](https://github.com/droppii/openimsdk-core/pull/45) | feat/create-group-and-permission | (a) Thêm field `Permissions StringArray` vào `LocalGroupMember` và `LocalUser` (dùng trực tiếp trong `wasm/indexdb/`); (b) đổi signature `open_im_sdk.GetSelfUserInfo(callback, operationID)` → `(callback, operationID, groupID)` — hàm này được `wasm_wrapper.GetSelfUserInfo` gọi trực tiếp qua reflection (`wasm/event_listener/caller.go`), khi `groupID` không rỗng Core trả kèm quyền (`permissions`) của user trong group đó | Field `permissions?: string[]` trên `GroupMemberItem`/`SelfUserInfo`; **breaking**: `getSelfUserInfo()` đổi từ `(operationID?)` → `(operationID?, groupID?)` — theo quyết định người dùng, đặt `operationID` trước để khớp đúng thứ tự tham số Go (`open_im_sdk.GetSelfUserInfo(callback, operationID, groupID)`), phá vỡ convention "operationID luôn ở cuối" của các method khác trong SDK; callers đang gọi `getSelfUserInfo(myOpId)` vẫn tương thích (groupID mặc định `''`), callers cần truyền groupID sửa lại thành `getSelfUserInfo(myOpId, groupId)` |

### Ghi chú kỹ thuật quan trọng — cơ chế đệm tham số của wasm caller

Không phải mọi thay đổi Core cần export `js.Global().Set(...)` mới mới đáng port. `PR#44`/`#45` không thêm export nào — chỉ thêm field vào struct Go dùng chung qua nhiều wasm export sẵn có (`LocalGroup`, `LocalGroupMember`, `LocalUser`), và đổi signature 1 hàm hiện có. Xác nhận qua `wasm/event_listener/caller.go` (dòng ~91-93): reflection tự đệm thêm 1 `js.Value{}` rỗng nếu số tham số Go nhiều hơn số args JS truyền đúng 1 — nên các JS call cũ (thiếu `groupID`) không crash runtime (Go nhận `groupID=""`), nhưng vẫn cần port để expose khả năng truyền `groupID` thật.

Version package: `0.1.4` → `0.2.0` (minor — breaking change ở `getSelfUserInfo()`).

## Fix 2026-07-30 (3) — Publish fix `MessageItem` (bổ sung `isPinned`/`pinnedByUserID`/`pinnedTime`)

PR #6 (thêm 3 field pin vào `MessageItem`, xem mục "Fix 2026-07-30 (2)" bên dưới — mục lộn giữa PR#5/PR#6, xem git log để đối chiếu chính xác) merge **sau** khi workflow publish `0.1.3` đã chạy xong (`0.1.3` publish tại commit `1bf8144`, PR#6 merge tại `3cee6c6`) — nên `0.1.3` trên npm chưa có field `pinnedTime`, dù đã merge vào `main`.

Version package: `0.1.3` → `0.1.4` (patch — chỉ để trigger publish, không có thay đổi code mới ngoài field đã merge ở PR#6).

## Fix 2026-07-30 (2) — Gộp lại `GetAdvancedHistoryMsgParams` cho cả 4 method

Fix `0.1.2` (bên dưới) chỉ sửa 2 method App bằng cách tách type riêng `GetAdvancedHistoryMsgAppParams`, nhưng 2 method non-App (`getAdvancedHistoryMessageList`/`getAdvancedHistoryMessageListReverse`) vẫn giữ `GetAdvancedHistoryMsgParams` cũ có `lastMinSeq`/`userID`/`groupID`.

Xác nhận lại: cả 4 wasm export (`GetAdvancedHistoryMessageList`, `GetAdvancedHistoryMessageListReverse`, `GetAdvancedHistoryMessageListApp`, `GetAdvancedHistoryMessageListReverseApp`) đều nhận **cùng 1** struct Go (`pkg/sdk_params_callback/conversation_msg_sdk_struct.go`, `GetAdvancedHistoryMessageListParams` — chỉ `conversationID`, `startClientMsgID`, `count`, `viewType`). Vậy `lastMinSeq`/`userID`/`groupID` chưa từng đúng cho bất kỳ method nào trong 4 method này, kể cả 2 method non-App có từ trước khi skill sync này tồn tại.

**Đã fix:** gộp `GetAdvancedHistoryMsgAppParams` vào lại `GetAdvancedHistoryMsgParams` (xoá field thừa, giữ đúng theo Go struct), dùng chung cho cả 4 method thay vì tách 2 type trùng lặp.

**Lưu ý cho consumer:** nếu code cũ có truyền `lastMinSeq`/`userID`/`groupID` vào bất kỳ method nào trong 4 method trên, cần bỏ các field đó (compile-time only — Go đã âm thầm bỏ qua field thừa từ trước giờ nên hành vi runtime không đổi).

Version package: `0.1.2` → `0.1.3` (patch).

## Fix 2026-07-30 — Sai type params của `getAdvancedHistoryMessageListApp`/`ReverseApp`

Consumer app báo lỗi TypeScript khi cài `0.1.1`: field `lastMinSeq` bị bắt buộc nhưng không thuộc về request thực tế của 2 method này.

**Nguyên nhân:** khi port PR#30 (`feat/Get-list-msg-app`), 2 method `getAdvancedHistoryMessageListApp`/`getAdvancedHistoryMessageListReverseApp` bị gán nhầm type `GetAdvancedHistoryMsgParams` — type này vốn thuộc về 2 method cũ hơn (`getAdvancedHistoryMessageList`/`getAdvancedHistoryMessageListReverse`, có từ trước khi skill này tồn tại) và có field `lastMinSeq`, `userID`, `groupID`.

Đối chiếu lại Go source (`pkg/sdk_params_callback/conversation_msg_sdk_struct.go`, struct `GetAdvancedHistoryMessageListParams`) — struct này dùng chung cho **cả 4** method (App và non-App), và chỉ có 4 field: `conversationID`, `startClientMsgID`, `count`, `viewType`. Không có `lastMinSeq`/`userID`/`groupID` ở tầng Go nào cả — `lastMinSeq` là biến nội bộ dùng cho continuity-tracking (`message_check.go`), không phải field request.

**Đã fix:** thêm type mới `GetAdvancedHistoryMsgAppParams` (`conversationID`, `startClientMsgID`, `count`, `viewType`) đúng theo Go struct, áp dụng cho 2 method App. 2 method non-App giữ nguyên `GetAdvancedHistoryMsgParams` cũ (không đổi, ngoài phạm vi fix — dù dư field so với Go struct, các field dư bị JSON unmarshal bỏ qua nên không lỗi ở runtime, chỉ khác ở compile-time type).

**Fix bổ sung (cùng version):** `viewType` ban đầu type là `number` trần — nhưng Core có định nghĩa hằng số tên rõ ràng (`pkg/cache/conversation_seq_cache.go`: `ViewHistory = 0`, `ViewSearch = 1`), không phải số tuỳ ý caller chọn. Đã thêm enum `ViewType` (export public qua `src/types/enum.ts`) và đổi field `viewType` trong `GetAdvancedHistoryMsgAppParams` sang dùng enum này thay vì `number`.

Version package: `0.1.1` → `0.1.2` (patch — sửa type bug, không đổi runtime behavior).

## Re-audit 2026-07-29 — Fix field thiếu từ PR#20-22 (Core dev vẫn ở PR#42, `902c93f1`)

Core `dev` HEAD không đổi so với lần sync trước (vẫn PR#42). Đây là audit lại toàn bộ 33 PR đã bị skip (#3–#42 trừ 5 PR đã port), không phải sync PR mới.

Phát hiện 1 gap: field `PeerType` (Go: `pkg/db/model_struct/data_model_struct.go`, `json:"peerType,omitempty"`) được thêm vào struct `LocalConversation` từ PR#20 (`feat/New-func-GetConversationListSplitApp`), nhưng lúc đó **chưa** có export `js.Global().Set` nào ở `wasm/` — nên đúng theo tiêu chí "touches wasm/" của audit, PR#20-22 bị skip hợp lý ở lần trước. Export thực tế (`getConversationListSplitApp`) chỉ xuất hiện ở PR#27 — PR này đã được port trước đó, nhưng field `peerType` bị bỏ sót khi viết type `ConversationItem`.

**Đã fix:** thêm `peerType?: string` vào `ConversationItem` (`src/types/entity.ts`). Không cần file nào khác (method `getConversationListSplitApp()` và type đã tồn tại sẵn từ lần port PR#27).

Đã re-diff toàn bộ 33 PR còn lại (#3, #5, #6, #8-22, #24-26, #28-29, #32-38, #40-42) trực tiếp từng PR so với parent đầu tiên trên path `wasm/` — không phát hiện thêm gap nào khác. Toàn bộ vẫn đúng như audit trước: không chạm `wasm/`, hoặc field/logic nội bộ không lộ ra JS-facing signature.

Version package: `0.1.0` → `0.1.1` (patch — chỉ bổ sung 1 optional field, không đổi API).

## Sync 2026-07-29 — Core dev đến PR#42 (`902c93f1`)

Nguồn audit: `plans/260729-sync-js-wasm-with-core-dev/plan.md` (audit thủ công PR#3–#42 của Core `dev`, baseline PR#2 `32c543ac`). Core `dev` HEAD tại thời điểm audit đó trùng khớp với HEAD lúc chạy sync này — không có PR mới nào phát sinh thêm.

Đã port 5 PR Core sang JS SDK:

| PR Core | Branch | Thay đổi | Bổ sung ở JS SDK |
|---|---|---|---|
| [#23](https://github.com/droppii/openimsdk-core/pull/23) | feat/Func-createMergeMsg | Thêm field `MaxSeq`/`MinSeq` vào `temp_struct.LocalConversation` (wasm/indexdb) | `maxSeq`/`minSeq` trên `ConversationItem` (`src/types/entity.ts`) |
| [#27](https://github.com/droppii/openimsdk-core/pull/27) | feat/new-func-get-conversation-list-app | Export mới `GetConversationListSplitApp` | `getConversationListSplitApp()`, type `SplitConversationAppParams` |
| [#30](https://github.com/droppii/openimsdk-core/pull/30) | feat/Get-list-msg-app | Export mới `GetAdvancedHistoryMessageListApp`, `GetAdvancedHistoryMessageListReverseApp` | `getAdvancedHistoryMessageListApp()`, `getAdvancedHistoryMessageListReverseApp()` |
| [#31](https://github.com/droppii/openimsdk-core/pull/31) | feat/pin-msg | Export mới `PinMsg`, `UnpinMsg`, `GetPinnedMsgs`, `GetPinnedMessageList`; event `OnRecvMessagePinned` | `pinMsg()`, `unpinMsg()`, `getPinnedMsgs()`, `getPinnedMessageList()`, `CbEvents.OnRecvMessagePinned`, type `MessagePinnedInfo`/`PinnedMsgInfo`/`GetPinnedMessageListParams`/`GetPinnedMessageListResult` |
| [#39](https://github.com/droppii/openimsdk-core/pull/39) | feat/new-contentType-Sticker-Message | Content-type mới `StickerMessage = 162`, export `CreateStickerMessage` | `MessageType.StickerMessage = 162`, `createStickerMessage()`, type `StickerElem` |

### Đã loại khỏi phạm vi

- **PR#19** (`createButtonMessage`, feat/DROPPII-29011) — `plan.md` audit trước đó liệt kê là "cần port", nhưng đã xác nhận bằng cách đọc trực tiếp lịch sử Core: PR#19 **đã bị revert** trên `dev` (commit `1cd5f0e2`, nằm trong chính khoảng PR mà `plan.md` từng audit nhưng bị bỏ sót). Không còn `ButtonMessage`/`createButtonMessage` ở bất kỳ file Go nào tại Core `dev` HEAD hiện tại — không port.
- **PR#3/8/9** (field `IsInternal`) — theo `plan.md`: thêm rồi revert 2 lần, net effect không đổi. `isInternal` đã có sẵn ở `MessageItem` từ trước, không cần hành động.
- **PR#5** — chỉ sửa nội bộ schema-guard indexdb, không đổi signature JS.
- **29 PR còn lại** (#6, #10-16, #18, #20-22, #24-26, #28-29, #32-38, #40-42) — không chạm `wasm/`, hoặc là các PR chuẩn bị/follow-up nội bộ cho #27/#30/#31 (đã kiểm tra riêng #29, #32 — không đụng `wasm/`).

### Đồng bộ asset — PR#17 (`wasm_exec.js`) và `sql-wasm.wasm`

- **`assets/wasm_exec.js`**: đã copy trực tiếp từ `droppii/openimsdk-core` (`wasm/cmd/static/wasm_exec.js`, Go 1.23 runtime) vào repo này. Trước đó file chỉ có phần đổi tên `go`→`gojs` và harness `_gotest` của PR#17, còn thiếu `O_DIRECTORY` và `globalThis.path.resolve` — giờ đã khớp 100% với Core (diff-verify bằng `diff`, không còn khác biệt).
- **`assets/sql-wasm.wasm`**: đã kiểm tra checksum SHA-256 so với file `dist/sql-wasm.wasm` trong package `@jlongster/sql.js@1.6.7` (đúng version khai báo trong `package.json`) — khớp byte-for-byte, không cần cập nhật. File này không thuộc Core, là artifact của package `sql.js` độc lập.

Version package: `3.8.2-1` → xem commit bump version riêng.
