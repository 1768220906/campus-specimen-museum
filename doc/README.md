# 项目文档索引

## 目录结构

| 目录 | 用途 |
|---|---|
| `requirements/` | 正式需求基线文档 |
| `design-reviews/` | Stitch UI 设计稿审核与复审记录 |
| `database/` | 数据库设计阶段文档 |
| `api/` | API 接口设计阶段文档 |
| `architecture/` | 第五阶段整体系统、后端、Web 管理后台与微信小程序架构设计文档及修订记录 |

## 文档清单

### 需求基线

- [需求文档](requirements/需求文档.md)

### 设计评审

- [设计稿审核意见](design-reviews/设计稿审核意见.md)
- [设计稿二次复审](design-reviews/设计稿二次复审.md)
- [设计稿三次复审](design-reviews/设计稿三次复审.md)
- [设计稿四次复审](design-reviews/设计稿四次复审.md)
- [设计稿五次复审](design-reviews/设计稿五次复审.md)

### 数据库设计

- [第一阶段：需求与数据实体分析报告（正式版）](database/第一阶段-需求与数据实体分析报告.md)
- [第二阶段：数据库表结构设计报告](database/第二阶段-数据库表结构设计报告.md)
- [第三阶段：完整 ER 图与数据字典](database/第三阶段-完整ER图与数据字典.md)

### API 接口设计

- [第四阶段：API 接口设计文档](api/第四阶段-API接口设计文档.md)
- [第四阶段：API 接口设计复审修订报告](api/第四阶段-API接口设计复审修订报告.md)
- [第四阶段：API 接口设计最终修订记录](api/第四阶段-API接口设计最终修订记录.md)

### 架构设计

- [第五阶段：整体系统架构设计文档](architecture/第五阶段-整体系统架构设计文档.md)
- [第五阶段：Laravel 后端架构设计文档](architecture/第五阶段-Laravel后端架构设计文档.md)
- [第五阶段：Laravel 后端架构设计修订记录](architecture/第五阶段-Laravel后端架构设计修订记录.md)
- [第五阶段：Web 管理后台架构设计文档](architecture/第五阶段-Web管理后台架构设计文档.md)
- [第五阶段：Web 管理后台架构设计修订记录](architecture/第五阶段-Web管理后台架构设计修订记录.md)
- [第五阶段：微信小程序架构设计文档](architecture/第五阶段-微信小程序架构设计文档.md)
- [第五阶段：微信小程序架构设计修订记录](architecture/第五阶段-微信小程序架构设计修订记录.md)

### 技术栈修订

- [Web 管理后台技术栈统一修订报告](技术栈统一修订报告.md)

## 归档与开发基线真源声明（2026-12-19 封板）

1. **唯一开发真源优先级**：
   - 业务范围与规则以 `requirements/需求文档.md` 为基础；其中**第 5 章（旧 26 表规划）与第 6 章（无版本前缀旧接口规划）仅为早期草案**，数据库结构与接口契约一律以 `database/`（**31 张业务表**）与 `api/`（**158 个 `/api/v1` 接口**）正式文档为唯一真源。
   - 架构实现规范以 `architecture/` 下四份第五阶段定稿文档为准；`stitch_ui/file_*.md`（6 个文件）为 Stitch 导出随附的历史需求/旧评审副本（含旧 Vue 3 + Element Plus 描述），**严禁作为开发依据**。
2. **开发前最终总审查拍板裁决（已同步回写至各架构与 API 文档）**：
   - **范围裁决**：固定五类后台角色（不实现角色新增/删除，隐藏原型 `web_14` 相关弹窗）；本期不包含数据导出（隐藏原型 `web_2/3/4` 导出按钮）；活动报名保持 `(activity_id, user_id)` 全表唯一约束（隐藏原型 `_13`「重新报名」按钮）；小程序本期不新增头像上传 API；`other_campus` 中文标签统一为「其他校园人员」；原型审稿状态演示控件（`_5/_6/_7/_13`）开发时一律不渲染。
   - **冻结技术栈与工程基线**：
     - **仓库组织**：单仓 Monorepo（`backend/`、`web-admin/`、`miniprogram/`、`doc/`、`stitch_ui/`）。
     - **后端与数据库**：`PHP 8.3+` + `Laravel 13` + `Laravel Sanctum` + `PostgreSQL 16+`（开发期默认 Cache/Queue/独立幂等域均采用 `database` 驱动隔离配置，文件存储采用本地 `public` + 私有 `local` 盘临时签名路由，初始超级管理员由受控 `InitialAdminSeeder` 配合 `.env` 初始化）。
     - **Web 管理后台**：`React 19` + `TypeScript 5.x` + `Vite 6` + `Tailwind CSS 4` + `shadcn/ui` + `React Router 7` + `TanStack Query 5` + `Axios 1.x` + `React Hook Form 7` + `Zod 3` + `Lucide React`；Token 存储按「保持登录状态」分别落 `localStorage` / `sessionStorage`，`must_change_password=true` 强拦截其他后台路由。
     - **微信小程序**：原生微信小程序 + `TypeScript`（最低基础库 `3.3.0+`）；主包控制在 2 MB 内（系统字体回退 + 轻量本地图标）。
     - **三端统一正文格式**：文章/公告/活动 `content` 统一采用**服务端白名单清洗后的受限安全 HTML**（Web 基础排版编辑、Laravel 入库白名单防 XSS 清洗、小程序 `<rich-text>` 安全渲染）。
   - **并发与安全对齐**：预约 `U-VIS-04` 与 `A-VIS-08/09/10/12/13` 统一锁序 `system_settings.id=1` → `visit_time_slots`（`id ASC`）；活动 `A-ACT-08/11` 补齐先锁 `activities` 再锁 `activity_registrations`；幂等提交不确定严禁释放占位且存储异常返回 `50001`（Fail-Closed）；小程序私有附件仅明确签名过期时最多重试 1 次、禁止循环重试。
