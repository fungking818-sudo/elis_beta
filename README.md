# Elis

Elis là extension học tiếng Anh qua video YouTube. Bạn có thể mở video, luyện theo từng câu và học tiếp từ tiến độ đã lưu.

## Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| `public/` | Manifest, trang popup, trang học và CSS |
| `src/` | Mã extension theo nhóm tính năng |
| `tests/` | Các ca kiểm thử JavaScript |
| `scripts/` | Lệnh build và chạy bộ kiểm thử |
| `docs/` | Kế hoạch, tài liệu bàn giao và các gói review |
| `dist/` | Gói build dùng để nạp extension vào Chrome hoặc Edge |
| `artifacts/local/` | Prompt mẫu, log, ảnh, bản vá, ghi chú bàn giao và các gói cũ lưu trên máy |

## Build và kiểm thử

Chạy từ thư mục gốc bằng Python 3.12.

```powershell
python scripts/build.py
python -X utf8 scripts/test_m0.py
```

Nạp **Load unpacked** từ `dist/` để dùng bản build. Bộ kiểm thử dùng Chrome mặc định. Đặt `M0_CHROME` thành đường dẫn tới trình duyệt để chạy trên Edge hoặc bản Chrome khác.

Xem [kế hoạch tổng thể](docs/superpowers/plans/2026-12-01-ke-hoach-trien-khai.md), [đặc tả Elis](SRS-Extension-hoc-tieng-Anh-YouTube.md) và [quy tắc làm việc](AGENTS.md).
