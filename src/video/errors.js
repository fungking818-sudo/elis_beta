// @ts-check

/** @param {number | null} code */
export function classifyPlayerError(code) {
  switch (code) {
    case 101:
    case 150:
      return { kind: 'embed-blocked', message: 'Chủ video đã tắt tính năng phát trên trình phát nhúng.' };
    case 153:
      return { kind: 'integration', message: 'Lỗi đường tích hợp: YouTube thiếu hoặc không nhận thông tin nhận diện client (Referer).' };
    case 2:
      return { kind: 'invalid-parameter', message: 'YouTube từ chối tham số video.' };
    case 5:
      return { kind: 'html5', message: 'Trình phát HTML5 của YouTube không phát được video.' };
    case 100:
      return { kind: 'unavailable', message: 'Video không tồn tại, đã bị xóa hoặc đang ở chế độ riêng tư.' };
    default:
      return { kind: 'unknown', message: 'Trang học chưa thể điều khiển video qua trình phát nhúng.' };
  }
}
