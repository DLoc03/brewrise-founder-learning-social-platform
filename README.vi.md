# Brewrise

Brewrise là nền tảng LMS kết hợp mạng xã hội, nơi founder tương lai học tập, xây dựng dự án có bằng chứng, kết nối với Mentor và Investor, đồng thời tích lũy uy tín qua các cổng giai đoạn.

Nền tảng gồm hai trụ cột ngang nhau:

- **Học tập** tạo hành trình có cấu trúc: lộ trình, cohort, bài tập, dự án, cổng giai đoạn và bằng chứng năng lực.
- **Social** tạo danh tính, khám phá, kết nối và uy tín: hồ sơ, hành trình, badge, tổ chức, Mentor và Investor.

Bằng chứng học tập chảy vào hồ sơ xã hội. Kết nối xã hội giúp Learner tìm Mentor, Instructor, tổ chức và Investor.

## Lát cắt hiện tại

Lát cắt 1 chứng minh một vòng hoàn chỉnh: một Learner thuộc tổ chức neo học xong lộ trình, xây dự án, nhận phản hồi từ Mentor, đạt cổng Founder-ready, pitch với Investor đã xác minh và ghi nhận cam kết đầu tư. Brewrise không giữ tiền.

Xem [docs/SLICE_1.md](docs/SLICE_1.md) để biết phạm vi và tiêu chuẩn nghiệm thu.

## Nguyên tắc sản phẩm

- Milestone là cổng giai đoạn gồm điều kiện, bằng chứng và quyền mở khóa.
- Vai trò linh hoạt: một người có thể là Learner, Mentor, Instructor, Investor và thành viên tổ chức trong các ngữ cảnh khác nhau.
- Nền tảng sẵn sàng multi-tenant và bắt đầu với một tổ chức neo.
- Investor thăng cổng bằng uy tín danh mục, không theo số tiền đầu tư.
- Tiền mua được sự hiện diện và công cụ, không mua được thành tựu, chứng chỉ, milestone hay niềm tin.
- Bằng chứng có một trong bốn nhãn nguồn: tự khai, đã kiểm tra tài liệu, được bên liên quan xác nhận, hoặc hệ thống ghi nhận.
- Brewbase có thể được giới thiệu trong Brewrise nhưng không bắt buộc.

## Công nghệ

- Backend: PHP 8.3, Laravel 12, MySQL 8, Sanctum, OpenAPI bằng Scramble.
- Frontend: Next.js App Router, TypeScript strict, Tailwind CSS, TanStack Query, React Hook Form, Zod.
- Đa ngôn ngữ: tiếng Anh mặc định và tiếng Việt, dùng next-intl ở frontend và Laravel localization ở backend.
- Monorepo gồm `apps/api`, `apps/web`, `packages/contracts` và `tests/e2e`.
- Kiểm thử: Pest, Vitest và Playwright.

Laravel là lõi nghiệp vụ. Tính năng realtime được tích hợp dần quanh lõi khi có nhu cầu thật.

## Trạng thái

Đang thiết lập nền tảng repository và các quyết định sản phẩm. Chưa bắt đầu dựng khung ứng dụng.
