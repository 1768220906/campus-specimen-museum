# 校园标本馆系统数据库设计

## 第三阶段：完整 ER 图与数据字典

- 文档日期：2026-12-16
- 设计基线：
  - `doc/requirements/需求文档.md` V1.1
  - `doc/database/第一阶段-需求与数据实体分析报告.md`（正式版）
  - `doc/database/第二阶段-数据库表结构设计报告.md`（正式定稿版）
- 业务表范围：31 张，严格与第二阶段一致
- 文档性质：ER 图、数据字典、约束索引汇总和自检记录
- 不包含：建表 SQL、Laravel Migration、Model 代码或后续阶段成果

---

## 一、阶段目标与信息基线

### 1.1 阶段目标

本阶段只把已经定稿的第一阶段实体划分和第二阶段表结构准确表达为：

1. 覆盖全部 31 张业务表的完整 ER 图。
2. 按业务模块拆分、便于阅读的 ER 子图。
3. 覆盖全部 31 张表、350 个字段的完整数据字典。
4. 表级主键、外键、唯一约束、CHECK、索引、软删除和只追加规则汇总。
5. 库存、借用、预约、活动、权限、通知和轮播等重点关系说明。

### 1.2 信息优先级

- 表、字段、类型、NULL、默认值、主键、外键、唯一约束、CHECK、索引、删除策略以第二阶段最终定稿报告为准。
- 实体职责和业务规则以第一阶段正式报告和正式需求为准。
- 本阶段若发现细微表述差异，以第二阶段已明确的字段和约束为准；若发现实质性冲突，只列入待确认问题，不修改正式基线。

### 1.3 图例约定

- ER 实体名使用大写表名，与数据库表名一一对应。
- `PK`：主键。
- `FK`：外键。
- `UK`：业务唯一字段或组合唯一约束的成员；组合唯一的具体字段以 3.2 键和业务唯一标识对照表为准。
- `||--o{`：父实体的一条记录可以关联零条或多条子实体记录；每条子实体记录必须且仅关联一条父实体记录。
- `||--o|`：父实体的一条记录可以关联零条或一条子实体记录；每条子实体记录必须且仅关联一条父实体记录。
- `|o--o{`：父实体的一条记录可以关联零条或多条子实体记录；每条子实体记录可以关联零条或一条父实体记录，适用于子表外键允许 NULL 的关系。
- 所有多对多关系均通过独立中间表表达，不直接虚构 M:N 外键。
- 全局图为了展示键字段只列主键、外键和必要业务唯一字段，不代表表只有这些字段；完整字段见第五章数据字典。

---

## 二、31 张业务表总览

| 序号 | 表名 | 中文名称 | 所属模块 | 主要职责 | Eloquent Model |
|---:|---|---|---|---|---|
| 1 | `users` | 小程序用户表 | 用户与权限 | 微信用户身份、资料、手机号与状态 | `User` |
| 2 | `admin_users` | 后台管理员表 | 用户与权限 | 后台账号、密码哈希、状态和登录时间 | `AdminUser` |
| 3 | `roles` | 后台角色表 | 用户与权限 | 固定五类内置角色 | `Role` |
| 4 | `permissions` | 权限项表 | 用户与权限 | 菜单与操作权限项 | `Permission` |
| 5 | `admin_user_roles` | 管理员角色关联表 | 用户与权限 | 管理员与角色多对多关联 | `AdminUserRole` |
| 6 | `role_permission` | 角色权限关联表 | 用户与权限 | 角色与权限多对多关联 | `RolePermission` |
| 7 | `specimen_categories` | 标本分类表 | 标本与库存 | 标本一级分类配置 | `SpecimenCategory` |
| 8 | `specimens` | 标本表 | 标本与库存 | 标本档案、展示状态、库存计数与浏览量 | `Specimen` |
| 9 | `specimen_images` | 标本图片表 | 标本与库存 | 标本多图和封面 | `SpecimenImage` |
| 10 | `specimen_favorites` | 标本收藏表 | 标本与库存 | 用户当前收藏标本 | `SpecimenFavorite` |
| 11 | `specimen_browse_histories` | 标本最近浏览表 | 标本与库存 | 登录用户最近浏览标本 | `SpecimenBrowseHistory` |
| 12 | `specimen_inventory_anomalies` | 标本库存异常表 | 标本与库存 | 损坏待修复/已修复/已报废和丢失已登记 | `SpecimenInventoryAnomaly` |
| 13 | `specimen_inventory_logs` | 标本库存流水表 | 标本与库存 | 按库存指标拆分的不可变变化流水 | `SpecimenInventoryLog` |
| 14 | `visit_time_slots` | 参观时间段表 | 参观预约 | 每日可复用参观时段与名额 | `VisitTimeSlot` |
| 15 | `visit_closed_dates` | 特殊闭馆日期表 | 参观预约 | 特殊闭馆日期及原因 | `VisitClosedDate` |
| 16 | `visit_reservations` | 参观预约表 | 参观预约 | 预约申请、时段快照、审核、取消和到馆登记 | `VisitReservation` |
| 17 | `specimen_borrowings` | 标本借用申请表 | 标本借用 | 单标本借用申请、审核和状态 | `SpecimenBorrowing` |
| 18 | `specimen_borrowing_attachments` | 借用证明材料表 | 标本借用 | 一申请多附件元数据 | `SpecimenBorrowingAttachment` |
| 19 | `specimen_borrowing_lends` | 标本实际借出表 | 标本借用 | 一次实际借出事实与数量 | `SpecimenBorrowingLend` |
| 20 | `specimen_borrowing_returns` | 标本归还验收表 | 标本借用 | 多次归还及完好/损坏/丢失数量 | `SpecimenBorrowingReturn` |
| 21 | `science_article_categories` | 科普文章分类表 | 科普文章 | 文章分类、排序与启停 | `ScienceArticleCategory` |
| 22 | `science_articles` | 科普文章表 | 科普文章 | 文章内容、发布状态、置顶和浏览量 | `ScienceArticle` |
| 23 | `science_article_favorites` | 科普文章收藏表 | 科普文章 | 用户当前收藏文章 | `ScienceArticleFavorite` |
| 24 | `science_article_browse_histories` | 文章最近浏览表 | 科普文章 | 登录用户最近浏览文章 | `ScienceArticleBrowseHistory` |
| 25 | `activities` | 科普活动表 | 科普活动 | 活动内容、时间地点、容量和发布状态 | `Activity` |
| 26 | `activity_registrations` | 科普活动报名表 | 科普活动 | 活动报名、审核、取消和到场结果 | `ActivityRegistration` |
| 27 | `announcements` | 公告表 | 公告与轮播 | 公告内容、分类、发布机构和浏览量 | `Announcement` |
| 28 | `banners` | 首页轮播图表 | 公告与轮播 | 轮播内容和类型化跳转目标 | `Banner` |
| 29 | `notifications` | 站内通知表 | 通知、日志与设置 | 自动生成站内通知、已读和去重 | `Notification` |
| 30 | `operation_logs` | 后台操作日志表 | 通知、日志与设置 | 登录与关键后台操作审计 | `OperationLog` |
| 31 | `system_settings` | 系统设置表 | 通知、日志与设置 | 单行强类型场馆和预约配置 | `SystemSetting` |

> `personal_access_tokens` 是 Laravel Sanctum 框架认证支撑表，不计入上述 31 张业务表。

> **Laravel Model 表名映射提示：** `role_permission` 对应的模型如果使用 `RolePermission`，需要显式指定 `$table = 'role_permission'`，因为 Laravel Eloquent 默认表名推导可能得到 `role_permissions`。

---

## 三、完整 ER 图设计

### 3.1 全局 ER 图（覆盖全部 31 张表）

```mermaid
erDiagram
    USERS {
        bigint id PK
        varchar openid UK
        varchar unionid UK
        varchar phone UK
    }
    ADMIN_USERS {
        bigint id PK
        varchar username UK
    }
    ROLES {
        bigint id PK
        varchar code UK
        varchar name UK
    }
    PERMISSIONS {
        bigint id PK
        varchar code UK
    }
    ADMIN_USER_ROLES {
        bigint id PK
        bigint admin_user_id FK, UK
        bigint role_id FK, UK
    }
    ROLE_PERMISSION {
        bigint id PK
        bigint role_id FK, UK
        bigint permission_id FK, UK
    }
    SPECIMEN_CATEGORIES {
        bigint id PK
        varchar code UK
    }
    SPECIMENS {
        bigint id PK
        bigint category_id FK
        varchar specimen_code UK
    }
    SPECIMEN_IMAGES {
        bigint id PK
        bigint specimen_id FK
        boolean is_cover
    }
    SPECIMEN_FAVORITES {
        bigint id PK
        bigint user_id FK, UK
        bigint specimen_id FK, UK
    }
    SPECIMEN_BROWSE_HISTORIES {
        bigint id PK
        bigint user_id FK, UK
        bigint specimen_id FK, UK
    }
    SPECIMEN_INVENTORY_ANOMALIES {
        bigint id PK
        varchar anomaly_no UK
        bigint specimen_id FK
        bigint borrowing_id FK
        bigint borrowing_return_id FK
        bigint created_by FK
        bigint processed_by FK
    }
    SPECIMEN_INVENTORY_LOGS {
        bigint id PK
        varchar operation_no UK
        varchar balance_type UK
        bigint specimen_id FK
        bigint operator_id FK
        bigint borrowing_id FK
        bigint borrowing_lend_id FK
        bigint borrowing_return_id FK
        bigint anomaly_id FK
    }
    VISIT_TIME_SLOTS {
        bigint id PK
    }
    VISIT_CLOSED_DATES {
        bigint id PK
        date closed_date UK
    }
    VISIT_RESERVATIONS {
        bigint id PK
        varchar reservation_no UK
        bigint user_id FK
        bigint time_slot_id FK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
        bigint checked_in_by FK
    }
    SPECIMEN_BORROWINGS {
        bigint id PK
        varchar borrowing_no UK
        bigint user_id FK
        bigint specimen_id FK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
    }
    SPECIMEN_BORROWING_ATTACHMENTS {
        bigint id PK
        bigint borrowing_id FK
    }
    SPECIMEN_BORROWING_LENDS {
        bigint id PK
        bigint borrowing_id FK, UK
        bigint handled_by FK
    }
    SPECIMEN_BORROWING_RETURNS {
        bigint id PK
        bigint borrowing_id FK
        bigint accepted_by FK
    }
    SCIENCE_ARTICLE_CATEGORIES {
        bigint id PK
        varchar name UK
    }
    SCIENCE_ARTICLES {
        bigint id PK
        bigint category_id FK
    }
    SCIENCE_ARTICLE_FAVORITES {
        bigint id PK
        bigint user_id FK, UK
        bigint science_article_id FK, UK
    }
    SCIENCE_ARTICLE_BROWSE_HISTORIES {
        bigint id PK
        bigint user_id FK, UK
        bigint science_article_id FK, UK
    }
    ACTIVITIES {
        bigint id PK
    }
    ACTIVITY_REGISTRATIONS {
        bigint id PK
        bigint activity_id FK, UK
        bigint user_id FK, UK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
        bigint attendance_recorded_by FK
    }
    ANNOUNCEMENTS {
        bigint id PK
    }
    BANNERS {
        bigint id PK
        bigint announcement_id FK
        bigint activity_id FK
        bigint science_article_id FK
        bigint specimen_id FK
    }
    NOTIFICATIONS {
        bigint id PK
        bigint user_id FK
        bigint visit_reservation_id FK
        bigint specimen_borrowing_id FK
        bigint activity_registration_id FK
        varchar dedup_key UK
    }
    OPERATION_LOGS {
        bigint id PK
        bigint admin_user_id FK
    }
    SYSTEM_SETTINGS {
        smallint id PK
    }

    %% 用户与授权
    USERS ||--o{ SPECIMEN_FAVORITES : 收藏标本
    USERS ||--o{ SPECIMEN_BROWSE_HISTORIES : 最近浏览标本
    USERS ||--o{ SCIENCE_ARTICLE_FAVORITES : 收藏文章
    USERS ||--o{ SCIENCE_ARTICLE_BROWSE_HISTORIES : 最近浏览文章
    USERS ||--o{ VISIT_RESERVATIONS : 提交预约
    USERS ||--o{ SPECIMEN_BORROWINGS : 提交借用
    USERS ||--o{ ACTIVITY_REGISTRATIONS : 报名活动
    USERS ||--o{ NOTIFICATIONS : 接收通知
    ADMIN_USERS ||--o{ ADMIN_USER_ROLES : 管理员角色
    ROLES ||--o{ ADMIN_USER_ROLES : 角色成员
    ROLES ||--o{ ROLE_PERMISSION : 角色权限
    PERMISSIONS ||--o{ ROLE_PERMISSION : 权限授权

    %% 管理员经办与审计
    ADMIN_USERS ||--o{ SPECIMEN_INVENTORY_ANOMALIES : 登记异常
    ADMIN_USERS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 处理异常
    ADMIN_USERS ||--o{ SPECIMEN_INVENTORY_LOGS : 操作库存
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 审核预约
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 取消预约
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 到馆登记
    ADMIN_USERS |o--o{ SPECIMEN_BORROWINGS : 审核借用
    ADMIN_USERS |o--o{ SPECIMEN_BORROWINGS : 取消借用
    ADMIN_USERS ||--o{ SPECIMEN_BORROWING_LENDS : 借出经办
    ADMIN_USERS ||--o{ SPECIMEN_BORROWING_RETURNS : 验收归还
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 审核报名
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 取消报名
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 到场登记
    ADMIN_USERS |o--o{ OPERATION_LOGS : 写入日志

    %% 标本与库存
    SPECIMEN_CATEGORIES ||--o{ SPECIMENS : 分类标本
    SPECIMENS ||--o{ SPECIMEN_IMAGES : 图片
    SPECIMENS ||--o{ SPECIMEN_FAVORITES : 被收藏
    SPECIMENS ||--o{ SPECIMEN_BROWSE_HISTORIES : 被浏览
    SPECIMENS ||--o{ SPECIMEN_BORROWINGS : 被借用
    SPECIMENS ||--o{ SPECIMEN_INVENTORY_ANOMALIES : 库存异常
    SPECIMENS ||--o{ SPECIMEN_INVENTORY_LOGS : 库存流水

    %% 借用业务
    SPECIMEN_BORROWINGS ||--o{ SPECIMEN_BORROWING_ATTACHMENTS : 申请附件
    SPECIMEN_BORROWINGS ||--o| SPECIMEN_BORROWING_LENDS : 实际借出
    SPECIMEN_BORROWINGS ||--o{ SPECIMEN_BORROWING_RETURNS : 归还验收
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 借用异常
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 归还异常
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_LOGS : 借用流水
    SPECIMEN_BORROWING_LENDS |o--o{ SPECIMEN_INVENTORY_LOGS : 借出流水
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_LOGS : 归还流水
    SPECIMEN_INVENTORY_ANOMALIES |o--o{ SPECIMEN_INVENTORY_LOGS : 异常流水

    %% 参观预约
    VISIT_TIME_SLOTS ||--o{ VISIT_RESERVATIONS : 时段预约

    %% 科普文章
    SCIENCE_ARTICLE_CATEGORIES ||--o{ SCIENCE_ARTICLES : 文章分类
    SCIENCE_ARTICLES ||--o{ SCIENCE_ARTICLE_FAVORITES : 文章被收藏
    SCIENCE_ARTICLES ||--o{ SCIENCE_ARTICLE_BROWSE_HISTORIES : 文章被浏览

    %% 科普活动
    ACTIVITIES ||--o{ ACTIVITY_REGISTRATIONS : 活动报名

    %% 轮播目标
    ANNOUNCEMENTS |o--o{ BANNERS : 公告目标
    ACTIVITIES |o--o{ BANNERS : 活动目标
    SCIENCE_ARTICLES |o--o{ BANNERS : 文章目标
    SPECIMENS |o--o{ BANNERS : 标本目标

    %% 业务通知
    VISIT_RESERVATIONS |o--o{ NOTIFICATIONS : 预约通知
    SPECIMEN_BORROWINGS |o--o{ NOTIFICATIONS : 借用通知
    ACTIVITY_REGISTRATIONS |o--o{ NOTIFICATIONS : 报名通知
```

**全局图说明：**

- `VISIT_CLOSED_DATES` 独立存在，通过 `closed_date` 与 `visit_date` 做业务日期约束，数据库中没有指向预约表的外键。
- `SYSTEM_SETTINGS` 为单行独立配置，不与任何表建立外键。
- `BANNERS` 的四个目标外键均可空，由 `target_type` 的 CHECK 保证同一行只激活其中一个目标。
- `NOTIFICATIONS` 的三个业务外键均可空，由 `business_type` 的 CHECK 保证同一行只激活一个业务目标。
- `SPECIMEN_INVENTORY_LOGS` 的借用、借出、归还、异常外键可空，按 `change_type` 决定哪些关联必填。
- `SPECIMEN_INVENTORY_ANOMALIES` 的借用申请、归还记录关联可空；`inventory_adjustment` 来源时为空。
- `ADMIN_USERS` 对 `processed_by`、审核、取消、到馆/到场登记等可空外键均为可选父关系；对登记异常、操作库存、借出经办、验收归还等必填外键为必选父关系。

### 3.2 31 张表的键和业务唯一标识对照

| 序号 | 表名 | 主键 | 业务唯一字段/组合唯一 | 主要外键 |
|---:|---|---|---|---|
| 1 | `users` | `id` | `openid`、`unionid`、`phone` 为单列唯一（后两者允许 NULL） | — |
| 2 | `admin_users` | `id` | `username` | — |
| 3 | `roles` | `id` | `code`、`name` | — |
| 4 | `permissions` | `id` | `code` | — |
| 5 | `admin_user_roles` | `id` | `(admin_user_id, role_id)` | `admin_user_id`、`role_id` |
| 6 | `role_permission` | `id` | `(role_id, permission_id)` | `role_id`、`permission_id` |
| 7 | `specimen_categories` | `id` | `code` | — |
| 8 | `specimens` | `id` | `specimen_code` | `category_id` |
| 9 | `specimen_images` | `id` | 部分唯一 `(specimen_id) WHERE is_cover = TRUE` | `specimen_id` |
| 10 | `specimen_favorites` | `id` | `(user_id, specimen_id)` | `user_id`、`specimen_id` |
| 11 | `specimen_browse_histories` | `id` | `(user_id, specimen_id)` | `user_id`、`specimen_id` |
| 12 | `specimen_inventory_anomalies` | `id` | `anomaly_no` | `specimen_id`、`borrowing_id`、`borrowing_return_id`、`created_by`、`processed_by` |
| 13 | `specimen_inventory_logs` | `id` | `(operation_no, balance_type)` | `specimen_id`、`operator_id`、`borrowing_id`、`borrowing_lend_id`、`borrowing_return_id`、`anomaly_id` |
| 14 | `visit_time_slots` | `id` | — | — |
| 15 | `visit_closed_dates` | `id` | 部分唯一 `(closed_date) WHERE deleted_at IS NULL` | — |
| 16 | `visit_reservations` | `id` | `reservation_no`；部分唯一 `(user_id, visit_date, time_slot_id) WHERE status IN ('pending_review','approved')` | `user_id`、`time_slot_id`、`reviewed_by`、`cancelled_by_admin_id`、`checked_in_by` |
| 17 | `specimen_borrowings` | `id` | `borrowing_no` | `user_id`、`specimen_id`、`reviewed_by`、`cancelled_by_admin_id` |
| 18 | `specimen_borrowing_attachments` | `id` | — | `borrowing_id` |
| 19 | `specimen_borrowing_lends` | `id` | `borrowing_id` | `borrowing_id`、`handled_by` |
| 20 | `specimen_borrowing_returns` | `id` | — | `borrowing_id`、`accepted_by` |
| 21 | `science_article_categories` | `id` | `name` | — |
| 22 | `science_articles` | `id` | — | `category_id` |
| 23 | `science_article_favorites` | `id` | `(user_id, science_article_id)` | `user_id`、`science_article_id` |
| 24 | `science_article_browse_histories` | `id` | `(user_id, science_article_id)` | `user_id`、`science_article_id` |
| 25 | `activities` | `id` | — | — |
| 26 | `activity_registrations` | `id` | `(activity_id, user_id)` | `activity_id`、`user_id`、`reviewed_by`、`cancelled_by_admin_id`、`attendance_recorded_by` |
| 27 | `announcements` | `id` | — | — |
| 28 | `banners` | `id` | — | `announcement_id`、`activity_id`、`science_article_id`、`specimen_id` |
| 29 | `notifications` | `id` | `dedup_key` | `user_id`、`visit_reservation_id`、`specimen_borrowing_id`、`activity_registration_id` |
| 30 | `operation_logs` | `id` | — | `admin_user_id` |
| 31 | `system_settings` | `id`（固定为 1） | — | — |

### 3.3 分模块 ER 子图

> 子图用于阅读业务模块，外部实体只显示主键，以保留跨模块外键方向；所有实体的完整键和字段以全局图、3.2 对照表及第五章数据字典为准。

#### 3.3.1 用户与权限 ER 图

```mermaid
erDiagram
    USERS {
        bigint id PK
        varchar openid UK
        varchar phone UK
    }
    ADMIN_USERS {
        bigint id PK
        varchar username UK
    }
    ROLES {
        bigint id PK
        varchar code UK
    }
    PERMISSIONS {
        bigint id PK
        varchar code UK
    }
    ADMIN_USER_ROLES {
        bigint id PK
        bigint admin_user_id FK, UK
        bigint role_id FK, UK
    }
    ROLE_PERMISSION {
        bigint id PK
        bigint role_id FK, UK
        bigint permission_id FK, UK
    }
    ADMIN_USERS ||--o{ ADMIN_USER_ROLES : 分配角色
    ROLES ||--o{ ADMIN_USER_ROLES : 角色成员
    ROLES ||--o{ ROLE_PERMISSION : 角色权限
    PERMISSIONS ||--o{ ROLE_PERMISSION : 权限授权
```

说明：`users` 是独立的小程序用户表；`admin_users` 是独立后台账号表，两者不共享账号表，也不存在外键。后台固定五类内置角色，不能新增或删除角色。

#### 3.3.2 标本与库存 ER 图

```mermaid
erDiagram
    SPECIMEN_CATEGORIES {
        bigint id PK
        varchar code UK
    }
    SPECIMENS {
        bigint id PK
        bigint category_id FK
        varchar specimen_code UK
    }
    SPECIMEN_IMAGES {
        bigint id PK
        bigint specimen_id FK
        boolean is_cover
    }
    SPECIMEN_FAVORITES {
        bigint id PK
        bigint user_id FK, UK
        bigint specimen_id FK, UK
    }
    SPECIMEN_BROWSE_HISTORIES {
        bigint id PK
        bigint user_id FK, UK
        bigint specimen_id FK, UK
    }
    SPECIMEN_INVENTORY_ANOMALIES {
        bigint id PK
        varchar anomaly_no UK
        bigint specimen_id FK
        bigint borrowing_id FK
        bigint borrowing_return_id FK
        bigint created_by FK
        bigint processed_by FK
    }
    SPECIMEN_INVENTORY_LOGS {
        bigint id PK
        varchar operation_no UK
        varchar balance_type UK
        bigint specimen_id FK
        bigint operator_id FK
        bigint borrowing_id FK
        bigint borrowing_lend_id FK
        bigint borrowing_return_id FK
        bigint anomaly_id FK
    }
    USERS {
        bigint id PK
    }
    ADMIN_USERS {
        bigint id PK
    }
    SPECIMEN_BORROWINGS {
        bigint id PK
    }
    SPECIMEN_BORROWING_LENDS {
        bigint id PK
    }
    SPECIMEN_BORROWING_RETURNS {
        bigint id PK
    }
    SPECIMEN_CATEGORIES ||--o{ SPECIMENS : 分类
    SPECIMENS ||--o{ SPECIMEN_IMAGES : 图片
    USERS ||--o{ SPECIMEN_FAVORITES : 收藏
    SPECIMENS ||--o{ SPECIMEN_FAVORITES : 被收藏
    USERS ||--o{ SPECIMEN_BROWSE_HISTORIES : 最近浏览
    SPECIMENS ||--o{ SPECIMEN_BROWSE_HISTORIES : 被浏览
    SPECIMENS ||--o{ SPECIMEN_INVENTORY_ANOMALIES : 库存异常
    SPECIMENS ||--o{ SPECIMEN_INVENTORY_LOGS : 库存流水
    ADMIN_USERS ||--o{ SPECIMEN_INVENTORY_ANOMALIES : 登记异常
    ADMIN_USERS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 处理异常
    ADMIN_USERS ||--o{ SPECIMEN_INVENTORY_LOGS : 库存操作
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 借用异常
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 归还异常
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_LOGS : 借用流水
    SPECIMEN_BORROWING_LENDS |o--o{ SPECIMEN_INVENTORY_LOGS : 借出流水
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_LOGS : 归还流水
    SPECIMEN_INVENTORY_ANOMALIES |o--o{ SPECIMEN_INVENTORY_LOGS : 异常流水
```

说明：封面由 `specimen_images.is_cover` 的部分唯一索引保证每标本最多一张；最近浏览与 `specimens.view_count` 内容累计浏览量相互独立；库存异常和库存流水除关联标本外，还记录业务人员及可空业务来源。

#### 3.3.3 参观预约 ER 图

```mermaid
erDiagram
    VISIT_TIME_SLOTS {
        bigint id PK
    }
    VISIT_CLOSED_DATES {
        bigint id PK
        date closed_date UK
    }
    VISIT_RESERVATIONS {
        bigint id PK
        varchar reservation_no UK
        bigint user_id FK
        bigint time_slot_id FK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
        bigint checked_in_by FK
    }
    USERS {
        bigint id PK
    }
    ADMIN_USERS {
        bigint id PK
    }
    NOTIFICATIONS {
        bigint id PK
    }
    USERS ||--o{ VISIT_RESERVATIONS : 提交预约
    VISIT_TIME_SLOTS ||--o{ VISIT_RESERVATIONS : 时段预约
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 审核预约
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 取消预约
    ADMIN_USERS |o--o{ VISIT_RESERVATIONS : 到馆登记
    VISIT_RESERVATIONS |o--o{ NOTIFICATIONS : 预约通知
```

说明：`visit_closed_dates` 不设预约外键，预约服务按 `visit_date = closed_date` 检查闭馆；预约记录保存时段名称和起止时间快照，避免未来修改时段影响历史展示。

#### 3.3.4 标本借用 ER 图

```mermaid
erDiagram
    SPECIMEN_BORROWINGS {
        bigint id PK
        varchar borrowing_no UK
        bigint user_id FK
        bigint specimen_id FK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
    }
    SPECIMEN_BORROWING_ATTACHMENTS {
        bigint id PK
        bigint borrowing_id FK
    }
    SPECIMEN_BORROWING_LENDS {
        bigint id PK
        bigint borrowing_id FK, UK
        bigint handled_by FK
    }
    SPECIMEN_BORROWING_RETURNS {
        bigint id PK
        bigint borrowing_id FK
        bigint accepted_by FK
    }
    USERS {
        bigint id PK
    }
    SPECIMENS {
        bigint id PK
    }
    ADMIN_USERS {
        bigint id PK
    }
    SPECIMEN_INVENTORY_ANOMALIES {
        bigint id PK
    }
    SPECIMEN_INVENTORY_LOGS {
        bigint id PK
    }
    NOTIFICATIONS {
        bigint id PK
    }
    USERS ||--o{ SPECIMEN_BORROWINGS : 提交申请
    SPECIMENS ||--o{ SPECIMEN_BORROWINGS : 借用标本
    ADMIN_USERS |o--o{ SPECIMEN_BORROWINGS : 审核申请
    ADMIN_USERS |o--o{ SPECIMEN_BORROWINGS : 取消申请
    SPECIMEN_BORROWINGS ||--o{ SPECIMEN_BORROWING_ATTACHMENTS : 证明附件
    SPECIMEN_BORROWINGS ||--o| SPECIMEN_BORROWING_LENDS : 实际借出
    ADMIN_USERS ||--o{ SPECIMEN_BORROWING_LENDS : 借出经办
    SPECIMEN_BORROWINGS ||--o{ SPECIMEN_BORROWING_RETURNS : 归还验收
    ADMIN_USERS ||--o{ SPECIMEN_BORROWING_RETURNS : 验收经办
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 借用异常
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_ANOMALIES : 归还异常
    SPECIMEN_BORROWINGS |o--o{ SPECIMEN_INVENTORY_LOGS : 借用流水
    SPECIMEN_BORROWING_LENDS |o--o{ SPECIMEN_INVENTORY_LOGS : 借出流水
    SPECIMEN_BORROWING_RETURNS |o--o{ SPECIMEN_INVENTORY_LOGS : 归还流水
    SPECIMEN_INVENTORY_ANOMALIES |o--o{ SPECIMEN_INVENTORY_LOGS : 异常流水
    SPECIMEN_BORROWINGS |o--o{ NOTIFICATIONS : 借用通知
```

说明：一笔申请只对应一种标本；可有多附件、零或一次实际借出、多次归还；不存在 `specimen_borrowing_items`。

#### 3.3.5 科普文章 ER 图

```mermaid
erDiagram
    SCIENCE_ARTICLE_CATEGORIES {
        bigint id PK
        varchar name UK
    }
    SCIENCE_ARTICLES {
        bigint id PK
        bigint category_id FK
    }
    SCIENCE_ARTICLE_FAVORITES {
        bigint id PK
        bigint user_id FK, UK
        bigint science_article_id FK, UK
    }
    SCIENCE_ARTICLE_BROWSE_HISTORIES {
        bigint id PK
        bigint user_id FK, UK
        bigint science_article_id FK, UK
    }
    USERS {
        bigint id PK
    }
    BANNERS {
        bigint id PK
    }
    SCIENCE_ARTICLE_CATEGORIES ||--o{ SCIENCE_ARTICLES : 分类
    USERS ||--o{ SCIENCE_ARTICLE_FAVORITES : 收藏文章
    SCIENCE_ARTICLES ||--o{ SCIENCE_ARTICLE_FAVORITES : 被收藏
    USERS ||--o{ SCIENCE_ARTICLE_BROWSE_HISTORIES : 最近浏览
    SCIENCE_ARTICLES ||--o{ SCIENCE_ARTICLE_BROWSE_HISTORIES : 被浏览
    SCIENCE_ARTICLES |o--o{ BANNERS : 文章轮播目标
```

说明：文章不设与标本的强制外键或中间表；相关文章推荐在查询层生成。

#### 3.3.6 科普活动 ER 图

```mermaid
erDiagram
    ACTIVITIES {
        bigint id PK
    }
    ACTIVITY_REGISTRATIONS {
        bigint id PK
        bigint activity_id FK, UK
        bigint user_id FK, UK
        bigint reviewed_by FK
        bigint cancelled_by_admin_id FK
        bigint attendance_recorded_by FK
    }
    USERS {
        bigint id PK
    }
    ADMIN_USERS {
        bigint id PK
    }
    NOTIFICATIONS {
        bigint id PK
    }
    BANNERS {
        bigint id PK
    }
    ACTIVITIES ||--o{ ACTIVITY_REGISTRATIONS : 活动报名
    USERS ||--o{ ACTIVITY_REGISTRATIONS : 报名用户
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 审核报名
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 取消报名
    ADMIN_USERS |o--o{ ACTIVITY_REGISTRATIONS : 到场登记
    ACTIVITY_REGISTRATIONS |o--o{ NOTIFICATIONS : 报名通知
    ACTIVITIES |o--o{ BANNERS : 活动轮播目标
```

说明：同一用户与同一活动组合唯一；占用名额状态为 `pending_review`、`approved`、`attended`、`no_show`，不另建名额表或报名流水表。

#### 3.3.7 公告、轮播、通知及系统配置 ER 图

```mermaid
erDiagram
    ANNOUNCEMENTS {
        bigint id PK
    }
    BANNERS {
        bigint id PK
        bigint announcement_id FK
        bigint activity_id FK
        bigint science_article_id FK
        bigint specimen_id FK
    }
    NOTIFICATIONS {
        bigint id PK
        bigint user_id FK
        bigint visit_reservation_id FK
        bigint specimen_borrowing_id FK
        bigint activity_registration_id FK
        varchar dedup_key UK
    }
    OPERATION_LOGS {
        bigint id PK
        bigint admin_user_id FK
    }
    SYSTEM_SETTINGS {
        smallint id PK
    }
    USERS {
        bigint id PK
    }
    ADMIN_USERS {
        bigint id PK
    }
    ACTIVITIES {
        bigint id PK
    }
    SCIENCE_ARTICLES {
        bigint id PK
    }
    SPECIMENS {
        bigint id PK
    }
    VISIT_RESERVATIONS {
        bigint id PK
    }
    SPECIMEN_BORROWINGS {
        bigint id PK
    }
    ACTIVITY_REGISTRATIONS {
        bigint id PK
    }
    ANNOUNCEMENTS |o--o{ BANNERS : 公告目标
    ACTIVITIES |o--o{ BANNERS : 活动目标
    SCIENCE_ARTICLES |o--o{ BANNERS : 文章目标
    SPECIMENS |o--o{ BANNERS : 标本目标
    USERS ||--o{ NOTIFICATIONS : 接收通知
    VISIT_RESERVATIONS |o--o{ NOTIFICATIONS : 预约通知
    SPECIMEN_BORROWINGS |o--o{ NOTIFICATIONS : 借用通知
    ACTIVITY_REGISTRATIONS |o--o{ NOTIFICATIONS : 报名通知
    ADMIN_USERS |o--o{ OPERATION_LOGS : 写入日志
```

说明：`system_settings` 为独立单行配置，不与其他表建立外键；轮播严格使用五种跳转类型，通知仅自动生成站内消息。

### 3.4 跨模块关系追踪说明

- 用户模块通过 `users.id` 被收藏、最近浏览、预约、借用、活动报名和通知引用；通过 `admin_users.id` 被审核、取消、经办、验收、异常处理、库存操作和日志引用。
- 标本模块是整个展示、收藏、浏览、借用、库存异常和库存流水的中心；文章和活动只通过 `banners` 弱目标外键与标本并列，不与标本建立直接业务关系。
- 借用模块与库存模块通过 `specimen_inventory_anomalies`、`specimen_inventory_logs` 的借用/借出/归还外键相互追溯。
- 预约、活动报名、借用业务通过 `notifications` 的三个可空业务外键与站内通知连接。
- 公告、活动、文章、标本四个目标表通过 `banners` 的类型化可空外键与轮播连接。
- 所有跨模块外键的完整基数、可空性和删除策略见第六章 6.1。

---

## 四、重点复杂业务关系说明

### 4.1 标本库存与库存流水

**当前库存与历史**

- `specimens` 保存当前四个库存计数：`total_quantity`、`available_quantity`、`borrowed_quantity`、`abnormal_pending_quantity`。
- 四个指标始终满足：
  `total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`
- `specimen_inventory_logs` 保存每一次指标变化历史；`specimen_inventory_anomalies` 保存损坏待修复/已修复/已报废和丢失已登记事实。
- 当前库存计数只能在库存服务事务中更新，不能由普通编辑接口直接覆盖。

**库存流水分组与防止重复**

- 一次业务操作可以改变多个库存指标，使用同一个 `operation_no` 分组，每行只记录一个 `balance_type`。
- 组合唯一约束 `uq_inventory_logs_operation_balance(operation_no, balance_type)` 防止同一操作分组重复记录同一库存指标。
- 该唯一约束只防止重复指标，不保证一个操作所需的全部指标流水已经齐全。
- 库存服务层必须按业务操作检查并写齐全部指标流水；库存更新和全部流水必须在同一事务中完成，任一失败整体回滚。
- 每条流水必须满足 `after_quantity = before_quantity + quantity_delta`，且变动方向符合既定库存变化矩阵。

**异常状态与库存变化**

| 异常类型 | 状态 | 库存处理 | 处理字段 |
|---|---|---|---|
| 损坏 | `pending_repair` | 借出减少，异常待处理增加 | `reason` 必填；处理人、处理时间、处理说明为空 |
| 损坏 | `repaired` | 异常待处理减少，可借增加 | `reason` 和处理人、处理时间、处理说明均必填 |
| 损坏 | `scrapped` | 异常待处理减少，馆藏总量减少 | `reason` 和处理人、处理时间、处理说明均必填 |
| 丢失 | `registered` | 借出减少，馆藏总量减少；不计入异常待处理 | `reason` 必填；处理人、处理时间、处理说明为空，不进入修复/报废流程 |

库存流水可关联 `borrowing_id`、`borrowing_lend_id`、`borrowing_return_id`、`anomaly_id` 追溯业务来源；对账仅使用现有业务表和流水表，不新增业务表。

### 4.2 标本借用业务关系

| 表 | 职责 | 与申请的关系 |
|---|---|---|
| `specimen_borrowings` | 借用申请、审核、取消和当前状态 | 主实体；只关联一个 `specimen_id` |
| `specimen_borrowing_attachments` | 多份证明材料元数据 | N:1 申请，一笔申请可多附件 |
| `specimen_borrowing_lends` | 实际借出数量、时间、经办人 | 1:0..1 申请，`borrowing_id` 唯一 |
| `specimen_borrowing_returns` | 每次完好/损坏/丢失归还验收 | 1:N 申请，支持多次部分归还 |
| `specimen_inventory_anomalies` | 损坏、丢失等异常 | 可空关联申请和具体归还记录 |
| `specimen_inventory_logs` | 实际库存变化明细 | 按借用、借出、归还、异常关联 |

借用闭环：

1. 提交申请只检查标本允许借用和当前可借数量，不扣库存。
2. 审核通过后状态为 `pending_lend`，不扣库存。
3. 实际借出时校验 `0 < actual_quantity <= request_quantity` 且不超过当时可借库存，创建唯一借出记录后扣减可借数量、增加借出数量并写流水。
4. 归还按完好、损坏、丢失分别记录，三类之和不得超过剩余未还数量；完好归还恢复可借，损坏归还进入异常待处理，丢失直接减少馆藏总量。
5. 一笔申请可多次归还，全部处理完成才变为 `returned`；逾期为日期和剩余未还数量派生的标签，不是独立状态。

### 4.3 参观预约与活动报名关系

**参观预约**

- `visit_time_slots` 1:N `visit_reservations`；预约保存时段名称和起止时间快照。
- `visit_closed_dates` 不设外键，仅按日期逻辑校验闭馆。
- 有效占用状态为 `pending_review`、`approved`；部分唯一索引保证同一用户同日期同时间段最多一条有效预约。
- `rejected`、`cancelled` 释放名额；`completed` 保留历史到馆结果。
- 剩余名额通过锁定时间段行后，按具体日期聚合有效预约人数计算，不新增每日名额表。

**活动报名**

- `activities` 1:N `activity_registrations`，活动与用户组合唯一。
- 占用名额状态：`pending_review`、`approved`、`attended`、`no_show`；不占用：`rejected`、`cancelled`。
- 提交报名先锁活动行，校验报名窗口、名额和用户唯一，再创建记录；容量调整不得低于当前已占用名额。
- `attended`、`no_show` 是历史占用结果，不能当成可释放名额；活动不设报名人数计数器表。

### 4.4 权限与超级管理员保护

- `admin_users` 与 `roles` 通过 `admin_user_roles` 形成多对多；`roles` 与 `permissions` 通过 `role_permission` 形成多对多。
- `roles` 固定五类：`super_admin`、`specimen_admin`、`reservation_admin`、`borrowing_admin`、`content_admin`，不新增自定义角色表。
- `super_admin` 角色行固定不可删除，同时作为所有保护性操作的统一锁定对象。
- 保护操作按“`super_admin` 角色行 → 其他角色按 id → 权限项按 id → 管理员按 id → 关联记录”的顺序加锁，在同一事务中检查并写入。
- 至少保留一名 `status='active'` 且关联 `super_admin` 的管理员；`super_admin` 核心权限不能被 `role_permission` 批量调整移除。

### 4.5 通知与轮播目标关系

**通知**

- `notifications.user_id` 必填，业务关联为 `visit_reservation_id`、`specimen_borrowing_id`、`activity_registration_id` 三个可空外键之一。
- `business_type` 与外键必须严格匹配；通知类型与业务类型一一对应，通过 CHECK 和服务层共同保证。
- `dedup_key` 全局唯一，确保同一用户、同一业务、同一通知类型只生成一次；首次逾期提醒使用 `borrowing_overdue_first`，不重复生成。
- `read_at IS NULL` 表示未读，不设冗余 `is_read` 字段；无管理员群发和微信订阅消息字段。

**轮播**

- `banners` 使用 `target_type` + 四个可空外键：`announcement_id`、`activity_id`、`science_article_id`、`specimen_id`。
- `none` 时四个外键全空；其他四种类型仅对应目标非空，CHECK 保证一致性。
- 不设置预约页跳转类型，不使用未校验的任意目标字符串。

### 4.6 最近浏览与内容浏览量

- `specimen_browse_histories`、`science_article_browse_histories` 保存登录用户的最近浏览记录，用户与目标组合唯一，重复浏览更新 `last_viewed_at` 并递增个人浏览次数。
- `specimens.view_count`、`science_articles.view_count` 保存内容累计浏览量，不从最近浏览记录行数推算。
- 清空个人最近浏览只删除用户自己的记录，不回减内容累计浏览量；不新增浏览事件明细表。

## 五、完整数据字典

> 本章 31 张表的字段名称、类型、NULL、默认值、主键、外键、唯一、CHECK 和索引均从第二阶段正式报告逐项转录。每张表在字段表后列出表级约束与索引；业务执行层级和复杂规则见第四章及第六章。

### 5.1 用户与权限模块数据字典

#### 1. `users` 小程序用户表

- **所属模块：** 用户与权限
- **表用途：** 保存微信小程序用户身份、个人资料、手机号、账号状态和最近登录时间。
- **核心说明：** 普通用户与后台管理员为独立账号体系；手机号允许为空且仅在绑定时唯一；学号/工号不设全局唯一；不设专业字段；用户不做物理删除。
- **主要关系：** 1:N 收藏、最近浏览、预约、借用、活动报名、通知。
- **Eloquent：** `App\Models\User`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 用户内部标识 |
| `openid` | 微信 OpenID | `VARCHAR(64)` | 否 | — | 否 | — | 是 | 非空 | `uq_users_openid` | 小程序用户唯一身份 |
| `unionid` | 微信 UnionID | `VARCHAR(64)` | 是 | — | 否 | — | 是 | — | `uq_users_unionid` | 开放平台统一身份；允许多个 NULL |
| `avatar_url` | 头像地址 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 头像文件 URL 或存储路径 |
| `nickname` | 微信昵称 | `VARCHAR(100)` | 是 | — | 否 | — | — | — | — | 用户展示昵称 |
| `real_name` | 真实姓名 | `VARCHAR(50)` | 是 | — | 否 | — | — | — | `idx_users_real_name` | 用户自行填写，后台可按姓名检索 |
| `identity_type` | 用户身份 | `VARCHAR(20)` | 是 | — | 否 | — | — | `student`/`teacher`/`other_campus` | — | 对应学生、教师、其他校园人员 |
| `student_staff_no` | 学号/工号 | `VARCHAR(50)` | 是 | — | 否 | — | 否 | — | `idx_users_student_staff_no` | 自行填写，不做全局唯一 |
| `college` | 所属学院 | `VARCHAR(100)` | 是 | — | 否 | — | — | — | — | 不设专业字段 |
| `phone` | 手机号 | `VARCHAR(20)` | 是 | — | 否 | — | 是 | — | `uq_users_phone` | 绑定后唯一；多个未绑定 NULL 合法 |
| `status` | 账号状态 | `VARCHAR(16)` | 否 | `'active'` | 否 | — | — | `active`/`disabled` | `idx_users_status_created` | 禁用用户不删除历史 |
| `last_login_at` | 最近登录时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | — | 最近一次微信登录成功时间 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 注册时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 资料更新时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：无。
- 唯一：`uq_users_openid(openid)`、`uq_users_unionid(unionid)`、`uq_users_phone(phone)`；PostgreSQL 唯一约束允许多个 NULL。
- CHECK：`openid`、`status`、`identity_type` 等状态/编码有效；必填字符字段非空；完整字段约束以第二阶段定义为准。
- 索引：`idx_users_real_name(real_name)`、`idx_users_student_staff_no(student_staff_no)`、`idx_users_status_created(status, created_at DESC)`。
- 说明：手机号验证码使用 Laravel Cache，不建立验证码表；用户禁用代替删除。

#### 2. `admin_users` 后台管理员表

- **所属模块：** 用户与权限
- **表用途：** 保存后台登录账号、密码哈希、账号状态、首次改密标记和最近登录时间。
- **核心说明：** 管理员账号由超级管理员创建；禁用代替物理删除；超级管理员保护通过事务和统一角色锁实现。
- **主要关系：** 通过 `admin_user_roles` 与角色多对多；1:N 审核、经办、验收、异常处理、库存操作和操作日志。
- **Eloquent：** `App\Models\AdminUser`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 管理员内部标识 |
| `username` | 登录账号 | `VARCHAR(64)` | 否 | — | 否 | — | 是 | 非空 | `uq_admin_users_username` | 工号或后台分配账号 |
| `name` | 管理员姓名 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | `idx_admin_users_name` | 显示与日志快照 |
| `password_hash` | 密码哈希 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | Laravel 密码哈希，不存明文 |
| `phone` | 联系电话 | `VARCHAR(20)` | 是 | — | 否 | — | — | — | — | 后台联系信息 |
| `status` | 账号状态 | `VARCHAR(16)` | 否 | `'active'` | 否 | — | — | `active`/`disabled` | `idx_admin_users_status` | 禁用代替物理删除 |
| `must_change_password` | 必须修改密码 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | — | 新建或重置密码后为 TRUE |
| `last_login_at` | 最近登录时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | — | 成功登录时更新 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：无。
- 唯一：`uq_admin_users_username(username)`。
- CHECK：`username`、`name`、`password_hash` 非空；`status` 仅 `active`/`disabled`。
- 索引：`idx_admin_users_status(status)`、`idx_admin_users_name(name)`。
- 超级管理员保护：停用管理员、调整管理员角色、修改权限矩阵时，以固定 `super_admin` 角色行作为统一串行锁；同事务内校验调整后至少保留一名 `status='active'` 且关联 `super_admin` 的管理员。锁顺序见第四章 4.4 与第二阶段 10.6。
- 认证：不设置 `remember_token`；Sanctum 令牌由 `personal_access_tokens` 管理。

#### 3. `roles` 后台角色表

- **所属模块：** 用户与权限
- **表用途：** 保存固定五类内置角色及显示顺序。
- **核心说明：** 不允许新增自定义角色，不允许删除内置角色；`super_admin` 行是超级管理员保护操作的固定锁对象。
- **主要关系：** 通过 `admin_user_roles` 关联管理员；通过 `role_permission` 关联权限。
- **Eloquent：** `App\Models\Role`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 角色标识 |
| `code` | 角色编码 | `VARCHAR(32)` | 否 | — | 否 | — | 是 | 仅五种固定编码 | `uq_roles_code` | 程序授权和超级管理员保护依据 |
| `name` | 角色名称 | `VARCHAR(50)` | 否 | — | 否 | — | 是 | 非空 | `uq_roles_name` | 中文显示名 |
| `description` | 职责说明 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 角色职责 |
| `sort_order` | 显示顺序 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 后台列表排序 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 初始化时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：无。
- 唯一：`uq_roles_code(code)`、`uq_roles_name(name)`。
- CHECK：`code` 只允许 `super_admin`、`specimen_admin`、`reservation_admin`、`borrowing_admin`、`content_admin`；`name` 非空；`sort_order >= 0`。
- 索引：唯一索引满足编码和名称查询；不另建普通索引。
- 说明：初始化写入五条固定记录；不提供角色新增、删除 API；`super_admin` 角色行不可删除。

#### 4. `permissions` 权限项表

- **所属模块：** 用户与权限
- **表用途：** 保存按模块划分的菜单权限与功能操作权限，用于角色权限矩阵。
- **核心说明：** 权限编码全局唯一，权限分为 `menu` 和 `action` 两类；不设计数据范围权限。
- **主要关系：** 通过 `role_permission` 与角色多对多。
- **Eloquent：** `App\Models\Permission`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 权限标识 |
| `code` | 权限编码 | `VARCHAR(100)` | 否 | — | 否 | — | 是 | 非空 | `uq_permissions_code` | 如 `specimen.view`、`specimen.update` |
| `name` | 权限名称 | `VARCHAR(100)` | 否 | — | 否 | — | — | 非空 | — | 权限矩阵显示名 |
| `module` | 所属模块 | `VARCHAR(40)` | 否 | — | 否 | — | — | 非空 | `idx_permissions_module_sort` | 数据仪表盘、标本、预约、借用、内容、系统等 |
| `permission_type` | 权限类型 | `VARCHAR(12)` | 否 | — | 否 | — | — | `menu`/`action` | — | 区分菜单可见和操作权限 |
| `description` | 权限说明 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 权限用途 |
| `sort_order` | 显示顺序 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | 随模块组合索引 | 权限矩阵行顺序 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：无。
- 唯一：`uq_permissions_code(code)`。
- CHECK：`permission_type` 仅 `menu`/`action`；`sort_order >= 0`；`code`、`name`、`module` 非空。
- 索引：`idx_permissions_module_sort(module, sort_order)` 支持权限矩阵按模块排序展示。

#### 5. `admin_user_roles` 管理员角色关联表

- **所属模块：** 用户与权限
- **表用途：** 表达管理员与固定角色的多对多关系。
- **核心说明：** 同一管理员与同一角色不能重复关联；角色分配变化需受超级管理员保护规则约束。
- **主要关系：** N:1 `admin_users`；N:1 `roles`。
- **Eloquent：** `App\Models\AdminUserRole`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 关联记录标识 |
| `admin_user_id` | 管理员 ID | `BIGINT` | 否 | — | 否 | `admin_users.id` | 组合唯一 | — | `uq_admin_user_roles_pair` 首列 | 被分配角色的管理员 |
| `role_id` | 角色 ID | `BIGINT` | 否 | — | 否 | `roles.id` | 组合唯一 | — | `uq_admin_user_roles_pair`、`idx_admin_user_roles_role` | 分配的内置角色 |
| `created_at` | 分配时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 授权时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：`admin_user_id → admin_users.id`，`ON DELETE CASCADE`，`ON UPDATE NO ACTION`；`role_id → roles.id`，`ON DELETE RESTRICT`，`ON UPDATE NO ACTION`。
- 唯一：`uq_admin_user_roles_pair(admin_user_id, role_id)`。
- 索引：`idx_admin_user_roles_role(role_id)`；组合唯一索引首列支持按管理员查询。
- 说明：修改角色分配时遵循超级管理员保护锁顺序，不得移除最后一名有效超级管理员的 `super_admin` 角色。

#### 6. `role_permission` 角色权限关联表

- **所属模块：** 用户与权限
- **表用途：** 表达角色与权限的多对多关系，支撑角色权限矩阵。
- **核心说明：** 同一角色与同一权限不能重复授权；批量调整需在事务中整体提交，不得移除超级管理员核心权限。
- **主要关系：** N:1 `roles`；N:1 `permissions`。
- **Eloquent：** `App\Models\RolePermission`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 关联记录标识 |
| `role_id` | 角色 ID | `BIGINT` | 否 | — | 否 | `roles.id` | 组合唯一 | — | `uq_role_permission_pair` 首列 | 被授权角色 |
| `permission_id` | 权限 ID | `BIGINT` | 否 | — | 否 | `permissions.id` | 组合唯一 | — | `uq_role_permission_pair`、`idx_role_permission_permission` | 授予的权限 |
| `created_at` | 授权时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 权限授予时间 |

**表级约束与索引：**

- 主键：`id`。
- 外键：`role_id → roles.id`、`permission_id → permissions.id`，均 `ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- 唯一：`uq_role_permission_pair(role_id, permission_id)`。
- 索引：`idx_role_permission_permission(permission_id)`；组合唯一索引首列支持按角色读取权限。
- 说明：超级管理员核心权限受保护；角色权限批量更新按统一锁顺序执行并整体提交或回滚。

### 5.2 标本与库存模块数据字典

#### 7. `specimen_categories` 标本分类表

- **所属模块：** 标本与库存
- **表用途：** 保存标本一级分类、编码、封面、描述、排序和启用状态。
- **核心说明：** 分类为平面结构，不设父级；存在标本引用时禁止删除，只能禁用；不设软删除。
- **主要关系：** 1:N `specimens`。
- **Eloquent：** `App\Models\SpecimenCategory`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 分类标识 |
| `name` | 分类名称 | `VARCHAR(100)` | 否 | — | 否 | — | — | 非空 | — | 如植物标本、昆虫标本 |
| `code` | 分类编码 | `VARCHAR(32)` | 否 | — | 否 | — | 是 | 非空 | `uq_specimen_categories_code` | 分类业务编码，全局唯一 |
| `image_path` | 分类图片 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 分类封面存储路径 |
| `description` | 分类描述 | `TEXT` | 是 | — | 否 | — | — | — | — | 分类介绍 |
| `sort_order` | 排序值 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_specimen_categories_sort` | 升序展示 |
| `is_enabled` | 是否启用 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | `idx_specimen_categories_sort` | 禁用后不再允许新增该分类标本 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |

**表级约束与索引：**

- 主键：`id`；唯一：`uq_specimen_categories_code(code)`。
- 索引：`idx_specimen_categories_sort(is_enabled, sort_order)`。
- CHECK：名称/编码非空、排序非负。
- 删除保护：服务层先检查是否存在引用该分类的 `specimens`；存在则拒绝删除并提示改用禁用。

#### 8. `specimens` 标本表

- **所属模块：** 标本与库存
- **表用途：** 保存标本档案、展示状态、允许借用开关、四个当前库存计数和内容累计浏览量。
- **核心说明：** 四个库存计数必须满足恒等式；当前库存只能在库存事务中修改；历史由异常和流水表保存；软删除保留历史。
- **主要关系：** N:1 分类；1:N 图片、收藏、最近浏览、借用申请、异常、流水；被轮播图可选引用。
- **Eloquent：** `App\Models\Specimen`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 标本内部标识 |
| `category_id` | 所属分类 | `BIGINT` | 否 | — | 否 | `specimen_categories.id` | — | — | `idx_specimens_category` | 标本必须属于一个分类 |
| `specimen_code` | 标本编号 | `VARCHAR(40)` | 否 | — | 否 | — | 是 | 非空 | `uq_specimens_code` | 对外的唯一馆藏编号 |
| `name` | 标本中文名称 | `VARCHAR(120)` | 否 | — | 否 | — | — | 非空 | `idx_specimens_name` | 列表和检索主名称 |
| `scientific_name` | 学名/拉丁名 | `VARCHAR(200)` | 是 | — | 否 | — | — | — | — | 允许部分标本暂缺 |
| `aliases` | 别名 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 多个别名以顿号或逗号分隔展示 |
| `collection_location` | 采集地点 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 标本采集或来源地点 |
| `collection_date` | 采集日期 | `DATE` | 是 | — | 否 | — | — | — | — | 历史日期只到日 |
| `collector` | 采集人员 | `VARCHAR(100)` | 是 | — | 否 | — | — | — | — | 采集人说明 |
| `specimen_source` | 标本来源 | `VARCHAR(150)` | 是 | — | 否 | — | — | — | — | 采集、捐赠、交换等文字说明 |
| `morphology` | 形态特征 | `TEXT` | 是 | — | 否 | — | — | — | — | 形态描述 |
| `science_value` | 科学价值 | `TEXT` | 是 | — | 否 | — | — | — | — | 科研与教学价值 |
| `popular_intro` | 科普介绍 | `TEXT` | 是 | — | 否 | — | — | — | — | 面向普通用户的介绍 |
| `preservation_method` | 保存方式 | `VARCHAR(100)` | 是 | — | 否 | — | — | — | — | 压制、浸制、针插等 |
| `storage_location` | 保存位置 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 馆内库位或展柜 |
| `total_quantity` | 馆藏总量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 当前在馆总量，不含丢失和报废核销 |
| `available_quantity` | 可借数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_specimens_borrowable` | 当前可借库存 |
| `borrowed_quantity` | 借出数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 当前借出未处理数量 |
| `abnormal_pending_quantity` | 异常待处理数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 损坏待修复数量；不含已登记丢失 |
| `allow_borrow` | 是否允许借用 | `BOOLEAN` | 否 | `FALSE` | 否 | — | — | — | `idx_specimens_borrowable` | 唯一借用策略开关，不设三档策略 |
| `display_status` | 展示状态 | `VARCHAR(16)` | 否 | `'draft'` | 否 | — | — | `draft`/`published`/`offline` | `idx_specimens_public_list` | 草稿、已发布、已下架 |
| `view_count` | 内容累计浏览量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_specimens_hot` | 标本详情内容浏览量，不等同浏览记录行数 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_specimens_public_list` | 创建时间，也用于最新入馆排序 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分索引条件 | 作废/软删除标记，保留历史关联 |

**表级约束与索引：**

- 主键：`id`；外键：`category_id → specimen_categories.id`，`ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- 唯一：`uq_specimens_code(specimen_code)`。
- 核心 CHECK：`total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`，四项均 `>= 0`；名称、编号非空。
- 封面：不在本表重复保存路径，由 `specimen_images` 中 `is_cover = TRUE` 的部分唯一索引表示。
- 索引：`idx_specimens_category(category_id)`、`idx_specimens_public_list(display_status, category_id, created_at DESC) WHERE deleted_at IS NULL`、`idx_specimens_borrowable(display_status, allow_borrow, available_quantity) WHERE deleted_at IS NULL`、`idx_specimens_hot(view_count DESC) WHERE display_status = 'published' AND deleted_at IS NULL`、`idx_specimens_name(name)`。
- 说明：四个库存计数只能由库存事务更新；`deleted_at` 非空标本在业务层禁止展示和新增借用。

#### 9. `specimen_images` 标本图片表

- **所属模块：** 标本与库存
- **表用途：** 保存一个标本的多张图片、排序和封面标识。
- **核心说明：** 每个标本最多一张 `is_cover = TRUE` 的封面图；图片文件存放于统一文件存储，本表只存路径和元数据。
- **主要关系：** N:1 `specimens`。
- **Eloquent：** `App\Models\SpecimenImage`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 图片记录标识 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | — | — | `idx_specimen_images_order` | 所属标本 |
| `image_path` | 图片路径 | `VARCHAR(500)` | 否 | — | 否 | — | — | 非空 | — | 图片存储路径或 URL |
| `original_name` | 原始文件名 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 上传文件名 |
| `mime_type` | 文件类型 | `VARCHAR(100)` | 否 | — | 否 | — | — | 非空 | — | 服务层限制图片 MIME |
| `file_size_bytes` | 文件大小 | `BIGINT` | 否 | — | 否 | — | — | `> 0` | — | 字节数，用于上传限制 |
| `sort_order` | 图片排序 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_specimen_images_order` | 升序展示 |
| `is_cover` | 是否封面 | `BOOLEAN` | 否 | `FALSE` | 否 | — | — | — | `uq_specimen_images_cover` | 每个标本最多一个 TRUE |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 上传时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 排序/封面变更时间 |

**表级约束与索引：**

- 主键：`id`；外键：`specimen_id → specimens.id`，`ON DELETE CASCADE`、`ON UPDATE NO ACTION`。
- 部分唯一索引：`uq_specimen_images_cover(specimen_id) WHERE is_cover = TRUE`。
- 索引：`idx_specimen_images_order(specimen_id, sort_order)`。
- CHECK：路径/类型非空、文件大小 `> 0`、排序非负。
- 说明：设置新封面时在同一事务中先取消旧封面，再设置新封面。

#### 10. `specimen_favorites` 标本收藏表

- **所属模块：** 标本与库存
- **表用途：** 保存用户当前收藏的标本。
- **核心说明：** 用户与标本组合唯一；取消收藏删除当前记录，不保存取消历史。
- **主要关系：** N:1 `users`；N:1 `specimens`。
- **Eloquent：** `App\Models\SpecimenFavorite`；`UPDATED_AT = null`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 收藏记录标识 |
| `user_id` | 用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | 组合唯一 | — | `uq_specimen_favorites_pair`、`idx_specimen_favorites_user_time` | 收藏用户 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | 组合唯一 | — | `uq_specimen_favorites_pair`、`idx_specimen_favorites_specimen` | 被收藏标本 |
| `created_at` | 收藏时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_specimen_favorites_user_time` | 我的收藏按时间倒序 |

**表级约束与索引：**

- 主键：`id`。
- 外键：`user_id → users.id`、`specimen_id → specimens.id`，均 `ON DELETE CASCADE`、`ON UPDATE NO ACTION`（当前状态关系）。
- 唯一：`uq_specimen_favorites_pair(user_id, specimen_id)`。
- 索引：`idx_specimen_favorites_user_time(user_id, created_at DESC)`、`idx_specimen_favorites_specimen(specimen_id)`。

#### 11. `specimen_browse_histories` 标本最近浏览表

- **所属模块：** 标本与库存
- **表用途：** 保存登录用户最近浏览过的标本。
- **核心说明：** 同用户同标本只保留一条，重复浏览更新时间和个人浏览次数；不等同于 `specimens.view_count`。
- **主要关系：** N:1 `users`；N:1 `specimens`。
- **Eloquent：** `App\Models\SpecimenBrowseHistory`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 浏览记录标识 |
| `user_id` | 用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | 组合唯一 | — | `uq_specimen_browse_user_specimen`、`idx_specimen_browse_user_time` | 登录用户 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | 组合唯一 | — | `uq_specimen_browse_user_specimen`、`idx_specimen_browse_specimen` | 被浏览标本 |
| `last_viewed_at` | 最近浏览时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_specimen_browse_user_time` | 每次浏览更新为当前时间 |
| `view_count` | 个人浏览次数 | `INTEGER` | 否 | `1` | 否 | — | — | `>= 1` | — | 仅该用户对标本的次数，不是内容总浏览量 |
| `created_at` | 首次记录时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 该用户首次浏览 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新最近时间/次数 |

**表级约束与索引：**

- 主键：`id`。
- 外键：`user_id → users.id`、`specimen_id → specimens.id`，均 `ON DELETE CASCADE`、`ON UPDATE NO ACTION`。
- 唯一：`uq_specimen_browse_user_specimen(user_id, specimen_id)`。
- 索引：`idx_specimen_browse_user_time(user_id, last_viewed_at DESC)`、`idx_specimen_browse_specimen(specimen_id)`。
- CHECK：`view_count >= 1`。
- 说明：重复浏览幂等更新 `last_viewed_at`、`view_count + 1`；清空个人记录不修改 `specimens.view_count`。

#### 12. `specimen_inventory_anomalies` 标本库存异常表

- **所属模块：** 标本与库存
- **表用途：** 保存损坏、丢失及库存盘点转入待修复产生的异常事实和处理历史。
- **核心说明：** 损坏与丢失使用不同状态语义；丢失不计入异常待处理；异常状态和处理字段由 CHECK 约束。
- **主要关系：** N:1 `specimens`、创建/处理管理员；可空 N:1 借用申请、归还记录；1:N 库存流水。
- **Eloquent：** `App\Models\SpecimenInventoryAnomaly`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 异常标识 |
| `anomaly_no` | 异常单号 | `VARCHAR(32)` | 否 | — | 否 | — | 是 | 非空 | `uq_specimen_inventory_anomalies_no` | 对外展示的唯一编号，如 ABN 前缀 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | — | — | `idx_inventory_anomalies_specimen_status` | 异常所属标本 |
| `borrowing_id` | 借用申请 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowings.id` | — | 按来源条件必填 | `idx_inventory_anomalies_borrowing` | 借用归还产生时记录 |
| `borrowing_return_id` | 归还记录 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowing_returns.id` | — | 按来源条件必填 | `idx_inventory_anomalies_return` | 对应哪一次归还验收 |
| `source_type` | 异常来源 | `VARCHAR(24)` | 否 | — | 否 | — | — | `borrow_return`/`inventory_adjustment` | `idx_inventory_anomalies_type_status` | 借用归还或盘点调整 |
| `anomaly_type` | 异常类型 | `VARCHAR(16)` | 否 | — | 否 | — | — | `damaged`/`lost` | `idx_inventory_anomalies_type_status` | 损坏或丢失 |
| `status` | 处理状态 | `VARCHAR(24)` | 否 | — | 否 | — | — | `pending_repair`/`repaired`/`scrapped`/`registered` | `idx_inventory_anomalies_specimen_status` | 与异常类型组合受限 |
| `quantity` | 异常数量 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | — | 本异常记录涉及数量 |
| `reason` | 异常登记原因 | `TEXT` | 否 | — | 否 | — | — | 非空 | — | 异常登记时必须填写；损坏、丢失和转入待修复均适用 |
| `created_by` | 创建人 | `BIGINT` | 否 | — | 否 | `admin_users.id` | — | — | — | 登记异常的经办人 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_inventory_anomalies_created_at` | 登记时间 |
| `processed_by` | 处理人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 仅损坏 `repaired/scrapped` 必填 | — | 修复或报废经办人；`pending_repair`、`registered` 必须为空 |
| `processed_at` | 处理时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 仅损坏 `repaired/scrapped` 必填 | — | 修复或报废时间；`pending_repair`、`registered` 必须为空 |
| `processing_note` | 处理说明 | `TEXT` | 是 | — | 否 | — | — | 仅损坏 `repaired/scrapped` 必填 | — | 修复/报废原因及结果；`pending_repair`、`registered` 必须为空 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 状态变更时间 |

**表级约束与索引：**

- 主键：`id`；外键：`specimen_id → specimens.id`、`admin_users` 相关外键均 `ON DELETE RESTRICT`，`ON UPDATE NO ACTION`。
- 唯一：`uq_specimen_inventory_anomalies_no(anomaly_no)`。
- CHECK：`quantity > 0`；`reason` 所有记录必填；类型/状态只允许 `damaged+pending_repair`、`damaged+repaired`、`damaged+scrapped`、`lost+registered`。
- CHECK：`pending_repair` 与 `registered` 的 `processed_by`、`processed_at`、`processing_note` 全为空；`repaired`、`scrapped` 三项全非空。
- 来源：`borrow_return` 时借用和归还外键均非空；`inventory_adjustment` 时两者为空；`lost` 只能来源于 `borrow_return`。
- 索引：`idx_inventory_anomalies_specimen_status(specimen_id, status)`、`idx_inventory_anomalies_type_status(anomaly_type, status)`、`idx_inventory_anomalies_created_at(created_at DESC)`、`idx_inventory_anomalies_borrowing(borrowing_id)`、`idx_inventory_anomalies_return(borrowing_return_id)`。

#### 13. `specimen_inventory_logs` 标本库存流水表

- **所属模块：** 标本与库存
- **表用途：** 追加保存每次单个库存指标的变化；同一操作多条流水共享 `operation_no`。
- **核心说明：** 库存服务在同一事务中写齐操作对应的全部指标流水；组合唯一只防重复指标，不代替完整性校验；流水不可修改或删除。
- **主要关系：** N:1 `specimens`、操作管理员；可空 N:1 借用申请、实际借出、归还、异常。
- **Eloquent：** `App\Models\SpecimenInventoryLog`；禁用 `updated_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 流水行标识 |
| `operation_no` | 操作分组号 | `VARCHAR(40)` | 否 | — | 否 | — | 组合唯一 | 非空 | `idx_inventory_logs_operation`、`uq_inventory_logs_operation_balance` 首列 | 唯一标识一次业务操作；该操作全部指标流水共享同一分组号 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | — | — | `idx_inventory_logs_specimen_time` | 发生库存变化的标本 |
| `balance_type` | 变动库存指标 | `VARCHAR(24)` | 否 | — | 否 | — | 组合唯一 | 四种指标编码 | `idx_inventory_logs_balance`、`uq_inventory_logs_operation_balance` | 该行具体改变 `total`、`available`、`borrowed` 或 `abnormal_pending` 中的一项；同一 `operation_no` 内每种指标最多出现一次 |
| `change_type` | 业务变动类型 | `VARCHAR(32)` | 否 | — | 否 | — | — | 十种业务类型编码 | `idx_inventory_logs_change_time` | 入库、借出、归还、修复、报废等 |
| `quantity_delta` | 变动数量 | `INTEGER` | 否 | — | 否 | — | — | `<> 0` | — | 正数增加、负数减少，只针对本行指标 |
| `before_quantity` | 变动前数量 | `INTEGER` | 否 | — | 否 | — | — | `>= 0` | — | 本行指标变动前值 |
| `after_quantity` | 变动后数量 | `INTEGER` | 否 | — | 否 | — | — | `>= 0`，且等于前值加变动量 | — | 本行指标变动后值 |
| `reason` | 变动原因 | `TEXT` | 否 | — | 否 | — | — | 非空 | — | 业务说明或关联单号摘要 |
| `operator_id` | 操作人 | `BIGINT` | 否 | — | 否 | `admin_users.id` | — | — | `idx_inventory_logs_operator_time` | 执行库存操作的经办人 |
| `borrowing_id` | 借用申请 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowings.id` | — | 按变动类型必填 | `idx_inventory_logs_borrowing` | 借出/归还类流水关联 |
| `borrowing_lend_id` | 实际借出记录 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowing_lends.id` | — | 实际借出类必填 | `idx_inventory_logs_lend` | `borrow_out` 流水关联实际借出事实 |
| `borrowing_return_id` | 归还记录 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowing_returns.id` | — | 归还类必填 | `idx_inventory_logs_return` | 归还验收流水关联 |
| `anomaly_id` | 异常记录 ID | `BIGINT` | 是 | — | 否 | `specimen_inventory_anomalies.id` | — | 异常类必填 | `idx_inventory_logs_anomaly` | 异常创建、修复、报废流水关联 |
| `created_at` | 操作时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_inventory_logs_specimen_time` | 即库存变动时间 |

**表级约束与索引：**

- 主键：`id`；外键引用标本、管理员、借用、借出、归还、异常，删除策略均为 `RESTRICT`、`ON UPDATE NO ACTION`。
- 组合唯一：`uq_inventory_logs_operation_balance(operation_no, balance_type)`，防止同一操作内重复记录同一指标，不保证操作所需指标全部齐全。
- CHECK：`after_quantity = before_quantity + quantity_delta`；前后非负、变动非零；指标与业务类型组合/方向符合库存矩阵；业务引用按类型必填。
- 事务完整性：服务层提交前核对全部指标流水是否写齐、库存四项恒等式是否成立；任一库存更新或流水失败，库存和全部流水整体回滚。
- 索引：保留 `idx_inventory_logs_operation(operation_no)`，并保留 `idx_inventory_logs_specimen_time`、`idx_inventory_logs_change_time`、`idx_inventory_logs_balance`、`idx_inventory_logs_operator_time` 及借用/借出/归还/异常外键索引；组合唯一约束同时形成唯一索引。
- 说明：流水表为不可变追加记录，不提供更新和删除业务接口；累计损坏和丢失属于历史统计，不是当前四项库存指标。

### 5.3 参观预约模块数据字典

#### 14. `visit_time_slots` 参观时间段表

- **所属模块：** 参观预约
- **表用途：** 保存可复用每日参观时段配置、每日名额、说明和启停状态。
- **核心说明：** 时段剩余名额不落库，按具体日期聚合预约计算；已有历史预约的时段不能物理删除，只能停用。
- **主要关系：** 1:N `visit_reservations`。
- **Eloquent：** `App\Models\VisitTimeSlot`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 时段标识 |
| `name` | 时段名称 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | — | 如上午场、下午场 |
| `start_time` | 开始时间 | `TIME` | 否 | — | 否 | — | — | 早于结束时间 | — | 每日场馆本地时间 |
| `end_time` | 结束时间 | `TIME` | 否 | — | 否 | — | — | 晚于开始时间 | — | 每日场馆本地时间 |
| `capacity` | 每日名额上限 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | — | 每个具体日期的预约人数上限 |
| `description` | 时段说明 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 小程序展示说明 |
| `sort_order` | 排序值 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_visit_time_slots_enabled_sort` | 升序展示 |
| `is_enabled` | 是否启用 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | `idx_visit_time_slots_enabled_sort` | 停用后不可新增预约 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 配置更新时间 |

**表级约束与索引：**

- 主键：`id`；无外键。
- CHECK：`start_time < end_time`、`capacity > 0`、`sort_order >= 0`、`name` 非空。
- 索引：`idx_visit_time_slots_enabled_sort(is_enabled, sort_order)`。
- 删除保护：不设软删除；已有预约引用时外键 `RESTRICT` 阻止物理删除，业务层只允许停用；修改未来配置不影响预约中的时段快照。

#### 15. `visit_closed_dates` 特殊闭馆日期表

- **所属模块：** 参观预约
- **表用途：** 保存特殊闭馆日期和闭馆原因。
- **核心说明：** 通过 `closed_date` 逻辑约束预约日期，不与预约建立物理外键；同一日期仅一条未删除配置；存在有效预约的日期不得直接关闭。
- **主要关系：** 按日期逻辑约束 `visit_reservations`。
- **Eloquent：** `App\Models\VisitClosedDate`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 闭馆记录标识 |
| `closed_date` | 闭馆日期 | `DATE` | 否 | — | 否 | — | 部分唯一 | — | `uq_visit_closed_dates_active_date` | 未删除记录中日期唯一 |
| `reason` | 闭馆原因 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 闭馆说明 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分唯一索引条件 | 保留历史关闭记录 |

**表级约束与索引：**

- 主键：`id`；无外键。
- 部分唯一索引：`uq_visit_closed_dates_active_date(closed_date) WHERE deleted_at IS NULL`。
- CHECK：`reason` 非空。
- 业务保护：关闭日期前在事务中检查该日期不存在 `pending_review`、`approved` 预约；存在则先处理预约。已产生历史预约的日期仅软删除或停用。
- 日期范围和“提前 14 天”等动态规则由服务层读取系统设置后校验，不在 CHECK 中引用当前日期。

#### 16. `visit_reservations` 参观预约表

- **所属模块：** 参观预约
- **表用途：** 保存预约申请、时段快照、审核、取消和人工到馆登记。
- **核心说明：** 主状态与到馆结果分开；有效预约部分唯一；提交即占名额；时段名称和起止时间以快照保存。
- **主要关系：** N:1 用户、时间段、审核/取消/到馆管理员；可被通知引用。
- **Eloquent：** `App\Models\VisitReservation`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 预约内部标识 |
| `reservation_no` | 预约编号 | `VARCHAR(32)` | 否 | — | 否 | — | 是 | 非空 | `uq_visit_reservations_no` | 对外唯一编号 |
| `user_id` | 预约用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | — | — | `idx_visit_reservations_user_status` | 提交预约的用户 |
| `time_slot_id` | 时间段 ID | `BIGINT` | 否 | — | 否 | `visit_time_slots.id` | — | — | `idx_visit_reservations_quota` | 预约所属时段 |
| `visit_date` | 参观日期 | `DATE` | 否 | — | 否 | — | — | — | `idx_visit_reservations_quota` | 具体参观日期 |
| `slot_name` | 时段名称快照 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | — | 防止未来修改时段影响历史 |
| `slot_start_time` | 时段开始快照 | `TIME` | 否 | — | 否 | — | — | 早于结束快照 | — | 预约时的开始时间 |
| `slot_end_time` | 时段结束快照 | `TIME` | 否 | — | 否 | — | — | 晚于开始快照 | — | 预约时的结束时间 |
| `party_size` | 预约人数 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | `idx_visit_reservations_quota` | 占用名额人数 |
| `contact_name` | 联系人姓名 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | — | 到馆联系人 |
| `contact_phone` | 联系电话 | `VARCHAR(20)` | 否 | — | 否 | — | — | 非空 | — | 预约联系电话 |
| `visit_note` | 参观说明 | `TEXT` | 是 | — | 否 | — | — | — | — | 选填 |
| `status` | 预约主状态 | `VARCHAR(20)` | 否 | `'pending_review'` | 否 | — | — | 五种状态编码 | `idx_visit_reservations_status_date` | 待审核/已通过/已拒绝/已取消/已完成 |
| `reviewed_by` | 审核人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 审核相关状态必填 | — | 后台审核管理员 |
| `reviewed_at` | 审核时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 审核相关状态必填 | — | 审核操作时间 |
| `review_note` | 审核意见/拒绝原因 | `TEXT` | 是 | — | 否 | — | — | 拒绝时非空 | — | 审核通过可选，拒绝必填 |
| `cancelled_by_type` | 取消方类型 | `VARCHAR(10)` | 是 | — | 否 | — | — | `user`/`admin` | — | 用户取消或后台取消 |
| `cancelled_by_admin_id` | 取消操作管理员 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 后台取消时必填 | — | 用户取消时为空 |
| `cancelled_at` | 取消时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已取消时必填 | — | 取消时间 |
| `cancel_reason` | 取消原因 | `TEXT` | 是 | — | 否 | — | — | 后台取消时非空 | — | 用户取消可选，后台取消必填 |
| `arrival_result` | 到馆结果 | `VARCHAR(12)` | 是 | — | 否 | — | — | `attended`/`no_show` | — | 仅已完成预约保存 |
| `actual_attendee_count` | 实际到馆人数 | `INTEGER` | 是 | — | 否 | — | — | `>= 0`，已到馆时 `> 0`，爽约时为 0 | — | 人工登记的实际到馆人数 |
| `checked_in_at` | 到馆登记时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已完成时必填 | — | 人工登记时间 |
| `checked_in_by` | 到馆登记人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 已完成时必填 | — | 登记工作人员 |
| `checkin_note` | 到馆登记备注 | `TEXT` | 是 | — | 否 | — | — | — | — | 人工核验备注 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_visit_reservations_status_date` | 提交时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 状态更新时间 |

**表级约束与索引：**

- 主键：`id`；外键：用户/时间段为 `RESTRICT`；审核人、取消管理员、到馆登记人外键可空，`RESTRICT`，均 `ON UPDATE NO ACTION`。
- 唯一：`uq_visit_reservations_no(reservation_no)`；部分唯一 `uq_visit_reservations_active_user_slot(user_id, visit_date, time_slot_id) WHERE status IN ('pending_review','approved')`。
- CHECK：`status` 为五种状态；`slot_start_time < slot_end_time`、`party_size > 0`、`actual_attendee_count >= 0`；审核、取消、到馆字段按状态必填或为空。
- 索引：`idx_visit_reservations_quota(time_slot_id, visit_date, status) INCLUDE (party_size)`、`idx_visit_reservations_user_status(user_id, status, visit_date DESC)`、`idx_visit_reservations_status_date(status, visit_date)`。
- 动态规则：提交时校验允许提前天数、闭馆、时段启用、单次人数上限和剩余名额，由事务和服务层执行。

### 5.4 标本借用模块数据字典

#### 17. `specimen_borrowings` 标本借用申请表

- **所属模块：** 标本借用
- **表用途：** 保存借用申请、审核、取消和当前状态，作为借用业务主实体。
- **核心说明：** 一笔申请只对应一种标本、可申请多件；审核通过不扣库存；审核通过数量即申请数量，是实际借出上限；剩余未还数量由借出和归还记录计算，不落库。
- **主要关系：** N:1 用户、标本、审核/取消管理员；1:N 附件、归还、异常、流水；1:0..1 实际借出。
- **Eloquent：** `App\Models\SpecimenBorrowing`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 借用申请内部标识 |
| `borrowing_no` | 借用申请编号 | `VARCHAR(32)` | 否 | — | 否 | — | 是 | 非空 | `uq_specimen_borrowings_no` | 对外唯一编号，如 BRW 前缀 |
| `user_id` | 申请人 ID | `BIGINT` | 否 | — | 否 | `users.id` | — | — | `idx_specimen_borrowings_user_status` | 借用申请人 |
| `specimen_id` | 标本 ID | `BIGINT` | 否 | — | 否 | `specimens.id` | — | — | `idx_specimen_borrowings_specimen_status` | 仅关联一种标本 |
| `request_quantity` | 申请数量 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | — | 申请件数，也是实际借出上限 |
| `purpose_type` | 借用用途类别 | `VARCHAR(20)` | 否 | — | 否 | — | — | 四种用途编码 | — | 教学、科研、校园展示、其他 |
| `purpose_detail` | 借用事由补充 | `TEXT` | 是 | — | 否 | — | — | — | — | 具体用途或课程说明 |
| `planned_borrow_date` | 预计借用日期 | `DATE` | 否 | — | 否 | — | — | 不晚于预计归还日期 | — | 用户选择的借用日期 |
| `expected_return_date` | 预计归还日期 | `DATE` | 否 | — | 否 | — | — | 不早于预计借用日期 | `idx_specimen_borrowings_due` | 逾期判断基准 |
| `contact_name` | 联系人姓名 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | — | 借用人/联系人 |
| `contact_phone` | 联系电话 | `VARCHAR(20)` | 否 | — | 否 | — | — | 非空 | — | 联系手机 |
| `status` | 借用状态 | `VARCHAR(24)` | 否 | `'pending_review'` | 否 | — | — | 七种状态编码 | `idx_specimen_borrowings_status_due`、`idx_specimen_borrowings_user_status` | 待审核/待借出/借用中/部分归还/已归还/已拒绝/已取消 |
| `reviewed_by` | 审核人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 审核通过/拒绝时必填 | — | 审核管理员 |
| `reviewed_at` | 审核时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 审核通过/拒绝时必填 | — | 审核操作时间 |
| `review_note` | 审核意见/拒绝原因 | `TEXT` | 是 | — | 否 | — | — | 拒绝时非空 | — | 审核通过可选 |
| `cancelled_by_type` | 取消方类型 | `VARCHAR(10)` | 是 | — | 否 | — | — | `user`/`admin` | — | 用户撤回或管理员取消 |
| `cancelled_by_admin_id` | 取消管理员 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 管理员取消时必填 | — | 用户取消时为空 |
| `cancelled_at` | 取消时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已取消时必填 | — | 取消操作时间 |
| `cancel_reason` | 取消原因 | `TEXT` | 是 | — | 否 | — | — | 管理员取消时非空 | — | 用户撤回可选，管理员取消必填 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_specimen_borrowings_user_status` | 提交申请时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 状态更新时间 |

**表级约束与索引：**

- 主键：`id`；外键：用户、标本 `ON DELETE RESTRICT`；审核人、取消管理员可空 `RESTRICT`，均 `ON UPDATE NO ACTION`。
- 唯一：`uq_specimen_borrowings_no(borrowing_no)`。
- CHECK：状态七种编码；`request_quantity > 0`；`expected_return_date >= planned_borrow_date`；审核字段和取消字段按状态一致。
- 索引：`idx_specimen_borrowings_user_status(user_id, status, created_at DESC)`、`idx_specimen_borrowings_specimen_status(specimen_id, status)`、`idx_specimen_borrowings_status_due(status, expected_return_date)`、`idx_specimen_borrowings_due(expected_return_date)`。
- 说明：不保存 `approved_quantity` 和 `remaining_quantity`；提交和借出校验由事务服务执行。

#### 18. `specimen_borrowing_attachments` 借用证明材料表

- **所属模块：** 标本借用
- **表用途：** 保存一笔借用申请对应的多份证明材料元数据。
- **核心说明：** 不保存二进制文件，不设版本历史；允许一申请多附件；审核后只读。
- **主要关系：** N:1 `specimen_borrowings`。
- **Eloquent：** `App\Models\SpecimenBorrowingAttachment`；关闭默认时间戳，使用 `uploaded_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 附件记录标识 |
| `borrowing_id` | 借用申请 ID | `BIGINT` | 否 | — | 否 | `specimen_borrowings.id` | — | — | `idx_borrowing_attachments_borrowing_time` | 所属借用申请 |
| `file_path` | 文件存储路径 | `VARCHAR(500)` | 否 | — | 否 | — | — | 非空 | — | 对象存储或本地存储路径 |
| `original_name` | 原始文件名 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 用户上传时的文件名 |
| `mime_type` | 文件类型 | `VARCHAR(100)` | 否 | — | 否 | — | — | PDF/JPEG/PNG | — | 服务端探测并校验 |
| `file_size_bytes` | 文件大小 | `BIGINT` | 否 | — | 否 | — | — | `> 0` 且不超过 10 MB | — | 字节数 |
| `uploaded_at` | 上传时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_borrowing_attachments_borrowing_time` | 上传完成时间 |

**表级约束与索引：**

- 主键：`id`；外键：`borrowing_id → specimen_borrowings.id`，`ON DELETE CASCADE`、`ON UPDATE NO ACTION`。
- CHECK：`file_size_bytes BETWEEN 1 AND 10485760`；`mime_type IN ('application/pdf','image/jpeg','image/png')`；路径和原始文件名非空。
- 索引：`idx_borrowing_attachments_borrowing_time(borrowing_id, uploaded_at)`。
- 说明：删除附件只删除对应元数据行和存储文件；不拼接路径，不做版本管理。

#### 19. `specimen_borrowing_lends` 标本实际借出表

- **所属模块：** 标本借用
- **表用途：** 保存实际借出数量、借出时间、经办人和备注。
- **核心说明：** 每笔申请最多一条借出记录；实际借出数量大于 0，且不超过审核通过的申请数量与当时可借库存；审核通过不等于借出。
- **主要关系：** 1:0..1 `specimen_borrowings`；N:1 `admin_users`；1:N 库存流水。
- **Eloquent：** `App\Models\SpecimenBorrowingLend`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 借出记录标识 |
| `borrowing_id` | 借用申请 ID | `BIGINT` | 否 | — | 否 | `specimen_borrowings.id` | 是 | — | `uq_specimen_borrowing_lends_borrowing` | 一申请仅一次实际借出 |
| `actual_quantity` | 实际借出数量 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | — | 同时受申请数量和可借库存事务约束 |
| `lent_at` | 实际借出时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | — | `idx_specimen_borrowing_lends_time` | 实际交付时间，可不同于登记时间 |
| `handled_by` | 经办人 | `BIGINT` | 否 | — | 否 | `admin_users.id` | — | — | `idx_specimen_borrowing_lends_handler` | 办理借出的管理员 |
| `remark` | 借出备注 | `TEXT` | 是 | — | 否 | — | — | — | — | 可选补充 |
| `created_at` | 记录创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 系统登记时间 |

**表级约束与索引：**

- 主键：`id`；外键：`borrowing_id → specimen_borrowings.id`、`handled_by → admin_users.id`，均 `ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- 唯一：`uq_specimen_borrowing_lends_borrowing(borrowing_id)`。
- CHECK：`actual_quantity > 0`。
- 事务约束：借出时校验 `actual_quantity <= specimen_borrowings.request_quantity` 且 `actual_quantity <= specimens.available_quantity`，申请状态为 `pending_lend`。
- 索引：`idx_specimen_borrowing_lends_time(lent_at DESC)`、`idx_specimen_borrowing_lends_handler(handled_by, lent_at DESC)`。
- 说明：不保存 `specimen_id`，由唯一借用申请关联取得，避免重复数据不一致。

#### 20. `specimen_borrowing_returns` 标本归还验收表

- **所属模块：** 标本借用
- **表用途：** 保存每次归还验收及完好、损坏、丢失数量。
- **核心说明：** 一申请可多次归还；三类数量非负且合计大于 0；本次合计不得超过剩余未还数量；有损坏或丢失时异常说明必填。
- **主要关系：** N:1 `specimen_borrowings`、验收管理员；1:N 库存异常、库存流水。
- **Eloquent：** `App\Models\SpecimenBorrowingReturn`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 归还记录标识 |
| `borrowing_id` | 借用申请 ID | `BIGINT` | 否 | — | 否 | `specimen_borrowings.id` | — | — | `idx_borrowing_returns_borrowing_time` | 所属借用申请 |
| `good_quantity` | 完好数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 恢复可借库存 |
| `damaged_quantity` | 损坏数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 转入异常待处理 |
| `lost_quantity` | 丢失数量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 扣减馆藏总量，不进入异常待处理 |
| `returned_at` | 实际归还时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | — | `idx_borrowing_returns_time` | 用户实际归还时间 |
| `accepted_by` | 验收人 | `BIGINT` | 否 | — | 否 | `admin_users.id` | — | — | `idx_borrowing_returns_acceptor` | 工作人员 |
| `anomaly_note` | 异常说明与验收备注 | `TEXT` | 是 | — | 否 | — | — | 有损坏或丢失时非空 | — | 损坏/丢失必填 |
| `created_at` | 验收登记时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 系统登记时间 |

**表级约束与索引：**

- 主键：`id`；外键：`borrowing_id → specimen_borrowings.id`、`accepted_by → admin_users.id`，均 `ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- CHECK：三项数量 `>= 0` 且合计 `> 0`；损坏或丢失大于 0 时 `anomaly_note` 非空。
- 事务约束：本次合计不得超过锁定后的剩余未还数量；剩余未还 = 实际借出数量 − 历史归还三类数量之和。
- 索引：`idx_borrowing_returns_borrowing_time(borrowing_id, returned_at DESC)`、`idx_borrowing_returns_time(returned_at DESC)`、`idx_borrowing_returns_acceptor(accepted_by, returned_at DESC)`。
- 说明：不保存 `total_return_quantity`，由三项数量求和；损坏/丢失异常与流水在上述事务中生成。

### 5.5 科普文章模块数据字典

#### 21. `science_article_categories` 科普文章分类表

- **所属模块：** 科普文章
- **表用途：** 保存内容管理员维护的文章分类、排序和启用状态。
- **核心说明：** 分类名称唯一，不设树形父级；有文章引用时禁止删除，只能禁用。
- **主要关系：** 1:N `science_articles`。
- **Eloquent：** `App\Models\ScienceArticleCategory`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 分类标识 |
| `name` | 分类名称 | `VARCHAR(100)` | 否 | — | 否 | — | 是 | 非空 | `uq_science_article_categories_name` | 如古生物演化、植物标本制作等 |
| `sort_order` | 排序值 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_science_article_categories_sort` | 升序展示 |
| `is_enabled` | 是否启用 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | `idx_science_article_categories_sort` | 禁用后不允许新增该分类文章 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |

**表级约束与索引：**

- 主键：`id`；无外键。
- 唯一：`uq_science_article_categories_name(name)`。
- CHECK：名称非空、`sort_order >= 0`。
- 索引：`idx_science_article_categories_sort(is_enabled, sort_order)`。
- 删除保护：存在文章引用时服务层拒绝删除，只能禁用。

#### 22. `science_articles` 科普文章表

- **所属模块：** 科普文章
- **表用途：** 保存文章标题、分类、封面、摘要、正文、作者、发布状态、置顶、发布时间和内容累计浏览量。
- **核心说明：** 软删除保留收藏、浏览和轮播引用；不设与标本的强制关联；推荐关系在查询层生成。
- **主要关系：** N:1 分类；1:N 收藏、最近浏览；可被轮播图引用。
- **Eloquent：** `App\Models\ScienceArticle`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 文章标识 |
| `category_id` | 文章分类 ID | `BIGINT` | 否 | — | 否 | `science_article_categories.id` | — | — | `idx_science_articles_category_list` | 所属分类 |
| `title` | 文章标题 | `VARCHAR(200)` | 否 | — | 否 | — | — | 非空 | `idx_science_articles_title` | 文章展示标题 |
| `cover_image_path` | 封面图片路径 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 列表封面 |
| `summary` | 文章摘要 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 列表摘要，草稿可暂缺 |
| `content` | 正文内容 | `TEXT` | 否 | — | 否 | — | — | — | — | 富文本或 Markdown 正文 |
| `author` | 署名作者 | `VARCHAR(150)` | 否 | — | 否 | — | — | 非空 | — | 作者及教研室展示文字 |
| `status` | 发布状态 | `VARCHAR(16)` | 否 | `'draft'` | 否 | — | — | `draft`/`published`/`offline` | `idx_science_articles_public_list` | 草稿、已发布、已下架 |
| `is_pinned` | 是否置顶 | `BOOLEAN` | 否 | `FALSE` | 否 | — | — | — | `idx_science_articles_public_list` | 置顶优先展示 |
| `published_at` | 发布时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已发布时必填 | `idx_science_articles_public_list` | 默认排序依据，下架后保留 |
| `view_count` | 内容累计浏览量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_science_articles_view_count` | 全体用户内容浏览量，不由最近浏览表行数统计 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分索引条件 | 删除后保留收藏、浏览和轮播引用审计 |

**表级约束与索引：**

- 主键：`id`；外键：`category_id → science_article_categories.id`，`ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- CHECK：`status = 'published'` 时 `published_at` 非空；标题、作者、内容非 NULL 且标题/作者非空；`view_count >= 0`；`status` 为三种发布状态。
- 索引：`idx_science_articles_public_list(status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL`、`idx_science_articles_category_list(category_id, status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL`、`idx_science_articles_title(title)`、`idx_science_articles_view_count(view_count DESC) WHERE status = 'published' AND deleted_at IS NULL`。
- 说明：`view_count` 由内容统计逻辑原子递增；相关文章由查询层按已发布、分类和时间选取。

#### 23. `science_article_favorites` 科普文章收藏表

- **所属模块：** 科普文章
- **表用途：** 保存用户当前收藏的科普文章。
- **核心说明：** 用户与文章组合唯一；取消收藏删除当前记录，不保存取消历史。
- **主要关系：** N:1 `users`；N:1 `science_articles`。
- **Eloquent：** `App\Models\ScienceArticleFavorite`；`UPDATED_AT = null`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 收藏记录标识 |
| `user_id` | 用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | 组合唯一 | — | `uq_science_article_favorites_pair`、`idx_article_favorites_user_time` | 收藏用户 |
| `science_article_id` | 文章 ID | `BIGINT` | 否 | — | 否 | `science_articles.id` | 组合唯一 | — | `uq_science_article_favorites_pair`、`idx_article_favorites_article` | 被收藏文章 |
| `created_at` | 收藏时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_article_favorites_user_time` | 我的文章收藏按时间排序 |

**表级约束与索引：**

- 主键：`id`；外键：`user_id → users.id`、`science_article_id → science_articles.id`，均 `ON DELETE CASCADE`、`ON UPDATE NO ACTION`。
- 唯一：`uq_science_article_favorites_pair(user_id, science_article_id)`。
- 索引：`idx_article_favorites_user_time(user_id, created_at DESC)`、`idx_article_favorites_article(science_article_id)`。

#### 24. `science_article_browse_histories` 文章最近浏览表

- **所属模块：** 科普文章
- **表用途：** 保存登录用户最近浏览过的文章。
- **核心说明：** 同用户同文章只保留一条，重复浏览更新 `last_viewed_at` 和个人浏览次数；与 `science_articles.view_count` 独立。
- **主要关系：** N:1 `users`；N:1 `science_articles`。
- **Eloquent：** `App\Models\ScienceArticleBrowseHistory`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 浏览记录标识 |
| `user_id` | 用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | 组合唯一 | — | `uq_article_browse_user_article`、`idx_article_browse_user_time` | 登录用户 |
| `science_article_id` | 文章 ID | `BIGINT` | 否 | — | 否 | `science_articles.id` | 组合唯一 | — | `uq_article_browse_user_article`、`idx_article_browse_article` | 被浏览文章 |
| `last_viewed_at` | 最近浏览时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_article_browse_user_time` | 每次浏览更新 |
| `view_count` | 个人浏览次数 | `INTEGER` | 否 | `1` | 否 | — | — | `>= 1` | — | 该用户对该文章的浏览次数，不代表内容总浏览量 |
| `created_at` | 首次记录时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 首次浏览时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 最近更新时间 |

**表级约束与索引：**

- 主键：`id`；外键：`user_id → users.id`、`science_article_id → science_articles.id`，均 `ON DELETE CASCADE`、`ON UPDATE NO ACTION`。
- 唯一：`uq_article_browse_user_article(user_id, science_article_id)`。
- CHECK：`view_count >= 1`。
- 索引：`idx_article_browse_user_time(user_id, last_viewed_at DESC)`、`idx_article_browse_article(science_article_id)`。
- 说明：重复浏览 upsert；清空个人记录不减少内容累计浏览量。

### 5.6 科普活动模块数据字典

#### 25. `activities` 科普活动表

- **所属模块：** 科普活动
- **表用途：** 保存活动内容、时间地点、报名窗口、人数上限、审核开关和后台发布状态。
- **核心说明：** 活动介绍与参与须知分开保存；展示状态按时间派生不落库；容量调整不得低于当前占用名额；软删除保留报名历史。
- **主要关系：** 1:N `activity_registrations`；可被轮播图引用。
- **Eloquent：** `App\Models\Activity`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 活动标识 |
| `title` | 活动名称 | `VARCHAR(150)` | 否 | — | 否 | — | — | 非空 | — | 活动标题 |
| `category` | 活动分类 | `VARCHAR(20)` | 否 | — | 否 | — | — | 四种分类编码 | `idx_activities_category_status` | 标本制作/专题讲座/校园考察/其他 |
| `cover_image_path` | 封面图片路径 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 活动封面 |
| `intro` | 活动介绍 | `TEXT` | 是 | — | 否 | — | — | — | — | 与参与须知分开保存 |
| `notice` | 参与须知 | `TEXT` | 是 | — | 否 | — | — | — | — | 与活动介绍分开保存 |
| `start_at` | 活动开始时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | 早于结束时间 | `idx_activities_publish_start` | 活动开始时刻 |
| `end_at` | 活动结束时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | 晚于开始时间 | — | 活动结束时刻 |
| `location` | 活动地点 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 活动举办地点 |
| `registration_start_at` | 报名开始时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | 早于报名截止时间 | `idx_activities_registration_window` | 报名开放时刻 |
| `registration_end_at` | 报名截止时间 | `TIMESTAMPTZ` | 否 | — | 否 | — | — | 不晚于活动开始时间 | `idx_activities_registration_window` | 报名关闭时刻 |
| `capacity` | 报名人数上限 | `INTEGER` | 否 | — | 否 | — | — | `> 0` | — | 活动名额；调整时不得低于当前已占用名额 |
| `requires_review` | 是否需要报名审核 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | — | 否时报名直接已通过 |
| `speaker` | 主讲教师 | `VARCHAR(150)` | 是 | — | 否 | — | — | — | — | 选填，可含职称和教研室 |
| `publish_status` | 后台发布状态 | `VARCHAR(16)` | 否 | `'draft'` | 否 | — | — | `draft`/`published`/`offline` | `idx_activities_publish_start` | 仅后台发布状态，不含时间派生状态 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分索引条件 | 已有报名时采用逻辑删除，保留报名历史 |

**表级约束与索引：**

- 主键：`id`；无外键。
- CHECK：`end_at > start_at`、`registration_start_at < registration_end_at`、`registration_end_at <= start_at`、`capacity > 0`、`title`/`location` 非空；`category` 为四种编码；`publish_status` 为三种状态。
- 索引：`idx_activities_publish_start(publish_status, start_at) WHERE deleted_at IS NULL`、`idx_activities_registration_window(publish_status, registration_start_at, registration_end_at) WHERE deleted_at IS NULL`、`idx_activities_category_status(category, publish_status) WHERE deleted_at IS NULL`。
- 业务保护：容量调整时锁活动行并汇总占用状态人数，容量不得低于已占用名额；不在活动表保存可变报名计数。

#### 26. `activity_registrations` 科普活动报名表

- **所属模块：** 科普活动
- **表用途：** 保存用户活动报名、审核、取消、实际参加或爽约登记。
- **核心说明：** 同一用户与同一活动组合唯一；占用名额状态为 `pending_review/approved/attended/no_show`，拒绝和取消释放；历史记录不删除。
- **主要关系：** N:1 活动、用户、审核/取消/到场登记管理员；可被通知引用。
- **Eloquent：** `App\Models\ActivityRegistration`；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 报名记录标识 |
| `activity_id` | 活动 ID | `BIGINT` | 否 | — | 否 | `activities.id` | 组合唯一 | — | `uq_activity_registrations_user`、`idx_activity_registrations_status` | 报名的活动 |
| `user_id` | 用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | 组合唯一 | — | `uq_activity_registrations_user`、`idx_activity_registrations_user_status` | 报名用户 |
| `status` | 报名状态 | `VARCHAR(24)` | 否 | — | 否 | — | — | 六种状态编码 | `idx_activity_registrations_status` | 待审核/已通过/已拒绝/已取消/已参加/已爽约 |
| `registered_at` | 报名时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_activity_registrations_user_status`、`idx_activity_registrations_status` | 用户提交时间 |
| `reviewed_by` | 审核人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 拒绝时必填 | — | 需要审核活动由管理员审核 |
| `reviewed_at` | 审核时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 拒绝时必填 | — | 审核时间 |
| `review_note` | 审核意见/拒绝原因 | `TEXT` | 是 | — | 否 | — | — | 拒绝时非空 | — | 审核通过可选 |
| `cancelled_by_type` | 取消方类型 | `VARCHAR(10)` | 是 | — | 否 | — | — | `user`/`admin` | — | 用户取消或管理员取消 |
| `cancelled_by_admin_id` | 取消操作管理员 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 管理员取消时必填 | — | 用户取消时为空 |
| `cancelled_at` | 取消时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已取消时必填 | — | 取消时间 |
| `cancel_reason` | 取消原因 | `TEXT` | 是 | — | 否 | — | — | 管理员取消时非空 | — | 用户取消可选 |
| `attendance_recorded_by` | 到场登记人 | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 已参加/已爽约时必填 | — | 活动结束后登记工作人员 |
| `attendance_recorded_at` | 到场登记时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已参加/已爽约时必填 | — | 登记时间 |
| `attendance_note` | 到场登记备注 | `TEXT` | 是 | — | 否 | — | — | — | — | 备注 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 记录创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 状态更新时间 |

**表级约束与索引：**

- 主键：`id`；外键：活动/用户 `RESTRICT`；审核人、取消管理员、到场登记人可空 `RESTRICT`，均 `ON UPDATE NO ACTION`。
- 唯一：`uq_activity_registrations_user(activity_id, user_id)`。
- CHECK：`status` 为六种编码；拒绝需审核人/时间和非空原因；取消、到场字段按状态一致；`pending_review` 审核字段为空，自动通过允许审核字段为空。
- 索引：`idx_activity_registrations_status(activity_id, status)`、`idx_activity_registrations_user_status(user_id, status, registered_at DESC)`、`(status, registered_at DESC)` 后台状态索引。
- 名额规则：占用状态为 `pending_review`、`approved`、`attended`、`no_show`；拒绝/取消释放；提交、拒绝、取消和容量调整使用活动行锁；容量不得低于已占用名额；当前剩余、历史报名和实际参加人数分别统计。

### 5.7 公告与轮播模块数据字典

#### 27. `announcements` 公告表

- **所属模块：** 公告与轮播
- **表用途：** 保存公告标题、分类、正文、发布机构、置顶、状态、发布时间和浏览量。
- **核心说明：** 分类固定五种，不单独建分类表；发布机构独立保存；软删除保留轮播和业务追溯。
- **主要关系：** 可被 `banners` 作为公告目标引用。
- **Eloquent：** `App\Models\Announcement`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 公告标识 |
| `title` | 公告标题 | `VARCHAR(200)` | 否 | — | 否 | — | — | 非空 | `idx_announcements_title` | 公告标题 |
| `category` | 公告分类 | `VARCHAR(24)` | 否 | — | 否 | — | — | 五种分类编码 | `idx_announcements_category_list` | 开放、参观、活动、闭馆、其他 |
| `content` | 公告正文 | `TEXT` | 否 | — | 否 | — | — | — | — | 公告内容 |
| `publisher` | 发布机构 | `VARCHAR(150)` | 否 | — | 否 | — | — | 非空 | — | 确认新增字段，如标本馆管理办公室 |
| `is_pinned` | 是否置顶 | `BOOLEAN` | 否 | `FALSE` | 否 | — | — | — | `idx_announcements_public_list` | 置顶优先展示 |
| `status` | 发布状态 | `VARCHAR(16)` | 否 | `'draft'` | 否 | — | — | `draft`/`published`/`withdrawn` | `idx_announcements_public_list` | 草稿、已发布、已撤回 |
| `published_at` | 发布时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | 已发布时必填 | `idx_announcements_public_list` | 发布/首次发布时间 |
| `view_count` | 内容累计浏览量 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | — | 公告详情累计浏览量 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分索引条件 | 保留轮播引用和业务追溯 |

**表级约束与索引：**

- 主键：`id`；无外键。
- 分类编码：`open_notice`、`visit_notice`、`activity_notice`、`closure_notice`、`other_notice`。
- CHECK：`status='published'` 时 `published_at` 非空；标题和 `publisher` 非空；`view_count >= 0`。
- 索引：`idx_announcements_public_list(status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL`、`idx_announcements_category_list(category, status, published_at DESC) WHERE deleted_at IS NULL`、`idx_announcements_title(title)`。

#### 28. `banners` 首页轮播图表

- **所属模块：** 公告与轮播
- **表用途：** 保存首页轮播标题、图片、五种跳转类型、目标外键、排序和启停状态。
- **核心说明：** 跳转类型严格五种；使用四个类型化可空外键，不用任意目标字符串；软删除保留业务引用。
- **主要关系：** 按类型可选 N:1 `announcements`、`activities`、`science_articles`、`specimens`。
- **Eloquent：** `App\Models\Banner`；启用 `SoftDeletes`；默认时间戳。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 轮播图标识 |
| `title` | 轮播标题 | `VARCHAR(120)` | 否 | — | 否 | — | — | 非空 | — | 展示与后台识别 |
| `image_path` | 轮播图片路径 | `VARCHAR(500)` | 否 | — | 否 | — | — | 非空 | — | 图片存储路径 |
| `target_type` | 跳转类型 | `VARCHAR(16)` | 否 | `'none'` | 否 | — | — | 五种类型编码 | `idx_banners_enabled_sort` | 不跳转/公告/活动/文章/标本 |
| `announcement_id` | 公告目标 ID | `BIGINT` | 是 | — | 否 | `announcements.id` | — | 类型为公告时必填 | `idx_banners_announcement` | 公告详情目标 |
| `activity_id` | 活动目标 ID | `BIGINT` | 是 | — | 否 | `activities.id` | — | 类型为活动时必填 | `idx_banners_activity` | 活动详情目标 |
| `science_article_id` | 文章目标 ID | `BIGINT` | 是 | — | 否 | `science_articles.id` | — | 类型为文章时必填 | `idx_banners_article` | 科普文章详情目标 |
| `specimen_id` | 标本目标 ID | `BIGINT` | 是 | — | 否 | `specimens.id` | — | 类型为标本时必填 | `idx_banners_specimen` | 标本详情目标 |
| `sort_order` | 排序值 | `INTEGER` | 否 | `0` | 否 | — | — | `>= 0` | `idx_banners_enabled_sort` | 升序展示 |
| `is_enabled` | 是否启用 | `BOOLEAN` | 否 | `TRUE` | 否 | — | — | — | `idx_banners_enabled_sort` | 停用后不在首页展示 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 创建时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 更新时间 |
| `deleted_at` | 软删除时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | 部分索引条件 | 逻辑删除 |

**表级约束与索引：**

- 主键：`id`；四个目标外键均 `ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- 目标类型：仅 `none`、`announcement`、`activity`、`article`、`specimen`，不新增预约页类型。
- 目标一致性 CHECK：`none` 四个目标全为空；`announcement` 仅 `announcement_id` 非空；`activity` 仅 `activity_id` 非空；`article` 仅 `science_article_id` 非空；`specimen` 仅 `specimen_id` 非空。
- 索引：`idx_banners_enabled_sort(is_enabled, sort_order) WHERE deleted_at IS NULL`，以及 `idx_banners_announcement`、`idx_banners_activity`、`idx_banners_article`、`idx_banners_specimen`。
- CHECK：标题、图片路径非空，排序非负。

### 5.8 通知、日志与系统设置模块数据字典

#### 29. `notifications` 站内通知表

- **所属模块：** 通知、日志与系统设置
- **表用途：** 保存系统自动生成给用户的站内通知、业务关联、去重键和已读时间。
- **核心说明：** 仅站内自动通知；同一用户、同一业务、同一通知类型只生成一次；未读以 `read_at IS NULL` 判断；不设群发和订阅消息字段。
- **主要关系：** N:1 `users`；按业务类型可选 N:1 预约、借用或活动报名。
- **Eloquent：** `App\Models\Notification`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 通知标识 |
| `user_id` | 接收用户 ID | `BIGINT` | 否 | — | 否 | `users.id` | — | — | `idx_notifications_user_read_created`、`idx_notifications_user_unread` | 通知接收人 |
| `notification_type` | 通知类型 | `VARCHAR(48)` | 否 | — | 否 | — | — | 十一种类型编码 | `idx_notifications_user_type_created` | 业务事件类型 |
| `title` | 通知标题 | `VARCHAR(120)` | 否 | — | 否 | — | — | 非空 | — | 消息标题 |
| `content` | 通知内容 | `TEXT` | 否 | — | 否 | — | — | 非空 | — | 消息正文 |
| `business_type` | 关联业务类型 | `VARCHAR(24)` | 否 | — | 否 | — | — | 三种业务编码 | — | 预约、借用、活动报名 |
| `visit_reservation_id` | 预约 ID | `BIGINT` | 是 | — | 否 | `visit_reservations.id` | — | 按业务类型条件必填 | `idx_notifications_reservation` | 预约业务关联 |
| `specimen_borrowing_id` | 借用申请 ID | `BIGINT` | 是 | — | 否 | `specimen_borrowings.id` | — | 按业务类型条件必填 | `idx_notifications_borrowing` | 借用业务关联 |
| `activity_registration_id` | 活动报名 ID | `BIGINT` | 是 | — | 否 | `activity_registrations.id` | — | 按业务类型条件必填 | `idx_notifications_activity_registration` | 活动报名关联 |
| `dedup_key` | 通知去重键 | `VARCHAR(160)` | 否 | — | 否 | — | 是 | 非空 | `uq_notifications_dedup_key` | 由用户、通知类型、业务类型、业务 ID 组成 |
| `read_at` | 已读时间 | `TIMESTAMPTZ` | 是 | — | 否 | — | — | — | `idx_notifications_user_read_created` | NULL 表示未读 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_notifications_user_read_created` | 通知生成时间 |

**表级约束与索引：**

- 主键：`id`；外键：`user_id` 和三个可空业务外键均 `ON DELETE RESTRICT`、`ON UPDATE NO ACTION`。
- `notification_type`：`reservation_approved`、`reservation_rejected`、`reservation_upcoming`、`borrowing_approved`、`borrowing_rejected`、`borrowing_due`、`borrowing_overdue_first`、`return_completed`、`activity_registration_approved`、`activity_registration_rejected`、`activity_upcoming`。
- CHECK：`business_type=visit_reservation` 时仅预约外键非空；`specimen_borrowing` 时仅借用外键非空；`activity_registration` 时仅活动报名外键非空。
- CHECK：预约通知类型对应预约业务，借用与归还完成通知对应借用业务，活动通知对应活动报名业务。
- 唯一：`uq_notifications_dedup_key(dedup_key)`；`dedup_key` 包含用户、类型、业务类型、业务 ID，保证同一用户同一业务同一类型只生成一次；首次逾期提醒使用独立类型，只生成一次。
- 索引：`idx_notifications_user_read_created(user_id, read_at, created_at DESC)`、`idx_notifications_user_unread(user_id, created_at DESC) WHERE read_at IS NULL`、`idx_notifications_user_type_created(user_id, notification_type, created_at DESC)` 及三个业务外键索引。
- 说明：无冗余 `is_read` 字段。

#### 30. `operation_logs` 后台操作日志表

- **所属模块：** 通知、日志与系统设置
- **表用途：** 追加保存管理员登录成功、登录失败、退出登录和关键业务操作。
- **核心说明：** 统一承担登录日志和业务操作日志；保存账号、姓名、角色和摘要快照；`detail` 为唯一 JSONB 结构化审计字段；不可更新、删除或软删除。
- **主要关系：** 可空 N:1 `admin_users`；业务对象通过 `target_type + target_id` 逻辑关联。
- **Eloquent：** `App\Models\OperationLog`；仅维护 `created_at`；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 主键 | `BIGINT GENERATED BY DEFAULT AS IDENTITY` | 否 | — | 是 | — | — | — | PK | 日志标识 |
| `admin_user_id` | 管理员 ID | `BIGINT` | 是 | — | 否 | `admin_users.id` | — | 非登录失败事件必填 | `idx_operation_logs_admin_time` | 关联账号；失败登录可能为空 |
| `actor_account` | 操作账号快照 | `VARCHAR(64)` | 否 | — | 否 | — | — | 非空 | `idx_operation_logs_actor_account` | 登录输入账号或管理员账号 |
| `actor_name` | 操作人姓名快照 | `VARCHAR(50)` | 是 | — | 否 | — | — | — | — | 防止管理员改名后丢失 |
| `actor_roles` | 角色快照 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 操作时角色名称快照 |
| `event_type` | 事件类型 | `VARCHAR(24)` | 否 | — | 否 | — | — | 四种事件编码 | `idx_operation_logs_event_time` | 登录成功/失败/退出/业务操作 |
| `module` | 所属模块 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | `idx_operation_logs_module_action_time` | 如 specimen、borrowing、auth |
| `action` | 操作动作 | `VARCHAR(50)` | 否 | — | 否 | — | — | 非空 | `idx_operation_logs_module_action_time` | 如 create、update、review、export |
| `target_type` | 业务对象类型 | `VARCHAR(64)` | 是 | — | 否 | — | — | — | `idx_operation_logs_target` | 目标表或业务对象标识 |
| `target_id` | 业务对象 ID | `BIGINT` | 是 | — | 否 | — | — | — | `idx_operation_logs_target` | 目标主键，和类型成对使用 |
| `summary` | 操作摘要 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 列表展示摘要 |
| `detail` | 结构化详情 | `JSONB` | 是 | — | 否 | — | — | — | — | 变更前后快照、原因等；不替代核心业务字段 |
| `ip_address` | 客户端 IP | `INET` | 是 | — | 否 | — | — | — | — | 请求来源 IP |
| `user_agent` | 客户端标识 | `VARCHAR(500)` | 是 | — | 否 | — | — | — | — | 浏览器或终端信息 |
| `created_at` | 操作时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | `idx_operation_logs_created_at` | 日志写入时间 |

**表级约束与索引：**

- 主键：`id`；外键：`admin_user_id → admin_users.id`，可空，`ON DELETE SET NULL`、`ON UPDATE NO ACTION`。
- CHECK：`event_type` 仅 `login_success`、`login_failed`、`logout`、`business_operation`；除 `login_failed` 外必须有 `admin_user_id`；账号、模块、动作和摘要非空。
- 索引：`idx_operation_logs_created_at(created_at DESC)`、`idx_operation_logs_admin_time(admin_user_id, created_at DESC)`、`idx_operation_logs_event_time(event_type, created_at DESC)`、`idx_operation_logs_module_action_time(module, action, created_at DESC)`、`idx_operation_logs_target(target_type, target_id)`、`idx_operation_logs_actor_account(actor_account)`。
- 说明：只追加，不提供更新、删除和软删除；账号快照可在管理员记录关联失效后继续追溯。

#### 31. `system_settings` 系统设置表

- **所属模块：** 通知、日志与系统设置
- **表用途：** 单行强类型配置，保存场馆基础信息、允许提前预约天数和单次预约人数上限。
- **核心说明：** 数据库只能保证最多一行；初始化必须创建 `id=1`；运行期只更新、禁止新增其他行或删除该行；缺失按配置初始化异常处理。
- **主要关系：** 独立配置表，无外键；被首页、公共设置接口和预约服务读取。
- **Eloquent：** `App\Models\SystemSetting`；非自增主键；默认时间戳；无 SoftDeletes。

| 字段名 | 中文名称 | PostgreSQL 数据类型 | 是否允许 NULL | 默认值 | 主键 | 外键 | 唯一约束 | CHECK 约束 | 索引 | 字段说明 |
|---|---|---|---|---|---|---|---|---|---|---|
| `id` | 单行标识 | `SMALLINT` | 否 | `1` | 是 | — | — | `id = 1` | PK | 固定唯一配置行；初始化必须创建该行 |
| `museum_name` | 标本馆名称 | `VARCHAR(150)` | 否 | — | 否 | — | — | 非空 | — | 首页和公共设置展示 |
| `museum_intro` | 标本馆简介 | `TEXT` | 否 | — | 否 | — | — | — | — | 场馆介绍 |
| `opening_hours` | 开放时间说明 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 如 09:00-17:00 |
| `closed_day_note` | 常规闭馆日说明 | `VARCHAR(255)` | 是 | — | 否 | — | — | — | — | 如每周一闭馆维护 |
| `address` | 场馆地址 | `VARCHAR(255)` | 否 | — | 否 | — | — | 非空 | — | 首页和预约页展示 |
| `contact_phone` | 联系电话 | `VARCHAR(30)` | 否 | — | 否 | — | — | 非空 | — | 场馆联系电话 |
| `advance_booking_days` | 允许提前预约天数 | `SMALLINT` | 否 | `14` | 否 | — | — | `> 0` | — | 预约日期窗口，初始化默认值为 14 |
| `max_reservation_people` | 单次预约人数上限 | `SMALLINT` | 否 | `15` | 否 | — | — | `> 0` | — | 单次预约人数上限，初始化默认值为 15 |
| `created_at` | 创建时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 初始化时间 |
| `updated_at` | 更新时间 | `TIMESTAMPTZ` | 否 | `CURRENT_TIMESTAMP` | 否 | — | — | — | — | 设置更新时间 |

**表级约束、初始化与索引：**

- 主键：`id`（`SMALLINT`，非自增）；CHECK `id = 1` 保证最多存在一行，不能保证行一定存在。
- 初始化：部署种子必须创建 `id = 1` 的完整默认记录；默认允许提前预约 14 天、默认单次预约人数上限 15 人，其余场馆必填信息由初始化数据提供。
- 运行保护：只允许更新 `id = 1`，禁止新增其他主键记录和物理删除；更新配置与写操作日志处于同一业务事务。
- 异常处理：读取前确认 `id=1` 存在；缺失时按“系统配置初始化异常”明确报错，不静默使用不确定默认值，不在普通读取路径自动补建。
- CHECK：`advance_booking_days > 0`、`max_reservation_people > 0`；必填场馆信息非空。
- 索引：仅主键索引；不采用键值对或 JSONB 万能配置。

## 六、数据库设计汇总清单

### 6.1 全部外键关系清单

所有外键 `ON UPDATE NO ACTION`。下表与 ER 图及第二阶段外键设计一一对应，共 54 个外键：

| 序号 | 子表.字段 | 父表.字段 | 可空 | ON DELETE | 关系说明 |
|---:|---|---|---|---|---|
| 1 | `admin_user_roles.admin_user_id` | `admin_users.id` | 否 | `CASCADE` | 管理员角色分配 |
| 2 | `admin_user_roles.role_id` | `roles.id` | 否 | `RESTRICT` | 内置角色不可删除 |
| 3 | `role_permission.role_id` | `roles.id` | 否 | `RESTRICT` | 角色权限关系 |
| 4 | `role_permission.permission_id` | `permissions.id` | 否 | `RESTRICT` | 权限项关联 |
| 5 | `specimens.category_id` | `specimen_categories.id` | 否 | `RESTRICT` | 有标本的分类不可删除 |
| 6 | `specimen_images.specimen_id` | `specimens.id` | 否 | `CASCADE` | 从属图片 |
| 7 | `specimen_favorites.user_id` | `users.id` | 否 | `CASCADE` | 当前标本收藏状态 |
| 8 | `specimen_favorites.specimen_id` | `specimens.id` | 否 | `CASCADE` | 当前标本收藏状态 |
| 9 | `specimen_browse_histories.user_id` | `users.id` | 否 | `CASCADE` | 最近浏览状态 |
| 10 | `specimen_browse_histories.specimen_id` | `specimens.id` | 否 | `CASCADE` | 最近浏览状态 |
| 11 | `specimen_inventory_anomalies.specimen_id` | `specimens.id` | 否 | `RESTRICT` | 异常所属标本 |
| 12 | `specimen_inventory_anomalies.borrowing_id` | `specimen_borrowings.id` | 是 | `RESTRICT` | 借用来源异常 |
| 13 | `specimen_inventory_anomalies.borrowing_return_id` | `specimen_borrowing_returns.id` | 是 | `RESTRICT` | 归还来源异常 |
| 14 | `specimen_inventory_anomalies.created_by` | `admin_users.id` | 否 | `RESTRICT` | 异常登记人 |
| 15 | `specimen_inventory_anomalies.processed_by` | `admin_users.id` | 是 | `RESTRICT` | 修复/报废处理人 |
| 16 | `specimen_inventory_logs.specimen_id` | `specimens.id` | 否 | `RESTRICT` | 库存流水标本 |
| 17 | `specimen_inventory_logs.operator_id` | `admin_users.id` | 否 | `RESTRICT` | 库存操作人 |
| 18 | `specimen_inventory_logs.borrowing_id` | `specimen_borrowings.id` | 是 | `RESTRICT` | 借用业务流水 |
| 19 | `specimen_inventory_logs.borrowing_lend_id` | `specimen_borrowing_lends.id` | 是 | `RESTRICT` | 实际借出流水 |
| 20 | `specimen_inventory_logs.borrowing_return_id` | `specimen_borrowing_returns.id` | 是 | `RESTRICT` | 归还验收流水 |
| 21 | `specimen_inventory_logs.anomaly_id` | `specimen_inventory_anomalies.id` | 是 | `RESTRICT` | 异常处理流水 |
| 22 | `visit_reservations.user_id` | `users.id` | 否 | `RESTRICT` | 预约用户 |
| 23 | `visit_reservations.time_slot_id` | `visit_time_slots.id` | 否 | `RESTRICT` | 预约时段 |
| 24 | `visit_reservations.reviewed_by` | `admin_users.id` | 是 | `RESTRICT` | 预约审核人 |
| 25 | `visit_reservations.cancelled_by_admin_id` | `admin_users.id` | 是 | `RESTRICT` | 后台取消人 |
| 26 | `visit_reservations.checked_in_by` | `admin_users.id` | 是 | `RESTRICT` | 到馆登记人 |
| 27 | `specimen_borrowings.user_id` | `users.id` | 否 | `RESTRICT` | 借用申请人 |
| 28 | `specimen_borrowings.specimen_id` | `specimens.id` | 否 | `RESTRICT` | 被借标本 |
| 29 | `specimen_borrowings.reviewed_by` | `admin_users.id` | 是 | `RESTRICT` | 借用审核人 |
| 30 | `specimen_borrowings.cancelled_by_admin_id` | `admin_users.id` | 是 | `RESTRICT` | 借用取消人 |
| 31 | `specimen_borrowing_attachments.borrowing_id` | `specimen_borrowings.id` | 否 | `CASCADE` | 从属证明材料 |
| 32 | `specimen_borrowing_lends.borrowing_id` | `specimen_borrowings.id` | 否 | `RESTRICT` | 实际借出事实 |
| 33 | `specimen_borrowing_lends.handled_by` | `admin_users.id` | 否 | `RESTRICT` | 借出经办人 |
| 34 | `specimen_borrowing_returns.borrowing_id` | `specimen_borrowings.id` | 否 | `RESTRICT` | 归还验收事实 |
| 35 | `specimen_borrowing_returns.accepted_by` | `admin_users.id` | 否 | `RESTRICT` | 归还验收人 |
| 36 | `science_articles.category_id` | `science_article_categories.id` | 否 | `RESTRICT` | 有文章的分类不可删除 |
| 37 | `science_article_favorites.user_id` | `users.id` | 否 | `CASCADE` | 当前文章收藏状态 |
| 38 | `science_article_favorites.science_article_id` | `science_articles.id` | 否 | `CASCADE` | 当前文章收藏状态 |
| 39 | `science_article_browse_histories.user_id` | `users.id` | 否 | `CASCADE` | 最近文章浏览状态 |
| 40 | `science_article_browse_histories.science_article_id` | `science_articles.id` | 否 | `CASCADE` | 最近文章浏览状态 |
| 41 | `activity_registrations.activity_id` | `activities.id` | 否 | `RESTRICT` | 活动报名历史 |
| 42 | `activity_registrations.user_id` | `users.id` | 否 | `RESTRICT` | 活动报名用户 |
| 43 | `activity_registrations.reviewed_by` | `admin_users.id` | 是 | `RESTRICT` | 报名审核人 |
| 44 | `activity_registrations.cancelled_by_admin_id` | `admin_users.id` | 是 | `RESTRICT` | 报名后台取消人 |
| 45 | `activity_registrations.attendance_recorded_by` | `admin_users.id` | 是 | `RESTRICT` | 参加/爽约登记人 |
| 46 | `banners.announcement_id` | `announcements.id` | 是 | `RESTRICT` | 公告轮播目标 |
| 47 | `banners.activity_id` | `activities.id` | 是 | `RESTRICT` | 活动轮播目标 |
| 48 | `banners.science_article_id` | `science_articles.id` | 是 | `RESTRICT` | 文章轮播目标 |
| 49 | `banners.specimen_id` | `specimens.id` | 是 | `RESTRICT` | 标本轮播目标 |
| 50 | `notifications.user_id` | `users.id` | 否 | `RESTRICT` | 通知接收用户 |
| 51 | `notifications.visit_reservation_id` | `visit_reservations.id` | 是 | `RESTRICT` | 预约业务通知 |
| 52 | `notifications.specimen_borrowing_id` | `specimen_borrowings.id` | 是 | `RESTRICT` | 借用业务通知 |
| 53 | `notifications.activity_registration_id` | `activity_registrations.id` | 是 | `RESTRICT` | 活动报名通知 |
| 54 | `operation_logs.admin_user_id` | `admin_users.id` | 是 | `SET NULL` | 日志保留账号快照 |

### 6.2 主键与业务唯一标识汇总

- 除 `system_settings.id` 为固定 `SMALLINT` 外，所有业务表主键均为 `BIGINT GENERATED BY DEFAULT AS IDENTITY`。
- 31 张表的逐表主键、组合唯一和部分唯一对照见 3.2。
- 单列业务唯一：`users.openid`、`users.unionid`、`users.phone`、`admin_users.username`、`roles.code`、`roles.name`、`permissions.code`、`specimen_categories.code`、`specimens.specimen_code`、`specimen_inventory_anomalies.anomaly_no`、`visit_reservations.reservation_no`、`specimen_borrowings.borrowing_no`、`specimen_borrowing_lends.borrowing_id`、`science_article_categories.name`、`notifications.dedup_key`。
- 组合唯一：`admin_user_roles(admin_user_id, role_id)`、`role_permission(role_id, permission_id)`、`specimen_favorites(user_id, specimen_id)`、`specimen_browse_histories(user_id, specimen_id)`、`specimen_inventory_logs(operation_no, balance_type)`、`science_article_favorites(user_id, science_article_id)`、`science_article_browse_histories(user_id, science_article_id)`、`activity_registrations(activity_id, user_id)`。
- 部分唯一：`specimen_images(specimen_id) WHERE is_cover = TRUE`、`visit_closed_dates(closed_date) WHERE deleted_at IS NULL`、`visit_reservations(user_id, visit_date, time_slot_id) WHERE status IN ('pending_review','approved')`。

### 6.3 状态字段与枚举字段汇总

| 表/字段 | 合法取值 | 中文含义 |
|---|---|---|
| `users.status`、`admin_users.status` | `active`、`disabled` | 启用、禁用 |
| `users.identity_type` | `student`、`teacher`、`other_campus` | 学生、教师、其他校园人员 |
| `roles.code` | `super_admin`、`specimen_admin`、`reservation_admin`、`borrowing_admin`、`content_admin` | 超级管理员、标本管理员、预约管理员、借用管理员、内容管理员 |
| `permissions.permission_type` | `menu`、`action` | 菜单权限、操作权限 |
| `specimens.display_status` | `draft`、`published`、`offline` | 草稿、已发布、已下架 |
| `specimen_inventory_anomalies.source_type` | `borrow_return`、`inventory_adjustment` | 借用归还、库存盘点调整 |
| `specimen_inventory_anomalies.anomaly_type` | `damaged`、`lost` | 损坏、丢失 |
| `specimen_inventory_anomalies.status` | `pending_repair`、`repaired`、`scrapped`、`registered` | 待修复、已修复、已报废、已登记 |
| `specimen_inventory_logs.balance_type` | `total`、`available`、`borrowed`、`abnormal_pending` | 馆藏总量、可借数量、借出数量、异常待处理数量 |
| `specimen_inventory_logs.change_type` | `inbound`、`adjust_increase`、`adjust_decrease`、`transfer_to_abnormal`、`borrow_out`、`return_good`、`return_damaged`、`return_lost`、`repair_completed`、`scrap_writeoff` | 十类库存变动 |
| `visit_reservations.status` | `pending_review`、`approved`、`rejected`、`cancelled`、`completed` | 待审核、已通过、已拒绝、已取消、已完成 |
| `visit_reservations.arrival_result` | `attended`、`no_show` | 已到馆、爽约 |
| `visit_reservations.cancelled_by_type`、`specimen_borrowings.cancelled_by_type`、`activity_registrations.cancelled_by_type` | `user`、`admin` | 用户取消、管理员取消 |
| `specimen_borrowings.purpose_type` | `teaching`、`research`、`campus_display`、`other` | 教学实验、科研活动、校园展示、其他 |
| `specimen_borrowings.status` | `pending_review`、`pending_lend`、`borrowed`、`partially_returned`、`returned`、`rejected`、`cancelled` | 待审核、待借出、借用中、部分归还、已归还、已拒绝、已取消 |
| `science_articles.status` | `draft`、`published`、`offline` | 草稿、已发布、已下架 |
| `activities.category` | `specimen_making`、`lecture`、`campus_tour`、`other` | 标本制作、专题讲座、校园考察、其他 |
| `activities.publish_status` | `draft`、`published`、`offline` | 草稿、已发布、已下架 |
| `activity_registrations.status` | `pending_review`、`approved`、`rejected`、`cancelled`、`attended`、`no_show` | 待审核、已通过、已拒绝、已取消、已参加、已爽约 |
| `announcements.category` | `open_notice`、`visit_notice`、`activity_notice`、`closure_notice`、`other_notice` | 开放、参观、活动、闭馆、其他公告 |
| `announcements.status` | `draft`、`published`、`withdrawn` | 草稿、已发布、已撤回 |
| `banners.target_type` | `none`、`announcement`、`activity`、`article`、`specimen` | 不跳转、公告、活动、文章、标本 |
| `notifications.business_type` | `visit_reservation`、`specimen_borrowing`、`activity_registration` | 预约、借用、活动报名 |
| `notifications.notification_type` | `reservation_approved`、`reservation_rejected`、`reservation_upcoming`、`borrowing_approved`、`borrowing_rejected`、`borrowing_due`、`borrowing_overdue_first`、`return_completed`、`activity_registration_approved`、`activity_registration_rejected`、`activity_upcoming` | 预约通过/拒绝/临近；借用通过/拒绝/到期/首次逾期；归还完成；活动报名通过/拒绝/临近开始 |
| `operation_logs.event_type` | `login_success`、`login_failed`、`logout`、`business_operation` | 登录成功、登录失败、退出、业务操作 |

### 6.4 关键 CHECK 约束汇总

- **库存恒等式：** `specimens.total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`，四项非负。
- **库存异常：** 数量 `>0`、`reason` 必填；只允许 `damaged+pending_repair`、`damaged+repaired`、`damaged+scrapped`、`lost+registered`；待修复和已登记的处理人/时间/说明为空，已修复/已报废三项非空；借用归还来源字段与来源类型一致。
- **库存流水：** `after_quantity = before_quantity + quantity_delta`、前后非负、变动非零；`balance_type` 与 `change_type` 组合和方向符合库存矩阵；业务引用按变动类型必填或为空。
- **借用申请和借出：** 申请数量 `>0`、归还日期不早于借用日期、状态与审核/取消字段一致；实际借出数量 `>0` 且申请唯一。
- **归还验收：** 三类数量非负、合计 `>0`；损坏或丢失时异常说明非空；剩余未还上限由事务校验。
- **时段和预约：** 时段起止先后及容量正数；预约人数正数、时段快照先后、状态与审核/取消/到馆字段一致；到馆人数非负，已到馆时 `>0`、爽约时为 0。
- **活动：** 结束晚于开始、报名开始早于截止、报名截止不晚于活动开始、容量正数；报名状态与审核/取消/到场字段一致；容量调整不得低于占用人数。
- **内容发布：** 文章/公告已发布必须有发布时间；浏览量非负；必填标题/作者/内容/发布机构等非空。
- **轮播和通知：** 轮播类型与四个目标外键严格匹配；通知业务类型、通知类型与三个业务外键严格匹配；去重键唯一。
- **权限和日志：** 角色编码固定五种；权限类型为 `menu/action`；除登录失败外操作日志必须有管理员；账号/模块/动作/摘要非空。
- **系统设置：** `id=1`、提前预约天数 `>0`、单次人数上限 `>0`；初始化创建默认记录，运行期不得删除。

### 6.5 关键索引汇总

| 查询场景 | 主要索引 |
|---|---|
| 用户列表、姓名/学号搜索 | `idx_users_real_name`、`idx_users_student_staff_no`、`idx_users_status_created` |
| 管理员和角色权限 | `uq_admin_users_username`、`idx_admin_user_roles_role`、`idx_role_permission_permission` |
| 小程序标本列表、最新排序 | `idx_specimens_public_list`、`idx_specimens_category` |
| 可借标本、热门标本 | `idx_specimens_borrowable`、`idx_specimens_hot` |
| 收藏与最近浏览 | `idx_specimen_favorites_user_time`、`idx_specimen_browse_user_time`、`idx_article_favorites_user_time`、`idx_article_browse_user_time` |
| 库存异常与流水 | `idx_inventory_anomalies_specimen_status`、`idx_inventory_logs_specimen_time`、`idx_inventory_logs_operation`、`uq_inventory_logs_operation_balance`、`idx_inventory_logs_change_time` |
| 预约列表和名额统计 | `idx_visit_reservations_user_status`、`idx_visit_reservations_status_date`、`idx_visit_reservations_quota`、`uq_visit_reservations_active_user_slot` |
| 借用与逾期、归还 | `idx_specimen_borrowings_user_status`、`idx_specimen_borrowings_status_due`、`idx_borrowing_returns_borrowing_time` |
| 文章列表、分类、置顶 | `idx_science_articles_public_list`、`idx_science_articles_category_list` |
| 活动列表、报名窗口、名额 | `idx_activities_publish_start`、`idx_activities_registration_window`、`idx_activity_registrations_status` |
| 公告、轮播 | `idx_announcements_public_list`、`idx_announcements_category_list`、`idx_banners_enabled_sort` |
| 通知未读与列表 | `idx_notifications_user_unread`、`idx_notifications_user_read_created`、`idx_notifications_user_type_created` |
| 操作日志 | `idx_operation_logs_created_at`、`idx_operation_logs_admin_time`、`idx_operation_logs_event_time`、`idx_operation_logs_module_action_time`、`idx_operation_logs_target` |

### 6.6 软删除与历史保护表

**使用 `deleted_at` SoftDeletes 的表：**

- `specimens`
- `visit_closed_dates`
- `science_articles`
- `activities`
- `announcements`
- `banners`

**不使用软删除的表：**

- 用户和管理员通过 `status` 禁用保留历史，不物理删除。
- 借出、归还、库存流水、操作日志、通知等历史表不使用 `deleted_at`。
- 收藏和最近浏览为当前状态关系，取消/清空时删除对应记录。

### 6.7 只追加、不可随意修改的历史记录表

| 表 | 保留规则 |
|---|---|
| `specimen_inventory_logs` | 只追加，不提供更新、删除；库存变化同事务写齐 |
| `specimen_inventory_anomalies` | 保留登记事实，仅允许合法状态推进并记录处理人/时间/说明 |
| `specimen_borrowing_lends` | 实际借出事实，只写入一次，不重复或覆盖 |
| `specimen_borrowing_returns` | 每次归还新增一行，不覆盖历史 |
| `notifications` | 通知内容只生成一次，后续仅更新 `read_at` |
| `operation_logs` | 只追加，不更新、不删除、不软删除 |

### 6.8 关键字段命名与时间字段规范

- 表名、字段名统一英文 `snake_case`；主键统一 `id`；外键使用 `<实体>_id`；业务编号使用 `_no`。
- 时刻字段统一 `TIMESTAMPTZ`：`created_at`、`updated_at`、`deleted_at`、各类业务 `_at`。
- 日期字段统一 `DATE`：`collection_date`、`visit_date`、`closed_date`、`planned_borrow_date`、`expected_return_date`。
- 每日时段使用 `TIME`：`start_time`、`end_time`、`slot_start_time`、`slot_end_time`。
- 数量/计数使用 `INTEGER` 并设置边界 CHECK；字节大小使用 `BIGINT`；无金额字段。
- 布尔字段使用 `is_`、`allow_`、`requires_`、`must_` 等前缀；JSONB 仅用于 `operation_logs.detail`；IP 使用 `INET`。
- `created_at`/`updated_at` 默认 `CURRENT_TIMESTAMP`；仅追加表禁用 `updated_at`；`specimen_borrowing_attachments` 使用 `uploaded_at` 并关闭默认时间戳。

## 七、质量自检结果

### 7.1 表数量检查

| 检查项 | 结果 |
|---|---|
| 业务表章节数量 | 通过：31 个 |
| 表名去重数量 | 通过：31 个唯一表名 |
| 总览清单与数据字典一致性 | 通过：31 个表名完全一致 |
| 是否新增、删除、合并或拆分业务表 | 无 |
| `personal_access_tokens` 是否误计入 | 否，仅作为 Sanctum 框架支撑表说明 |

### 7.2 字段一致性检查

- 通过程序逐表、逐行将第三阶段数据字典字段表与第二阶段报告进行文本集合比对：
  - 第二阶段 31 张表、350 个字段。
  - 第三阶段 31 张表、350 个字段。
  - 差异数量：0。
- 字段名称、中文名、PostgreSQL 类型、NULL、默认值、主键、外键、唯一约束、CHECK、索引和说明均与第二阶段一致。
- `created_at`、`updated_at`、`deleted_at`、`uploaded_at`、各业务 `_at`、`_date`、`_time` 字段均未遗漏。
- 未增删字段，未修改字段类型、NULL、默认值或含义。

### 7.3 关系一致性检查

| 检查项 | 结果 |
|---|---|
| ER 图覆盖业务表 | 通过：全局 ER 图和 7 个模块子图覆盖 31 张表 |
| 全局 ER 关系数量 | 54 条，与第二阶段 54 个外键一一对应 |
| 模块子图覆盖 | 通过：7 个模块的全部模块表均出现在对应子图中 |
| 是否存在虚构外键 | 否 |
| 可空父关系表示 | 通过：必填外键在父侧使用 `||`，可空外键在父侧使用 `|o`；多子关系使用子侧 `o{`，1:0..1 使用子侧 `o|`，与 1.3 图例一致 |
| 1:1 关系 | 通过：`specimen_borrowings` 1:0..1 `specimen_borrowing_lends` |
| M:N 关系 | 通过：管理员—角色、角色—权限均通过独立关联表表达 |
| 无外键关系 | 通过：`visit_closed_dates` 仅日期逻辑约束；`system_settings` 独立单行；`users` 与 `admin_users` 不共享账号表 |
| 跨模块关系 | 通过：模块子图保留相关外部实体和全部跨模块外键，未丢失关系 |

### 7.4 业务一致性检查

- 库存当前四项指标与恒等式在 `specimens` 及第四章、第六章均有说明。
- `specimen_inventory_logs` 保留单指标拆行、`operation_no` 分组、`(operation_no, balance_type)` 组合唯一、全指标同事务写齐和失败回滚规则。
- 借用申请、附件、实际借出、归还验收、库存异常、库存流水关系与第二阶段一致；未出现 `specimen_borrowing_items`。
- 损坏异常使用待修复/已修复/已报废，丢失仅使用已登记；登记原因、处理字段和库存影响与第二阶段一致。
- 预约有效占用、活动报名占用状态、容量调整不得低于占用人数、超级管理员保护锁顺序、通知去重规则均完整保留。
- 文章与标本不建立强制关联；最近浏览表与内容累计浏览量分开表达。
- 轮播只使用五种跳转类型并采用类型化可空外键；通知采用业务类型和三个业务外键匹配，不包含群发或微信订阅消息字段。
- 没有增加名额表、报名流水表、浏览事件表、验证码表、自定义角色表或超级管理员保护表。

### 7.5 文档一致性检查

- 数据字典与第二阶段报告字段行比对差异为 0。
- ER 图引用的实体名与 31 张表对应；章节中的键对照表、外键清单、状态枚举、约束和索引汇总互相一致。
- 所有 Mermaid 图均保留源码；文档中代码块均为 Mermaid ER 源码，无建表 SQL、Laravel Migration 或 PHP 代码。
- 全文 ER 图数量：1 张全局图 + 7 张模块子图 = 8 张 Mermaid ER 图。
- 当前执行环境未安装 Mermaid CLI/渲染器，未生成渲染图片；已完成实体覆盖、关系数量、关系方向和语法结构的人工及脚本静态审校。

### 7.6 自检发现的问题与处理

本次自检未发现第一阶段或第二阶段基线存在实质性冲突，无需修改基线。

未发现需要新增业务实体或调整既有表结构的问题。以下为第二阶段已经保留、且不影响本次交付的非阻断业务口径，后续按对应功能阶段确认：

1. 数据报表中的“借用数量”采用申请数量还是实际借出数量。
2. 预约临近、借用到期、活动开始前提醒的具体提前时间。
3. 游客浏览及重复刷新是否计入内容累计浏览量，以及热门标本排序权重。
4. 用户身份编码 `student / teacher / other_campus` 的最终中文展示映射。
5. 用户协议与隐私政策采用前端静态维护还是后台配置。
6. 实际到馆人数是否需要限制为不超过原预约人数。

### 7.7 阶段结论

第三阶段交付物已经完整覆盖第二阶段确定的 31 张业务表：

- 已完成 1 张覆盖全部 31 张表的全局 ER 图和 7 张模块 ER 子图。
- 已完成 31 张表的完整字段级数据字典，共 350 个字段。
- 已完成主键、54 个外键、唯一约束、CHECK、索引、软删除、只追加历史表和枚举状态汇总。
- 已完成库存、借用、预约、活动、权限、通知、轮播和浏览量的复杂关系说明。
- ER 图、数据字典、外键清单和第二阶段基线保持一致。

本阶段文档可作为后续数据库建表、Laravel 开发、数据初始化和测试设计的追溯依据。
