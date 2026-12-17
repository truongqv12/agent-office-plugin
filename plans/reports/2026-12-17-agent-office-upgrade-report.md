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

- Nguồn duy nhất đáng tin: `agent.listSessions` của Orca (trường `totalTokens`, cần quyền `history:read`). Việc hoàn thành lấy từ `orca bot work list`.
- Claude: có số liệu (68/90 phiên trong 200 phiên gần nhất). Codex: một phần (12/22). Copilot: 1/2.
- Antigravity: **không có số liệu**; Orca ghi `totalTokens = 0` cho mọi phiên (0/86). File `.db` của Antigravity có khối protobuf giống usage nhưng không có tài liệu, không kiểm chứng được nên không dùng.
- Chỗ thiếu số hiển thị "không có số liệu" kèm lý do. Không ước lượng, không dữ liệu giả. Bảng vinh danh chỉ đọc 1 lần 200 phiên gần nhất (khoảng 6–7 giây, cache 60 giây).

## Kiểm tra

- `tsc --noEmit` sạch; `orca plugin test` 11/11 pass; `validate` và `check` không lỗi.
- Chạy thật bằng dev plugin `local.agent-office` (bản cài `truongqv12.agent-office` không bị động tới).
- Ảnh: `docs/screenshots/before-office.png`, `after-office.png`, `after-office-lobby.png`, `after-honors.png`.

## Cài cho chủ

1. Duyệt nhánh, push và merge vào `main` (hoặc gắn tag `v0.2.0`).
2. `orca plugin update truongqv12.agent-office --json`, rồi chạy lại với `--approve <fingerprint>` được in ra (bản này thêm quyền `history:read`, `storage:own`).
3. Gỡ bản dev khi không cần: `orca plugin dev unload local.agent-office`.
