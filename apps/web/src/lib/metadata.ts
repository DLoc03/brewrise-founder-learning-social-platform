import type { Metadata } from "next";

export type PageKey =
  | "home" | "learning" | "myCourses" | "explore" | "pathDetail" | "course"
  | "projects" | "me" | "role" | "login" | "register" | "profile" | "admin";

const COPY: Record<"en" | "vi", Record<PageKey, { title: string; description: string }>> = {
  en: {
    home: { title: "Brewrise — Learn to found, on evidence", description: "Structured founder learning paths, mentor feedback, stage gates and investor connection on one evidence-based platform." },
    learning: { title: "Learning", description: "Continue your founder path, see joined courses and explore evidence-based learning paths." },
    myCourses: { title: "My courses", description: "Courses and cohorts you have joined, with progress and next missing work." },
    explore: { title: "Explore learning paths", description: "Browse founder learning paths by organization and attainable stage gate. Free and paid paths, reputation never for sale." },
    pathDetail: { title: "Learning path", description: "Curriculum, instructors, cohort, attainable gate and the evidence this path creates." },
    course: { title: "Course workspace", description: "Lessons, assignments and progress for your enrolled cohort." },
    projects: { title: "Projects & Pitch", description: "Build project evidence, receive mentor feedback and reach the Founder-ready gate." },
    me: { title: "Brewrise Space", description: "Your role spaces on Brewrise: learning, teaching, mentoring and investing." },
    role: { title: "Role space", description: "The workspace for this role: courses, projects, portfolio or organization." },
    login: { title: "Log in", description: "Log in to Brewrise to continue learning and building founder evidence." },
    register: { title: "Create account", description: "Join Brewrise as a learner and start a structured founder path." },
    profile: { title: "Profile", description: "Roles, badges, projects and an evidence-backed journey on Brewrise." },
    admin: { title: "Administration", description: "Approvals, platform rules, moderation and the audit trail." },
  },
  vi: {
    home: { title: "Brewrise — Học làm founder, dựa trên bằng chứng", description: "Lộ trình học founder có cấu trúc, phản hồi mentor, cổng giai đoạn và kết nối nhà đầu tư trên một nền tảng dựa trên bằng chứng." },
    learning: { title: "Học tập", description: "Học tiếp lộ trình founder, xem khóa đã tham gia và khám phá lộ trình dựa trên bằng chứng." },
    myCourses: { title: "Khóa học của tôi", description: "Khóa học và cohort đã tham gia, kèm tiến độ và phần còn thiếu tiếp theo." },
    explore: { title: "Khám phá lộ trình", description: "Xem lộ trình học founder theo tổ chức và cổng giai đoạn đạt được. Có khóa miễn phí và tính phí, uy tín không bao giờ bán." },
    pathDetail: { title: "Chi tiết lộ trình", description: "Chương trình học, giảng viên, cohort, cổng đạt được và bằng chứng lộ trình tạo ra." },
    course: { title: "Không gian khóa học", description: "Bài học, bài tập và tiến độ của cohort đã ghi danh." },
    projects: { title: "Dự án & Pitch", description: "Xây bằng chứng dự án, nhận phản hồi mentor và đạt cổng Sẵn sàng gọi vốn." },
    me: { title: "Không gian Brewrise", description: "Không gian theo vai trò trên Brewrise: học tập, giảng dạy, mentor và đầu tư." },
    role: { title: "Không gian vai trò", description: "Không gian làm việc của vai trò này: khóa học, dự án, danh mục đầu tư hoặc tổ chức." },
    login: { title: "Đăng nhập", description: "Đăng nhập Brewrise để học tiếp và xây bằng chứng founder." },
    register: { title: "Tạo tài khoản", description: "Tham gia Brewrise với vai trò người học và bắt đầu lộ trình founder có cấu trúc." },
    profile: { title: "Hồ sơ", description: "Vai trò, badge, dự án và hành trình dựa trên bằng chứng trên Brewrise." },
    admin: { title: "Quản trị", description: "Phê duyệt, quy định nền tảng, kiểm duyệt và nhật ký kiểm toán." },
  },
};

export function pageMetadata(locale: string, key: PageKey): Metadata {
  const copy = COPY[locale === "vi" ? "vi" : "en"][key];
  const site = "Brewrise";
  return {
    title: { absolute: key === "home" ? copy.title : `${copy.title} | ${site}` },
    description: copy.description,
    applicationName: site,
    openGraph: {
      type: "website",
      siteName: site,
      title: copy.title,
      description: copy.description,
      locale: locale === "vi" ? "vi_VN" : "en_US",
    },
    twitter: { card: "summary", title: copy.title, description: copy.description },
    icons: { icon: "/icon.svg" },
  };
}

export function rootMetadata(locale: string): Metadata {
  return {
    ...pageMetadata(locale, "home"),
    title: {
      default: COPY[locale === "vi" ? "vi" : "en"].home.title,
      template: "%s | Brewrise",
    },
  };
}
