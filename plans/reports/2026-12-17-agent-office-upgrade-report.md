# Báo cáo nâng cấp Agent Office (nhánh `feat/office-identity-honor-board`)

Commit: `347a696` (worker), `f809610` (panel), `bd81d38` (docs). Chưa push, chưa merge.

## Nguyên nhân nhân vật trùng/ma và nhảy chỗ

- Bản cũ tạo **một nhân vật cho mỗi dòng `agents.list`** (id `workspace::terminal`). Mỗi bot có nhiều chat cũ đã `done` nên ra nhiều nhân vật (QA 5, TechLead 11…). Thư mục nhóm `group-team-766` (không có `bot.json`) cũng bị coi là bot.
- Worker đã xong vẫn hiện vì agent `done` vẫn được tính.
- Tập workspace được hỏi `agents.list` bị giới hạn 24 và **ưu tiên workspace đang focus**, nên đổi session thì tập nhân vật và id thay đổi.
- Chỗ ngồi = hash % số bàn, số bàn lại phụ thuộc số người sau lọc, nên lọc/đổi focus làm mọi người đổi chỗ.

## Đã sửa

- Bot định danh bằng `bot.json` (`id`): mỗi bot đúng 1 nhân vật; thư mục nhóm không phải bot.
- Worker chỉ hiện khi còn agent đang chạy/chờ bạn; xong thì đi ra cửa. Worker gắn với bot giao việc qua `orca worktree ps --json` (cột `bot`), ngồi trong pod của bot (1 bot + 3 bàn worker, dư thì `+N`).
- Truy vấn không phụ thuộc focus (sắp theo id). Ghế bot lưu trong `orca.storage` (`storage:own`), giữ qua khởi động lại. Bộ lọc chỉ làm mờ, không xếp lại.
- Giao diện mới: pod theo team có biển tên, tường cửa sổ có trời theo giờ, đồng hồ, phòng họp kính có bảng trắng đếm trạng thái, sảnh cà phê + sofa, cây xanh, cửa ra vào; bot rảnh thỉnh thoảng đi nghỉ cà phê/họp. Lớp phòng vẽ sẵn offscreen, 12 fps khi đứng yên, 30 fps khi có người đi.
- Tab **Vinh danh**; giao diện tiếng Việt.
- Thực tế trên máy: trước 30 nhân vật (17 "bot", 13 "worker"), sau 13 (10 bot thật, 3 worker đang chạy).

## Kết luận về token

- Claude, Codex, Copilot: `agent.listSessions` của Orca (trường `totalTokens`, cần quyền `history:read`). Việc hoàn thành lấy từ `orca bot work list`.
- Antigravity: Orca ghi `totalTokens = 0` cho mọi phiên, nên đây là lý do bảng gần như toàn "không có số liệu" (các bot đứng đầu đều chạy Antigravity). Đã sửa: đọc file hội thoại của chính Antigravity, `<userData>/agy-sessions/<hash>/conversations/<sessionId>.db` (tên file = `sessionId` của Orca), chỉ đọc bằng `node:sqlite`. Mỗi dòng `gen_metadata` là một lần gọi model; protobuf trường 1.4 có input chưa cache (2), output (3 = thinking 9 + response 10, đúng ở 3468/3468 dòng) và cache read (5). Cộng 2 + 3 + 5, cùng cách Orca tính Claude (một phiên Claude 122 triệu token do cộng cả cache đọc lại mỗi lượt).
- Độ phủ trong 200 phiên gần nhất: Antigravity 85/91 (6 phiên không còn file), Claude 63/85, Codex 12/22, Copilot 1/2.
- Chỗ thiếu số hiển thị "không có số liệu" kèm lý do. Không ước lượng, không dữ liệu giả. Bảng vinh danh đọc 1 lần 200 phiên gần nhất cộng các file Antigravity (khoảng 6 giây, cache 60 giây).

## Kiểm tra

- `tsc --noEmit` sạch; `orca plugin test` 14/14 pass; `validate` và `check` không lỗi.
- Chạy thật bằng dev plugin `local.agent-office` (bản cài `truongqv12.agent-office` không bị động tới).
- Ảnh: `docs/screenshots/before-office.png`, `after-office.png`, `after-office-lobby.png`, `after-honors.png`.

## Cài cho chủ

1. Duyệt nhánh, push và merge vào `main` (hoặc gắn tag `v0.2.0`).
2. `orca plugin update truongqv12.agent-office --json`, rồi chạy lại với `--approve <fingerprint>` được in ra (bản này thêm quyền `history:read`, `storage:own`).
3. Gỡ bản dev khi không cần: `orca plugin dev unload local.agent-office`.
