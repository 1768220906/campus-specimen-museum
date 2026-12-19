# 校园标本馆系统

## 第五阶段第三项：Web 管理后台架构设计文档

- 文档日期：2026-12-19（2026-12-16 初版，2026-12-19 开发前最终总审查收口定稿）
- 文档阶段：第五阶段第三项——Web 管理后台专项架构设计
- 文档状态：已通过独立复审与开发前最终总审查收口，正式定稿
- 技术基线：React 19 + TypeScript 5.x + Vite 6 + Tailwind CSS 4 + shadcn/ui + React Router 7 + TanStack Query 5 + Axios 1.x + React Hook Form 7 + Zod 3 + Lucide React（已于 2026-12-19 开发前总审查冻结）
- 业务基线：需求文档 V1.1、31 张业务表、第四阶段 158 个 API（后台 107 个）、五类固定后台角色
- 设计依据：正式需求、第一至第三阶段数据库成果、第四阶段 API 与修订记录、技术栈统一修订报告、第五阶段整体与小程序架构、UI 设计系统、22 个 Web 后台原型
- 本次范围：Web 管理后台总体架构、技术选型、项目分层、22 个页面与路由、RBAC 前端控制、管理员认证与 Token、API 层、服务端/客户端状态、组件、表单、图片附件、错误与反馈、UI 设计系统、关键流程、可维护性与待确认事项
- 本次不包含：任何实际代码或工程初始化、API 契约修改、数据库结构修改、Laravel 后端专项架构、CloudBase 部署架构、微信小程序架构调整

---

## 一、文档基本信息与版本记录

### 1.1 基本信息

| 项目 | 内容 |
|---|---|
| 项目名称 | 校园标本馆管理与展示系统 |
| 文档名称 | 第五阶段 Web 管理后台架构设计文档 |
| 适用端 | Web 管理后台（桌面端浏览器） |
| 适用账号 | 后台管理员 `admin_users`，Token 能力 `admin` |
| 技术主线 | React + shadcn/ui |
| API 前缀 | `/api/v1/admin/...`，后台接口 107 个 |
| 设计状态 | 推荐架构，等待独立复审；不自行定稿 |

### 1.2 版本记录

| 版本 | 日期 | 说明 |
|---|---|---|
| V1.0 | 2026-12-16 | 依据现有需求、数据库、API、整体与小程序架构、UI 设计系统及 22 个 Web 原型完成首版专项架构设计；不修改任何既有基线文档或原型 |
| V1.0-r1 | 2026-12-16 | 小范围修订：明确聚合页面 OR 进入规则与页签/数据权限、修正私有附件访问失败重试边界、澄清 Token 存储待确认文字、修正 `web_9` 页面映射文字；不修改技术基线、API/数据库或业务范围 |

### 1.3 术语约定

- **管理员**：后台账号 `admin_users`，与小程序普通用户 `users` 完全分离。
- **后台接口**：第四阶段 API 文档第七章列出的 107 个 `A-*` 接口。
- **公共图片**：分类图、标本图、文章/活动封面、轮播图等受控公开访问图片。
- **私有附件**：借用证明材料，只能通过后端鉴权下载或短期签名 URL 访问。
- **权限码**：`A-AUTH-01/03` 返回的 `permissions` 字符串数组，例如 `specimen.view`。
- **实际权限**：后端按当前管理员的角色关系计算出的权限码集合；前端不自行推断。

---

## 二、设计目标与范围

### 2.1 设计目标

1. **业务闭环完整**：覆盖登录、首页统计、标签/分类、标本档案与图片、库存与异常、预约审核与到馆登记、借用审核/借出/归还、文章活动、公告轮播、用户、管理员与角色权限、操作日志、系统设置、通知查询。
2. **与 API 契约严格一致**：所有读写通过 Laravel REST API，不修改 URL、HTTP 方法、字段、状态枚举、错误码和响应结构，不在前端重新定义业务规则。
3. **前后端职责清晰**：后端服务层负责状态机、事务、锁、幂等、库存、名额、权限、超级管理员保护、通知与操作日志；前端负责展示、交互、表单体验和服务端错误呈现。
4. **管理员认证隔离**：管理员使用账号密码登录与 `admin` Token，不复用小程序 `mini_user` Token、微信登录或个人资料接口。
5. **RBAC 以后端权限码为准**：前端只隐藏菜单和操作入口，不硬编码五类角色的完整权限表，也不能以隐藏按钮替代接口鉴权。
6. **安全处理私有附件**：公共图片与私有借用证明分开访问；私有附件不拼永久 URL、不持久化签名地址、不写日志。
7. **符合本科项目复杂度**：模块化单体前端，不引入微前端、复杂插件系统或大量空抽象；完整表单、表格可维护即可。
8. **视觉保持 Botanical Herbarium**：React + shadcn/ui 实现对原型的视觉、布局和交互特征的落地，不重新设计 UI 风格。

### 2.2 本期包含

- 管理员登录/退出、当前管理员资料、修改本人密码、首次改密提示。
- 仪表盘数据卡片和分维度统计展示。
- 标本分类、标本档案、图片管理、库存、入库/盘点/异常处理。
- 参观预约列表/详情、审核、取消、人工到馆登记、时段与闭馆日期。
- 借用列表/详情、审核、取消、实际借出、归还验收、私有附件查看。
- 科普文章及分类、科普活动及报名、公告、首页轮播、公共图片上传。
- 小程序用户查询/详情/档案/状态管理；管理员、固定角色、权限项、权限矩阵；操作日志；系统设置；通知只读查询/统计。
- 公共 UI、表格、分页、筛选、状态、确认、上传、权限控制、错误/空/加载态组件。

### 2.3 本期不包含

- 不引入 Vue 3、Element Plus、uni-app/Taro 或 Laravel Blade 内嵌后台。
- 不实现角色新增/删除、自定义数据范围权限、管理员自助注册、忘记密码自助找回。
- 不实现管理员群发通知、微信订阅消息、站内消息发送接口。
- 不实现二维码签到、AR/3D、AI、推荐、支付、押金、电子发票、文件版本管理。
- 不直接连接 PostgreSQL，不直接写对象存储，不在浏览器保存业务持久化数据。
- 不重新设计数据库表、字段、约束、索引；不修改 158 个 API；不新增 API。
- 不开展 Laravel 内部架构、队列/缓存驱动、对象存储供应商、CloudBase 部署设计。
- 不初始化前端工程、不执行 npm 安装、不编写业务组件代码或测试代码。

### 2.4 资料优先级

1. 正式需求文档 V1.1 与项目负责人已确认口径；
2. 第一至第三阶段正式数据库设计；
3. 第四阶段 API 设计文档、复审修订报告及最终修订记录；
4. 技术栈统一修订报告；
5. 第五阶段整体系统架构、已定稿微信小程序架构；
6. `stitch_ui/design_system.md` 与五次设计稿复审记录；
7. 22 个 Web 原型 `stitch_ui/web_1`～`web_22`。

遇到原型与 API/需求/数据库不一致时，**以正式基线为准，原型只作为布局、交互和视觉参考**；差异单独登记，不自行补业务功能。

---

## 三、相关文档与技术基线

### 3.1 已阅读和对照的资料

| 类别 | 资料 | 本次用途 |
|---|---|---|
| 需求 | `doc/requirements/需求文档.md` | 后台功能模块、角色、页面规划、业务规则、信息架构、操作日志、系统设置 |
| UI 规范 | `stitch_ui/design_system.md` | 颜色、字体、间距、圆角、阴影、动效、组件和文案规范 |
| Web 原型 | `stitch_ui/web_1/code.html`～`stitch_ui/web_22/code.html` | 逐页核对页面标题、主标题、布局、导航、标签页、表格、表单字段、弹窗和按钮；共 22 页 |
| 数据库 | `doc/database/第一阶段-需求与数据实体分析报告.md`、`第二阶段-数据库表结构设计报告.md`、`第三阶段-完整ER图与数据字典.md` | 确认 31 张业务表、实体关系、状态/枚举、库存四计数、约束和后台可维护的实体边界 |
| API | `doc/api/第四阶段-API接口设计文档.md`、`第四阶段-API接口设计复审修订报告.md`、`第四阶段-API接口设计最终修订记录.md` | 确认后台 107 个 `A-*` 接口、统一响应/分页/错误码、管理员认证、RBAC、上传与私有附件边界、幂等和并发规则 |
| 系统架构 | `doc/architecture/第五阶段-整体系统架构设计文档.md` | 确认 React + shadcn/ui、后台定位、与 Laravel/PostgreSQL/文件存储的边界、认证隔离、RBAC、公共能力和未确认事项 |
| 小程序架构 | `doc/architecture/第五阶段-微信小程序架构设计文档.md` | 确认公共约束：API 契约优先级、账号/Token 隔离、文件访问边界、幂等/错误处理和 UI token 落地思路；原型 CDN 不作为运行时方案 |
| 技术栈 | `doc/技术栈统一修订报告.md` | React + shadcn/ui 已确认；Vue 3/Element Plus 仅保留历史记录；其余配套候选未确认 |

> 说明：本次没有对 22 个外观/HTML 原型逐一执行浏览器渲染截图，也没有逐行审计全部内联 CSS；逐页核对了源码中的页面标题、H1/H2、导航、表格字段、表单控件、弹窗和可见按钮。数据库以正式报告中的表和关系为准，未在本文重新设计；API 以 107 个后台接口的路径、方法、参数、权限码和业务规则为准，未对其做审计修订。

### 3.2 不可变基线

| 基线 | 固定口径 | Web 后台遵守方式 |
|---|---|---|
| 后台前端 | React + shadcn/ui 已确认；配套选型待确认 | 不将候选技术写为已定稿；不引入 Vue/Element Plus 作为正式方案 |
| 微信小程序 | 原生小程序，独立前端应用 | Web 不复用其路由、Token、存储或组件运行时；二者可共享视觉规范与业务语义但不耦合代码 |
| 后台管理员账号 | `admin_users` 表，账号密码登录，Token 能力 `admin`，与 `users`/`mini_user` 隔离 | Web 只调用 `/api/v1/admin/auth/*` 及 `/api/v1/admin/*`；不调用 `U-*` 接口，不保存普通用户 Token |
| RBAC | 固定五类角色；不新增/删除角色；`super_admin` 受保护 | 前端按接口 `roles`、`permissions` 渲染；不硬编码职责全集；不绕过后端权限校验 |
| API | 158 个，统一 `/api/v1`；后台 107 个，统一响应结构和分页结构 | 所有请求在固定 API 服务层组织；不发明接口、字段或错误码 |
| 数据库 | 31 张业务表；PostgreSQL；`personal_access_tokens` 是框架支撑表 | Web 不直连数据库，不把统计聚合做在浏览器；不增加本地业务状态作为事实来源 |
| 文件 | 公共图片与私有附件分离；借用证明为私有文件 | 公共图片走受控公开 URL；私有附件只经 `A-BRW-03` 获取临时访问地址并鉴权访问 |
| 已确认规则 | 借用统计三指标、提醒提前 24 小时由部署配置提供、浏览量/身份编码口径、协议静态维护、到馆人数边界 | 页面只展示接口返回值；不在前端重算或推断正式业务规则 |

### 3.3 与小程序架构的边界和共享约定

| 维度 | 共享/一致性 | Web 独立部分 |
|---|---|---|
| API 服务 | Laravel 单体统一 API 网关；统一响应、错误码、分页、日期时间格式 | Web 只调用 `A-*` 后台接口；不请求小程序三态公开/可选登录接口 |
| 账号 | 两套独立账号体系不混用 | Web 管理员登录/退出、改密、Token 生命周期与小程序不同 |
| 权限 | 服务端为最终权威 | 小程序无后台 RBAC；Web 以后端返回 `permissions` 控制界面 |
| 状态 | 库存、名额、状态流转、通知等由后端决定 | Web 展示后台管理视图与待办统计；不和小程序共享运行时 store |
| 文件 | 公共图片和私有附件的安全边界一致；私有 URL 不持久化、不写日志 | Web 通过 `A-MEDIA-01` 上传公共业务图片；通过 `A-BRW-03` 临时访问借用证明；不回退成公开图片 |
| UI | 遵循 Botanical Herbarium 颜色、字体、间距、卡片、状态色和文案方向 | Web 用 React + shadcn/ui + 桌面布局落地 240px 侧栏、12 列内容区；不直接运行小程序 WXML/WXSS |

---

## 四、Web 管理后台总体架构

### 4.1 在系统中的位置

Web 管理后台是面向五类后台管理员的桌面浏览器单页应用（SPA），与微信小程序是两个独立前端应用，共同访问 Laravel REST API。Web 不连接 PostgreSQL、不直接读写对象存储、不作为业务数据持久化层。

```mermaid
flowchart LR
    OP["管理员浏览器"] --> WEB["Web 管理后台<br/>React + shadcn/ui<br/>22 个页面"]
    WEB -->|"HTTPS REST API<br/>/api/v1/admin/..."| API["Laravel REST API<br/>认证、权限、业务规则、事务"]
    API --> DB[("PostgreSQL<br/>31 张业务表 + Sanctum 支撑表")]
    API --> FS["文件存储<br/>公共图片 / 私有附件"]
    API --> CACHE["缓存、队列、任务<br/>驱动待后端专项确认"]
    WEB -. "不直接连接" .-> DB
    WEB -. "不直接读写" .-> FS
    API -. "鉴权后返回签名/受限访问地址" .-> WEB
```

### 4.2 与微信小程序的关系

| 关系 | 说明 |
|---|---|
| 用户与内容 | 小程序面向游客和普通用户；Web 面向工作人员与系统管理员。Web 操作产生的状态、库存、内容、通知、统计会通过后端反映到小程序 |
| 代码与运行 | 两个独立工程、独立构建、独立认证、独立运行时状态；共享设计 Token 语义和业务概念，不共享前端组件运行时 |
| 权限体系 | 小程序没有后台 RBAC；Web 使用五类固定角色和 `permissions`，后端统一执行权威鉴权 |
| 文件 | Web 上传的公共图片由后端返回公开访问地址供小程序展示；私有借用证明只走后台鉴权接口与指定访问方式，不公开 |
| 并发与刷新 | Web 页面不是实时推送系统；库存、名额、状态可能被其他管理员或用户改变，提交冲突时展示服务端错误并刷新相关数据 |

### 4.3 职责边界

| 层级 | 负责 | 不负责 |
|---|---|---|
| Web 管理后台（React） | 路由、页面布局、查询展示、表单交互、前端预检、状态呈现、错误提示、文件临时访问、界面权限体验 | 不连接数据库；不直接修改对象存储；不复制状态机/库存/名额规则；不把本地缓存作为权限或业务事实来源 |
| Laravel REST API | 认证、Token、RBAC、参数与业务校验、事务、锁、幂等、文件校验与元数据、日志、站内通知、统一响应 | 不把 Web 页面代码或 Blade 内嵌后台作为本期方案 |
| PostgreSQL / 文件存储 | 持久化、约束、事务、对象内容 | 不由浏览器直接访问 |

### 4.4 公共约束

1. 所有后台业务请求统一以 `/api/v1/admin` 为前缀，除 `A-AUTH-01` 外均需有效 `admin` Token。
2. 后台前端只使用 `admin` Token；不得存储或混用小程序 `mini_user` Token，不调用 `U-*` 个人业务接口。
3. 统计、库存四计数、预约/活动名额、借用剩余数量、逾期标签、审核可用状态等均以接口返回字段为准，前端不作为计算事实来源。
4. 明确不使用 Laravel Blade、Vite 资源内嵌 Laravel 页面或后端模板渲染后台。
5. 后台原型 `web_7` 的左侧绿色馆藏区、`web_1` 的 240px 侧边栏、页面标题区和 12 列内容区作为视觉布局参考，不要求照搬内联 HTML 结构。

---

## 五、技术选型分析

### 5.1 技术选型汇总表

| 层级 | 技术 | 状态 | 推荐结论 | 是否必要 |
|---|---|---|---|---|
| UI 基础框架 | React | 已确认 | 用于构建后台组件化单页应用 | 必要（技术基线） |
| UI 组件/设计体系 | shadcn/ui | 已确认 | 提供可定制的 Radix/样式友好基础组件和统一定制机制 | 必要（技术基线） |
| 语言 | TypeScript | 推荐，待确认 | 强烈推荐；为 107 个后台接口、枚举、表单和权限码提供类型约束 | 非必要，但本项目管理收益高 |
| 构建工具 | Vite | 推荐，待确认 | 用于本地开发热更新和生产静态构建，与 React 搭配简单 | 非必要构建依赖，但建议采用 |
| 样式/Token | Tailwind CSS | 推荐，待确认 | 与 shadcn/ui 和 Botanical Herbarium Token 协同，统一样式和响应式布局 | 非必要，但采用 shadcn/ui 时建议配套 |
| 路由 | React Router | 推荐，待确认 | 负责浏览器 URL、嵌套布局、参数路由、懒加载和认证/权限守卫 | 非必要，但 22 页后台强烈建议 |
| 服务端数据状态 | TanStack Query | 推荐，待确认 | 统一服务器数据缓存、请求状态、关键数据刷新、失效和手动重试 | 非必要，可替代为轻量请求 Hook |
| HTTP 客户端 | Axios | 推荐，待确认 | 统一实例、拦截器、超时、Token、响应解析、上传进度与下载处理 | 非必要，可用原生 `fetch` 封装替代 |
| 表单管理 | React Hook Form | 推荐，待确认 | 降低复杂管理表单重渲染、统一字段注册/错误/提交中状态 | 非必要，可受控组件或 Formik 替代 |
| 校验 | Zod | 推荐，待确认 | 前端字段校验、类型/schema 派生、与服务端字段错误映射配合 | 非必要，可手写校验或 Yup 替代 |
| 图标 | Lucide React | 推荐，待确认 | 导航、表格操作、状态和提示图标统一按需引入 | 非必要，可用现有图标或内联 SVG |

> 除“React + shadcn/ui”外，上表其余技术均标为 **推荐方案，待确认**；未经项目负责人正式确认，不得把这些配套选型当作已定稿依赖。具体版本待初始化时确认。

### 5.2 逐项评估

1. **TypeScript**：管理后台数据模型、状态枚举、表单字段、权限码和 API 响应字段较多，类型可在编译期发现字段拼写和可空错误。更简单替代是 JavaScript + JSDoc；但本项目的接口契约一致性优先，推荐采用。不属于 React 运行必需依赖。
2. **Vite**：启动快、配置简单、原生支持现代 ESM 和 React 插件，适合本科项目开发与静态构建。替代方案是 Webpack/学校模板；不属于业务必需，但建议采用。
3. **Tailwind CSS**：最适合承载设计系统颜色、间距、字体、圆角、状态样式；替代为 CSS Modules/普通 CSS + CSS 变量，或绕开 shadcn/ui 的类体系手工适配。不是技术主线定稿，但若用 shadcn/ui，建议配套。
4. **React Router**：22 页原型覆盖登录、列表、详情、表单、统计等独立 URL，需要刷新直达、参数解析、复用布局、懒加载和 401/403 承接。更简单替代是单页内大量 `activeTab` 状态，无法满足详情分享/浏览器前进后退；建议采用。
5. **TanStack Query**：适合管理后台主要“以服务端数据为主”的页面，可减少手写 loading/error/cache/refetch；替代为 `useEffect` + `fetch` + 自定义 Hook。列表缓存按 API 返回数据存储，不把权威业务计算放入客户端。
6. **Axios**：适合一个统一实例处理 `/api/v1/admin` Base URL、Bearer Token、超时、统一响应解包、错误归一化和上传进度；替代是原生 `fetch` 封装。它不是必要依赖，但可减少各模块重复实现。
7. **React Hook Form**：标本、文章、活动、时段、系统设置等表单字段多、编辑/新增需复用，适合统一错误映射、提交中状态和减少重渲染；替代是受控组件或 Formik。非必要，但可维护性较好。
8. **Zod**：适合声明字段必填、长度、枚举、日期先后等前端 UX 预检，与 React Hook Form 的 resolver 集成；替代为 HTML 原生校验 + 手写函数。**不能替代 Laravel 后端校验**；非必要。
9. **Lucide React**：适合统一 React 图标，避免原型中的 Google Material Symbols CDN 作为生产运行时依赖。替代是内联 SVG 或已有图标库；非必要。
10. **不建议引入的依赖**：不引入 Vue 3/Element Plus、Redux/Zustand/MobX（当前可由 TanStack Query + 少量 Context 解决）、微前端、插件引擎、复杂富文本/拖拽库、图表库不强依赖 UI 库；图表展示可用轻量 SVG/Canvas 或后续确认的单一图表依赖，本次不把任何图表库定为本架构依赖。

### 5.3 选型与工程影响

- 如果确认 TypeScript + Vite + Tailwind，前端就是标准 React 工具链；如果项目负责人只确认 React + shadcn/ui，则可按最小方案使用 JavaScript、现有构建与 CSS 变量实现相同架构边界。
- 本架构原则是“**骨架不依赖具体实现**”：目录、API 服务、状态边界、RBAC、路由、表单和文件规则不因替代库而改变；仅用被确认的实现替换对应适配层。
- 不在本架构中指定 React、Vite、Laravel、PostgreSQL 版本；版本待初始化时确认。

---

## 六、前端项目分层与目录结构

### 6.1 逻辑分层

```mermaid
flowchart TD
    ENTRY["应用入口层<br/>main.tsx / App.tsx"] --> ROUTER["路由层<br/>src/router + src/routes"]
    ROUTER --> PAGE["页面层<br/>src/pages/*（22 个页面）"]
    PAGE --> COMPONENTS["公共组件层<br/>src/components/ui + src/components/common"]
    PAGE --> MODULE["业务模块层<br/>src/modules/*（API 调用编排、钩子、表单）"]
    MODULE --> API["API 请求层<br/>src/api/* + src/lib/axios.ts"]
    MODULE --> TYPES["类型定义层<br/>src/types/*"]
    MODULE --> STORE["轻量全局状态<br/>src/store/*（认证/权限/UI）"]
    MODULE --> UTILS["工具函数层<br/>src/utils/*"]
    COMPONENTS --> TYPES
    COMPONENTS --> UTILS
    API --> UTILS
    STORE --> UTILS
    ENTRY --> STYLES["样式与设计系统层<br/>Tailwind/CSS Tokens + shadcn/ui 主题"]
    STYLES --> ROUTER
```

### 6.2 职责说明

| 层 | 目录 | 核心职责 | 不应承担 |
|---|---|---|---|
| 应用入口 | `src/main.tsx`、`src/App.tsx` | 挂载 React 根、QueryClient/Auth Provider、全局错误边界、全局 Toast 区域、初始化会话恢复 | 不写业务请求和页面数据逻辑 |
| 路由 | `src/router/`、`src/routes/` | 路由树/懒加载、认证守卫、权限码守卫、布局外层 | 不直接实现业务状态机或表单逻辑 |
| 页面 | `src/pages/` | 提取路由参数，渲染布局/表格/表单/弹窗，组合数据 Query 与 mutation，调用业务 Hook/表单 | 不直接 Axios/拼底层 URL；不写跨模块通用规则 |
| 业务模块 | `src/modules/` | 每模块维护 API 调用编排、Query key、数据 DTO 映射、表单 schema、业务级 Hook 和对话框状态 | 不把业务字段拼装散落在视觉组件；不承载后端事务、锁 |
| 公共组件 | `src/components/ui/`、`src/components/common/` | shadcn/ui 基础组件；项目公共 Table/Pagination/ConfirmDialog/ImgUploader 等 | 不直接调用业务 API；不读写全局权限，除非明确传入 |
| API 层 | `src/api/`、`src/api/http/` | 唯一 HTTP 实例；按模块定义 API 函数和路径；统一响应/分页/错误处理；上传下载 | 不处理路由跳转、页面导航和 UI 文案决定 |
| 状态层 | `src/store/`、Query cache | 仅保存认证/权限、必要全局 UI 状态；服务端数据由 TanStack Query 管理 | 不把列表、详情、表单片段全部放入全局 store |
| 类型层 | `src/types/` | `api.ts` 统一响应/分页/错误，`auth.ts`，按模块实体及枚举；DTO 与接口对齐 | 不与页面重复定义新业务字段 |
| 工具层 | `src/utils/` | 日期时间格式、数字格式、Token 存储封装、错误归一化、幂等键、权限判断、文件类型/大小预检、请求取消辅助 | 不放服务端业务规则 |
| 样式与设计系统 | `src/styles/`、`tailwind.config.*` 或等价 token 入口 | Botanical Herbarium CSS 变量/Tokens、全局字体回退、布局间距、状态语义色、shadcn/ui 主题映射 | 不散落页面级任意色值；不直接加载原型 CDN 脚本 |

### 6.3 推荐目录结构示例

```text
web-admin/
├─ src/
│  ├─ main.tsx                         # React 根入口
│  ├─ App.tsx                          # QueryClient/Auth/Toast/ErrorBoundary
│  ├─ routes.tsx                       # 路由表 + 懒加载 + requireAuth/permission
│  ├─ pages/
│  │  ├─ auth/LoginPage.tsx                         # web_7 管理员登录
│  │  ├─ dashboard/DashboardPage.tsx                # web_1 数据仪表盘
│  │  ├─ specimens/
│  │  │  ├─ ListPage.tsx                            # web_2 标本信息管理
│  │  │  ├─ FormPage.tsx                            # web_11 录入/编辑标本档案
│  │  │  ├─ CategoriesPage.tsx                      # web_8 标本分类管理
│  │  │  └─ InventoryPage.tsx                       # web_9 标本库存与变动流水
│  │  ├─ reservations/
│  │  │  ├─ ListPage.tsx                            # web_3 参观预约管理
│  │  │  └─ DetailPage.tsx                          # web_19 参观预约详情
│  │  ├─ borrowings/
│  │  │  ├─ ListPage.tsx                            # web_4 标本借用与归还管理
│  │  │  └─ DetailPage.tsx                          # web_20 标本借用详情
│  │  ├─ content/
│  │  │  ├─ ActivitiesPage.tsx                      # web_5 科普内容与活动管理
│  │  │  └─ ActivityRegistrationsPage.tsx           # web_21 活动报名名单
│  │  ├─ announcements/
│  │  │  └─ AnnouncementsPage.tsx                   # web_10 公告与首页轮播管理
│  │  ├─ users/
│  │  │  ├─ UsersPage.tsx                           # web_6 用户、角色权限与操作日志（用户页签）
│  │  │  └─ UserDetailPage.tsx                      # web_22 校园用户详情档案
│  │  ├─ rbac/RolesPage.tsx                         # web_14 角色与权限矩阵配置
│  │  ├─ settings/SystemSettingsPage.tsx            # web_16 系统设置与参观时段管理
│  │  └─ errors/NotFoundPage.tsx                    # 404（非独立原型业务页）
│  ├─ modules/
│  │  ├─ auth/                        # 登录/退出、当前管理员、改密 hooks 和 schema
│  │  ├─ dashboard/                   # 统计查询、域名指标格式化
│  │  ├─ specimens/                   # 分类、档案、图片、库存、异常 Query/mutation
│  │  ├─ reservations/                # 预约列表/详情/审核/到馆/时段/闭馆
│  │  ├─ borrowings/                  # 借用列表/详情/审核/借出/归还/附件访问
│  │  ├─ content/                     # 文章、分类、活动、报名名单
│  │  ├─ announcements/               # 公告、轮播、目标选择
│  │  ├─ users/                       # 小程序用户列表/详情/档案/状态
│  │  ├─ rbac/                        # 管理员/角色/权限项/矩阵/分配角色
│  │  ├─ settings/                    # 系统配置只读提醒值/保存、时段、闭馆日期
│  │  ├─ notifications/               # 通知只读查询/统计/详情
│  │  └─ operation-logs/              # 操作日志列表/详情
│  ├─ api/
│  │  ├─ http.ts                      # Axios 实例、拦截器、统一响应解析、错误归一化
│  │  ├─ auth.ts                      # A-AUTH-01..04
│  │  ├─ administrators.ts            # A-RBAC-01..07
│  │  ├─ roles.ts                     # A-RBAC-08..10
│  │  ├─ permissions.ts               # A-RBAC-11
│  │  ├─ users.ts                     # A-USR-01..04
│  │  ├─ specimen-categories.ts       # A-SCAT-01..05
│  │  ├─ specimens.ts                 # A-SP-01..09
│  │  ├─ inventory.ts                 # A-INV-01..09
│  │  ├─ reservations.ts              # A-VIS-01..06
│  │  ├─ visit-settings.ts            # A-VIS-07..13（时段/闭馆）
│  │  ├─ borrowings.ts                # A-BRW-01..08（含私有附件访问）
│  │  ├─ articles.ts                  # A-ART-01..11（含分类）
│  │  ├─ activities.ts                # A-ACT-01..11
│  │  ├─ announcements.ts             # A-ANN-01..06
│  │  ├─ banners.ts                   # A-BAN-01..06
│  │  ├─ notifications.ts             # A-NOT-01..03
│  │  ├─ operation-logs.ts            # A-LOG-01..02
│  │  ├─ settings.ts                  # A-CFG-01..02
│  │  ├─ dashboard.ts                 # A-STAT-01
│  │  ├─ statistics.ts                # A-STAT-02
│  │  └─ media.ts                     # A-MEDIA-01
│  ├─ components/
│  │  ├─ ui/                          # shadcn/ui 原语：Button/Input/Table/Dialog/Select...
│  │  ├─ common/                      # AppShell/Sidebar/Topbar/PageHeader/DataTable/
│  │  │                               # Pagination/FilterBar/StatusBadge/ConfirmDialog/
│  │  │                               # PreviewImageUploader/EmptyState/LoadingState/
│  │  │                               # ErrorState/PermissionGate/FormField/DatePicker...
│  │  └─ business/                    # SpecimenImageGallery/AuditActionPanel/
│  │                                  # BorrowProofViewer/ReservationReviewDialog...
│  ├─ store/
│  │  ├─ auth.ts                      # 当前管理员、会话恢复状态、权限码、退出清理
│  │  └─ ui.ts                        # 侧边栏折叠、全局 Toast/Dialog 非业务偏好
│  ├─ types/
│  │  ├─ api.ts                       # ApiResponse/ApiError/ApiPagination
│  │  ├─ auth.ts                      # Admin/ Role/ LoginResponse/ Permission
│  │  └─ entities.ts                  # 各业务 DTO 和枚举（按 API 字段）或按模块拆分
│  ├─ utils/
│  │  ├─ storage.ts                   # 会话存储访问封装，敏感信息不写日志
│  │  ├─ error.ts                     # ApiError 归一化、业务错误映射辅助
│  │  ├─ date.ts / number.ts          # 日期时间/数字格式
│  │  ├─ permissions.ts               # can(permission), canAny, roleName 展示辅助
│  │  ├─ files.ts                     # 文件大小/类型提示、私有 URL 释放
│  │  └─ idempotency.ts               # Idempotency-Key 生成/意图绑定
│  └─ styles/
│     ├─ tokens.css                   # Botanical Herbarium 颜色/间距/圆角变量
│     ├─ globals.css                  # 全局基样式、字体回退、滚动条/焦点
│     └─ shadcn-theme.css            # shadcn/ui component token 映射
├─ .env.example                       # VITE_API_BASE_URL 等非敏感配置示例
├─ tailwind.config.ts                 # 待确认采用 Tailwind 时使用
├─ vite.config.ts                     # 待确认采用 Vite 时使用
├─ tsconfig.json                      # 待确认 TypeScript 时使用
└─ package.json
```

### 6.4 目录归属规则

- 页面目录按实际 22 个后台原型的主业务路径组织；`web_6` 用户、管理员与操作日志的页签可以复用 `pages/users/UsersPage.tsx` 作为聚合页，管理员/角色/日志子组件放相应 `modules` 或在第二层独立页签组件中，不为了多拆页签增加重复路由。
- 所有请求函数放 `src/api/*`，业务查询编排与事务式 UI 状态放 `src/modules/*`，展示组件放 `src/components/*`；不要把业务 API 写进 `components/ui`。
- `pages/` 下不建立大量空目录；初期按需实体化，只有真正有实现的目录才创建。
- 路由与页面菜单名称使用“数据仪表盘/标本信息管理/标本借用管理”等业务名；`web_16` 原型侧边栏的“系统与时段设置”统一采用需求规定的“系统设置”标签。

---

## 七、页面与路由架构

### 7.1 路由设计原则

1. 路由用于表达可刷新的页面、详情和编辑上下文；不把表格筛选、分页参数硬编码进静态路径，查询参数由 `searchParams` 承载并可保留分享/刷新。
2. 22 个 Web 原型逐页对应；允许“聚合页 + 页签/弹窗”落地，不为拆分页签随意增设重复路由。
3. 登录页 `web_7` 是唯一公开后台入口；除 `/login` 外所有业务路由挂在 `RequireAuth` 下（`layout` 为 AppShell）。
4. 认证和权限守卫在页面渲染前执行；无权限页面展示 403 状态并保留返回入口，不自行渲染业务数据。
5. 路由懒加载适合本项目：22 个页面/模块和数据可视化、富文本等非首屏体积应拆分，避免一次加载所有后台模块。
6. 页面不存在（404）和无权限（403）采用明确状态页；404 不泄露资源是否存在，不把无权限误作 404 静默隐藏。

### 7.2 路由树与聚合页面权限（推荐）

```text
/login                                            # 管理员登录（web_7，公开）
├─ /                                                # 登录后跳 /dashboard；未登录跳 /login
├─ /dashboard                                       # 数据仪表盘（web_1）
├─ /specimens                                       # 标本信息管理（web_2）
├─ /specimens/new                                   # 录入新标本（web_11 新建态）
├─ /specimens/:id/edit                              # 编辑标本档案（web_11 编辑态）
├─ /specimen-categories                             # 标本分类管理（web_8）
├─ /inventory                                       # 标本库存与变动流水（web_9）
├─ /reservations                                    # 参观预约管理（web_3）
├─ /reservations/:id                                # 参观预约详情（web_19）
├─ /borrowings                                      # 标本借用与归还管理（web_4）
├─ /borrowings/:id                                  # 标本借用详情（web_20）
├─ /content                                         # 科普内容与活动管理（web_5；活动/文章页签）
├─ /content/activities/new                          # 发布活动（web_13 的活动新建态）
├─ /content/activities/:id/edit                     # 编辑活动（web_13 的活动编辑态）
├─ /content/articles/new                            # 发布科普文章（web_13 的文章新建态）
├─ /content/articles/:id/edit                       # 编辑科普文章（web_13 的文章编辑态）
├─ /content/activities/:id/registrations            # 活动报名名单（web_21）
├─ /announcements                                   # 公告与首页轮播管理（web_10）
├─ /users                                           # 用户与权限日志（web_6；用户/管理员/操作日志页签）
├─ /users/:id                                       # 校园用户详情档案（web_22）
├─ /rbac/roles                                      # 角色与权限矩阵配置（web_14）
├─ /settings                                        # 系统设置与参观时段管理（web_16）
└─ *                                                # 404 页面

非独立路由的页面呈现：
- web_12 借用审批、实际借出登记、归还验收弹窗：由 /borrowings 列表行操作或 /borrowings/:id 打开 Dialog。
- web_15 参观预约审核与到馆登记弹窗：由 /reservations 列表行操作或 /reservations/:id 打开 Dialog。
- web_17 修改登录密码与通用异常状态：由 AppShell 账号菜单打开改密 Dialog；401/403/404 由全局状态组件/路由状态呈现。
- web_18 入库登记、盘点调整、异常处理弹窗：由 /inventory 行操作或库存/异常详情打开 Dialog，不新增独立菜单。
```

**聚合页面访问规则**：

- 聚合父路由（`/content`、`/announcements`、`/users`、`/settings`）采用 **OR** 判断：只要当前管理员拥有该聚合页面**任意一个子模块查看权限**，即可进入聚合父路由并渲染 AppShell；不要求同时拥有所有子模块权限。
- 聚合页内的每个页签/功能区域独立判断查看权限，无权页签/区域不显示或不可用；默认选中当前账号首个可访问页签，URL 请求的 `?tab=...` 若对应页签无权限，则显示该页签无权限状态或导向可访问页签，不能借此绕过守卫。路由与守卫读取当前 `auth.roles/permissions`，不凭角色中文名判断。
- 聚合页面内的数据请求只对当前页签/区域需要的接口发起，且必须在对应真实接口权限码满足时触发；所有请求仍由 Laravel 按实际权限码和账号状态最终校验（见 8.3）。
- Sidebar 仅在聚合页面存在至少一个当前管理员可访问的子模块时显示该聚合导航项；若一个子模块都不可访问，则不显示该入口；普通单模块页面只在对应查看权限满足时显示。
- 各聚合页面权限对照如下（`any` 表示任一即可进入聚合页）：

| 聚合路由 | 可进入聚合页的任一看权限（OR） | 页签/区域与独立查看权限 |
|---|---|---|
| `/content` | `activity.view`、`article.view`、`article_category.view` 任一 | 活动页签 `activity.view`；文章页签 `article.view`；文章分类管理入口 `article_category.view`；活动报名名单入口在活动页签内需 `activity.registration_view` |
| `/users` | `user.view`、`admin_user.view`、`role.view`、`operation_log.view` 任一 | 小程序用户页签 `user.view`；管理员页签 `admin_user.view`；角色管理/权限详情入口 `role.view`（权限项读取 `permission.view`）；操作日志页签 `operation_log.view` |
| `/announcements` | `announcement.view`、`banner.view` 任一 | 公告通知页签 `announcement.view`；首页轮播页签 `banner.view` |
| `/settings` | `system_setting.view`、`visit_slot.view`、`visit_closed_date.view` 任一 | 场馆资料/预约规则区域 `system_setting.view`；参观时段区域 `visit_slot.view`；特殊闭馆日期区域 `visit_closed_date.view`（`reminder_advance_hours` 仅以 `system_setting.view` 读取 `A-CFG-01` 展示） |

> `/users/:id` 需要 `user.view`；`/content` 下的文章/活动编辑子路由按对应资源权限（文章 `article.view`/`article.update`、活动 `activity.view`/`activity.update` 等按动作）；`/content/activities/:id/registrations` 需 `activity.registration_view`。其他非聚合路由仍按其单模块查看权限判断；按钮和写接口仍需对应写权限码。

### 7.3 22 个 Web 原型逐页梳理

| 原型 | 页面/主标题 | 推荐路由/呈现 | 主要模块 | 主导航 | 主要内容与交互（按原型源码核对） |
|---|---|---|---|---|
| `web_1` | Web 后台·数据仪表盘；H1“标本馆运营数据仪表盘” | `/dashboard` 页面 | 仪表盘/统计 | 数据仪表盘 | 顶部统计周期说明、8 个核心指标卡、近 7 日参观预约人数趋势、各门类标本馆藏分布、月度借用与活动报名趋势、分类浏览量占比、待审核预约与借用申请摘要；数据由 `A-STAT-01` 与 `A-STAT-02` 等聚合 |
| `web_2` | Web 后台·标本信息管理；H1“标本信息管理” | `/specimens` 页面 | 标本档案 | 标本信息管理 | 状态汇总（在册/已发布/草稿/已下架）、关键词搜索、分类筛选、展示状态筛选、新增“录入新标本”、标本台账（信息、唯一编号、所属分类、存放位置、可借/总库存、展示状态、操作）、发布/下架/编辑/删除作废；删除/作废确认 Dialog；归档/导出按钮标为原型差异 |
| `web_3` | Web 后台·参观预约管理；H1“参观预约管理” | `/reservations` 页面 | 参观预约 | 参观预约管理 | 状态页签（全部/待审核/已拒绝/已取消/已通过/已完成及数量）、预约列表、日期/编号/时段筛选、审核入口、到馆操作、详情链接、导出预约按钮（原型差异）；状态数量以服务端返回分页和筛选为准 |
| `web_4` | Web 后台·标本借用管理；H1“标本借用与归还管理” | `/borrowings` 页面 | 标本借用 | 标本借用管理 | 全部/待审核/待借出/借用中/部分归还/已归还/已拒绝/已取消筛选、借用卡片/列表、标本/申请人/数量/状态/逾期/剩余未还、审核与归还弹窗、取消申请确认 Dialog、借用记录导出按钮（原型差异） |
| `web_5` | Web 后台·科普与活动管理；H1“科普内容与活动管理” | `/content` 聚合页；活动/文章页签 | 科普活动、科普文章、文章分类 | 科普文章与活动 | 顶部“科普活动/科普文章”页签，活动表（封面名称/分类/举办时间地点/报名人数/状态/操作）、文章列表、搜索框、“文章分类管理”入口、发布文章/活动入口、活动删除确认、文章分类弹窗/侧板；公告与轮播跳转链接 |
| `web_6` | Web 后台·用户与权限日志；H1“用户、角色权限与操作日志” | `/users` 聚合页；小程序注册用户/管理员与角色权限/系统操作日志页签 | 小程序用户、管理员、RBAC 入口、日志 | 用户与权限日志 | 三个页签；用户搜索/身份/状态/预约与借用概览/查看档案/启用禁用；管理员列表、新增管理员 Dialog、分配角色/停用/编辑/重置密码确认（重置密码不得明文展示）；系统操作日志列表与详情 Dialog；系统设置入口；顶部新增管理员 Profile 会影响可见性 |
| `web_7` | Web 后台·管理员登录；H1“校园标本馆数字管理平台” | `/login` 公开页面 | 管理员认证 | 无（全屏登录） | 左侧馆藏展厅视觉区+平台标题，右侧“管理员账号登录”表单：管理员账号、登录密码、“保持登录状态”复选、登录后台管理系统按钮；底部安全审计提示。登录失败统一“账号或密码错误”，无忘记密码入口 |
| `web_8` | Web 后台·标本分类管理；H1“标本分类管理” | `/specimen-categories` 页面 | 标本分类 | 标本分类管理 | 分类列表（名称/编码/封面图/描述/排序/关联标本数/启用状态）、搜索/筛选、新增分类 Dialog（名称、编码、图片、描述、排序、启用）、编辑、启用/禁用、删除；有关联标本时由后端 40901 返回“只能禁用”提示 Dialog |
| `web_9` | Web 后台·标本库存管理；H1“标本库存与变动流水” | `/inventory` 页面 | 库存、库存流水、异常 | 标本库存管理 | 顶部总数/可借/借出/异常待处理概览、筛选、当前库存表（总数、可借、借出、待修复、变动操作），新增入库、库存盘点调整入口，库存变动流水表（时间/流水号/变动类型/指标/变动数量/变动前/变动后/操作人/业务关联），借出/归还跳转、损坏/丢失异常列表 |
| `web_10` | Web 后台·公告与轮播管理；H1“公告与首页轮播管理” | `/announcements` 聚合页；公告/轮播页签 | 公告、首页轮播 | 公告与轮播管理 | “公告通知管理/首页轮播图”双页签、公告类型筛选、公告列表（分类/置顶/浏览量/发布时间/状态/编辑/撤回/删除）、新增/编辑公告 Dialog（标题、分类、正文、发布机构、置顶、状态保存发布/草稿）、轮播列表及新增/编辑（标题、图片、目标类型/目标 ID、排序、启停）、删除确认、上传/更换轮播图 |
| `web_11` | Web 后台·标本录入与编辑；H1“录入 / 编辑标本档案” | `/specimens/new`、`/specimens/:id/edit` | 标本档案、图片 | 标本信息管理 | 多个表单区块：基础分类与命名（编号、名称、分类、学名、别名、允许借用、展示状态）、采集与馆藏档案（地点/日期/人员/来源/保存方式/存放位置）、形态特征与科普说明（形态、科学价值、科普介绍）、标本高清图集（上传、封面、排序、删除）、库存与借用权限（库存四计数只读、可借库存由库存接口调整、允许借用开关）；存草稿/发布/取消；编号编辑只读 |
| `web_12` | Web 后台·借用审批与归还验收；H1“标本借用审批、借出登记与归还验收弹窗” | `/borrowings` 行操作或 `/borrowings/:id` 的 Dialog 组 | 借用审核、实际借出、归还验收 | 标本借用管理 | 1 借用申请审批（申请/库存摘要、审核意见、通过转待借出、拒绝、取消）；2 实际借出登记（申请数量/可借库存、实际借出数量、借出时间/经办人、备注，提交调 `A-BRW-07` 并提示扣库存）；3 归还验收（完好/损坏/丢失数量合计≤剩余、归还时间、验收说明/异常备注，部分/全部归还，提交 `A-BRW-08`） |
| `web_13` | Web 后台·科普文章与活动发布；H1“发布科普文章 / 科普活动” | `/content/articles/new`、`/content/articles/:id/edit`、`/content/activities/new`、`/content/activities/:id/edit` | 文章/活动编辑表单 | 科普文章与活动 | 文章/活动双页签；文章表单（标题、分类、正文、摘要、作者、封面、置顶、存草稿/发布）；活动表单（活动标题、分类、时间/地点、报名时间、容量、是否审核、主讲、介绍、参与须知、封面、草稿/发布、下架）；封面预览/更换；原型“预览效果”和结构化“关联馆藏标本”无对应 API，标差异 |
| `web_14` | Web 后台·角色与权限矩阵配置；H1“角色与权限矩阵配置” | `/rbac/roles` 页面 | 固定角色、权限矩阵、成员分配 | 用户与权限日志（角色权限入口） | 固定五角色列表和成员数/权限数、当前角色选择、权限矩阵按模块勾选、保存权限配置（`A-RBAC-10`）；分配成员 Dialog（`A-RBAC-07`）；原型“新增系统角色/删除角色/编辑角色”不应实现；超级管理员矩阵只读全选，只有实际 super_admin 可调整其他四角色 |
| `web_15` | Web 后台·参观预约审核弹窗；H1“参观预约审核与到馆登记弹窗” | `/reservations` 行操作或 `/reservations/:id` 的 Dialog 组 | 预约审核、到馆登记 | 参观预约管理 | 预约审核弹窗（预约摘要、审核意见：通过/驳回）；人工到馆登记弹窗（已到馆/爽约、实际到馆人数、登记备注、确认提交）；按状态显示只有待审核/已通过可操作 |
| `web_16` | Web 后台·系统设置与时段管理；H1“系统设置与参观时段管理” | `/settings` 页面 | 系统配置、时段、闭馆日期、提醒只读 | 系统设置 | 左侧场馆资料与预约规则（名称、简介、开放/闭馆说明、地址、电话、提前天数、人数上限、保存系统设置）；右侧参观时间段配置（新增/编辑/启停：名称、起止、名额、说明、排序）；特殊闭馆日期（添加、删除及原因）；提醒提前小时数只读展示（部署配置） |
| `web_17` | Web 后台·账号修改密码与安全状态；H1“账号安全弹窗与通用异常状态集” | AppShell 账号菜单 Dialog；403/401/404 全局状态 | 认证安全、异常 UI | 无独立菜单 | 修改登录密码 Dialog（原密码、新密码、确认新密码、复杂度校验）；登录会话过期状态（提示重新登录）；403 无权限状态（当前角色/所需权限提示、联系管理员）；通用错误/空态组件 |
| `web_18` | Web 后台·入库登记、盘点调整与异常处理弹窗；H1“标本入库登记、盘点调整与异常处理弹窗” | `/inventory` 行操作或库存/异常详情 Dialog 组 | 库存入库/调整/异常 | 标本库存管理 | 新增入库登记（原型：选择标本、入库数量、存放位置、入库来源说明；正式提交按 `A-INV-03` 的 `specimen_id/quantity/storage_location/reason`，“入库来源说明”映射为 `reason`，不增字段）；库存盘点调整（盘亏/盘盈/转入待修复、数量、调整原因必填、变动前后预览说明、确认调整 `A-INV-04`）；库存异常详情（异常单号、标本、来源、状态、数量、原因、处理人、处理说明、更新处理状态：修复完成/报废核销 `A-INV-08/09`） |
| `web_19` | Web 后台·参观预约详情；H1“参观预约详情” | `/reservations/:id` 页面 | 预约详情只读 + 操作入口 | 参观预约管理 | 顶部返回、预约编号、状态徽标；预约基础档案（预约类型、申请人/联系方式、时段、人数/实到、参观备注/说明、创建时间）；审核/拒绝/取消/到馆登记历史；按角色权限和状态提供审核、到馆、取消操作入口 |
| `web_20` | Web 后台·标本借用详情；H1“标本借用详情” | `/borrowings/:id` 页面 | 借用详情 + 操作入口 | 标本借用管理 | 顶部返回、申请编号、状态/逾期徽标；申请与标本档案（标本、申请人、申请/实际/剩余、用途、借还日期、联系人）；证明材料清单（仅 `A-BRW-03` 获取元数据与临时访问地址，私有预览/下载）；审批与借出流转记录、归还验收/异常记录；按状态/权限提供审核、借出、归还、取消入口 |
| `web_21` | Web 后台·活动报名名单；H1“冬季校园植物腊叶标本制作工作坊 · 报名名单” | `/content/activities/:id/registrations` 页面 | 活动报名名单/审核/到场 | 科普文章与活动 | 顶部返回、活动名称、报名状态统计卡/筛选、报名名单（姓名/学院学号/电话掩码/报名时间/审核状态/到场）、审核通过/拒绝、取消报名、活动结束后登记已参加/爽约、相关状态操作；仅需审核活动有待审核项 |
| `web_22` | Web 后台·校园用户详情；H1“林知夏 · 用户详情档案” | `/users/:id` 页面 | 小程序用户详情 | 用户与权限日志 | 顶部返回、用户头像/姓名/状态；基本资料（昵称、真实姓名、身份、手机掩码、学号工号、学院、注册时间、账号状态）；统计：预约/借用/活动报名记录；分页或页签列表（`A-USR-04` 按 type=reservation/borrowing/activity_registration）；启用/禁用账号入口（`A-USR-03`） |

> 以上 22 页全部已核对原型源码标题、H1/H2、导航链接、表格/表单结构和按钮文字；不把静态示例数值或虚构数据当真实业务。页面中的“原型差异”同时在第 20 章登记。

### 7.4 布局、侧边栏、顶部导航与面包屑

| 组件 | 组织方式 | 原型/规范依据 |
|---|---|---|
| AppShell | `/login` 与错误独立页使用 AuthLayout；其余后台页面使用 AppShell：左侧 240px 固定侧边栏 + 右侧主工作区 | `design_system.md` 240px persistent sidebar；原型的 `w-60` 侧栏；桌面主内容 12 列流体布局、24px gutter |
| Sidebar | 240px 展开，可在窄屏收起为图标/抽屉；顶部图标+“青麓标本馆后台”/版本；导航按运营概览、藏品与库存、预约与借用、科普与系统分组；当前项用森林绿背景 + 白字；单模块按查看权限显示，聚合导航在存在至少一个可访问子模块时显示（OR 规则见 7.2 与 8.3） | `web_1`、`web_2`、`web_9`、`web_10` 等 |
| Topbar | 显示页面标题/说明（`PageHeader`）、主要操作按钮、当前管理员姓名+角色徽标；账号菜单含“修改密码”和“退出登录”；无额外未确认功能 | 各原型头部 `header`；`web_17` 改密状态 |
| Breadcrumb | 可选放在 PageHeader 上方的浅色文本：侧边栏模块名 → 页面/详情/编辑；详情页带返回按钮（原型 `web_19`/`web_20`/`web_21`/`web_22` 有返回箭头） | 原型返回按钮；需求无强加嵌套面包屑层级 |
| PageHeader | 标题使用 `headline-md` Noto Sans SC 20px，说明使用 `body-sm`；右侧主操作位置固定 | 全部后台原型 |
| 内容容器 | 12 列表单/详情按 5/7 或 7/5 分区；列表页主容器 `rounded-lg`、`border-outline-variant`、`bg-surface-container-lowest`；页面 section 间距 24px | 原型 + `design_system.md` |

**路由懒加载**：`/dashboard`、内容编辑、RBAC、设置等使用 `React.lazy` + Suspense 骨架加载；图表、富文本等仅在实际页面引入，降低首次 bundle。不引入运行时 CDN Tailwind/Google Fonts/Material Symbols。

### 7.5 404、403、401 与未授权页面

| 场景 | 页面表现 | 行为 |
|---|---|---|
| 未携带/无效 `admin` Token，访问受保护路由 | 全局 redirected to `/login`；登录后回到源路径（仅 allow-list/相对路径） | 不渲染后台数据；不自动降级为不可认证的“只读后台” |
| 已登录访问无权限路由（权限码不满足） | 403 状态页/无权限面板：“当前账号无权访问该模块，请联系超级管理员”等，保留侧边栏和返回按钮 | 不发起该模块业务请求；若随后服务端返回 40301 也按同一状态呈现 |
| 已登录访问不存在的详情/记录 | 404 状态组件：资源不存在/已不可用，返回对应列表 | 40401 不从缓存继续展示旧数据；清空/重置该 Query 数据 |
| 路由本身不匹配 | `*` -> NotFoundPage | 提供“返回数据仪表盘”按钮 |
| 网络失败/5xx | ErrorState 替换内容区域，不显示假数据 | 提供重试按钮；保留登录状态（非401/40102） |

### 7.6 22 个页面对应页签、弹窗的落地策略

- 需要独立刷新、返回、直达的列表/详情/表单（例如 `/borrowings/:id`、`/specimens/:id/edit`、`/content/activities/:id/registrations`）作为独立路由。
- 审核、入库、调整、归还、取消、删除、重置密码、分配角色等属于当前对象的动作，用 shadcn/ui Dialog；弹窗内不自行重写完整列表状态；提交成功后刷新详情/列表 Query。
- 页签属于同一路由时可用 URL `?tab=...` 记录当前页签，避免用户刷新后丢上下文；页签显示和页签内数据请求按 7.2/8.3 的各自独立权限码判断；无权限页签不展示其数据请求。
- 只有确实需要独立 URL 的复杂表单才拆新路径；不为每个弹窗创建无意义独立路由。

---

## 八、RBAC 权限架构

### 8.1 固定角色和权限信息来源

- 后台五类固定角色：`super_admin` 超级管理员、`specimen_admin` 标本管理员、`reservation_admin` 预约管理员、`borrowing_admin` 借用管理员、`content_admin` 内容管理员。
- 权限码来自 `A-AUTH-03` `/api/v1/admin/auth/me` 的 `permissions`（登录 `A-AUTH-01` 也返回 `admin/roles/permissions` 作为初始态）；不自行用角色中文名拼权限。
- 权限码是 `<module>.<action>` 字符串，前端按后端返回做集合查找；权限项完整名称/模块由 `A-RBAC-11` 获取用于权限管理界面。
- 不把 `permissions` 当作长期手工维护静态表；其显示和计算以后端角色关系 `admin_user_roles`、`role_permission` 为准。

### 8.2 前端权限使用流程

```mermaid
flowchart TD
    L["管理员登录 A-AUTH-01"] --> OK{"成功？"}
    OK -->|"否 401/40103"| ERR["显示统一登录失败<br/>不提示账号是否存在"]
    OK -->|"是"| SAVE["按照最终确认的会话存储策略保存 Token（具体方式待确认）<br/>写入 admin/roles/permissions"]
    SAVE --> ME["启动或刷新调用 A-AUTH-03<br/>确认当前管理员/roles/permissions"]
    ME --> OK2{"200？"}
    OK2 -->|"是"| CTRL["每层使用同一权限判断"]
    OK2 -->|"40101"| LOGIN["清除会话与私有数据<br/>跳登录/提示过期"]
    OK2 -->|"40102"| DIS["清除会话并提示账号禁用"]
    CTRL --> MENU["侧栏菜单：按权限隐藏/禁用"]
    CTRL --> ROUTE["路由守卫：无权限 → 403"]
    CTRL --> BTN["操作入口：按钮/行操作隐藏或禁用<br/>并显示提示"]
    BTN --> API["但所有请求最终由 Laravel 校验权限码"]
```

### 8.3 菜单、路由、页签与按钮控制

**聚合路由与页签权限控制**：

1. 聚合父路由 `/content`、`/announcements`、`/users`、`/settings` 使用 **OR** 判断：只要拥有该页面任意一个子模块查看权限即可进入；不得把各子模块权限写成 `AND` 而导致只拥有单个子模块权限的管理员被拒。
2. 进入聚合页后，页签/区域分别按 7.2 表格中的真实查看权限独立显示和请求；没有对应权限的页签/区域不展示，即使 URL `?tab=` 指定无权页签也不能绕过。默认选当前账号可访问的第一个页签。
3. 每个数据请求只由对应模块发起且仍需对应接口权限；前端只做显示/交互限制，Laravel 后端对所有接口做最终权限码、账号状态、资源归属与超级管理员保护校验。
4. 侧边栏对聚合页面按“至少拥有一个可访问子模块（OR）”显示；单模块页面按对应查看权限显示。路由守卫、侧边栏、页签使用同一份路由/模块元数据与当前 `permissions`，不复制三套相冲突判断。

**菜单/导航与路由/页签映射（推荐前端路由守卫的权限码，不是角色负责）**：

| 页面/路由 | 路由/入口查看权限（OR/AND 明确） | 页签/区域或数据请求查看权限 | 主要写操作入口权限（操作按钮仍按实际接口权限码判断） |
|---|---|---|---|
| `/dashboard` | `dashboard.view` | 仪表盘查询 `dashboard.view`；分维度统计 `statistics.view` | 无写操作 |
| `/specimen-categories` | `specimen_category.view` | 分类列表/详情 `specimen_category.view`；图片上传 `media.upload`（A-MEDIA-01 另需该权限） | `specimen_category.create`、`specimen_category.update`、`specimen_category.delete` |
| `/specimens`、`/specimens/new`、`/specimens/:id/edit` | `specimen.view` | 标本列表/详情 `specimen.view`；图集管理对应请求另需 `specimen.image_manage`（A-SP-07/08/09） | `specimen.create`、`specimen.update`、`specimen.status`、`specimen.delete`、`specimen.image_manage` |
| `/inventory` | `inventory.view` | 库存列表/详情/流水/异常查询 `inventory.view` | `inventory.inbound`、`inventory.adjust`、`inventory.anomaly_process` |
| `/reservations`、`/reservations/:id` | `visit_reservation.view`；时段配置/闭馆日期入口分别用 `visit_slot.view`、`visit_closed_date.view` | 预约页签/详情 `visit_reservation.view`；配置入口区域分别用 `visit_slot.view`、`visit_closed_date.view` | `visit_reservation.review`、`visit_reservation.cancel`、`visit_reservation.arrival_check`；时段/闭馆各自权限 |
| `/borrowings`、`/borrowings/:id` | `borrowing.view` | 列表/详情/附件查看 `borrowing.view`（A-BRW-03） | `borrowing.review`、`borrowing.cancel`、`borrowing.lend`、`borrowing.return`；私有附件查看同样要求 `borrowing.view`（A-BRW-03 无单独新权限码） |
| `/content`（聚合） | **OR**：`activity.view`、`article.view`、`article_category.view` 任一 | 活动页签 `activity.view`；文章页签 `article.view`；文章分类入口 `article_category.view`；报名名单子路由/入口 `activity.registration_view` | 文章/分类写操作按 `article.*`/`article_category.*`；活动写操作按 `activity.*`；文章浏览收藏统计 `article.engagement` |
| `/content/articles/new`、`/content/articles/:id/edit`、`/content/activities/new`、`/content/activities/:id/edit`、`/content/activities/:id/registrations` | 对应子资源页：文章编辑 `article.view`（写 `article.create/update`）；活动编辑 `activity.view`（写 `activity.create/update`）；报名名单 `activity.registration_view` | 同左子资源页签/数据查看；页面主数据仍按对应接口权限 | 写操作权限按 API（如 `article.create/update/status/delete`、`activity.create/update/status/delete/review/cancel/attendance`） |
| `/announcements`（聚合） | **OR**：`announcement.view`、`banner.view` 任一 | 公告页签 `announcement.view`；轮播页签 `banner.view` | `announcement.create/update/status/delete`；`banner.create/update/status/sort/delete` |
| `/users`（聚合） | **OR**：`user.view`、`admin_user.view`、`role.view`、`operation_log.view` 任一 | 小程序用户页签 `user.view`；管理员页签 `admin_user.view`；角色管理入口 `role.view`（权限项列表 `permission.view`）；操作日志页签 `operation_log.view` | `user.status`；`admin_user.update/status/reset_password/assign_role`；`admin_user.create` 仅超管；`role.update_permission` 仅超管 |
| `/users/:id` | `user.view` | 用户详情 `A-USR-02`、业务档案 `A-USR-04` 均 `user.view` | `user.status` |
| `/rbac/roles` | `role.view`（权限项列表需 `permission.view`） | 固定角色详情/矩阵数据 `role.view`；权限项列表 `permission.view` | 分配成员 `admin_user.assign_role`；创建管理员 `admin_user.create` 仅 `super_admin` 实际角色；调整权限矩阵 `role.update_permission` 仅 `super_admin` 实际角色 |
| `/settings`（聚合） | **OR**：`system_setting.view`、`visit_slot.view`、`visit_closed_date.view` 任一 | 系统配置区域 `system_setting.view`（`A-CFG-01/02`）；参观时段区域 `visit_slot.view`（`A-VIS-07/08/09/10`）；特殊闭馆日期区域 `visit_closed_date.view`（`A-VIS-11/12/13`） | `system_setting.update`、`visit_slot.create/update/status`、`visit_closed_date.create/delete` |
| 通知查询/统计 | 无独立原型主页面；若后续在管理员/系统辅助入口展示，仅在有 `notification.view`/`notification.stats` 时显示（如有） | 通知列表/详情 `notification.view`；统计 `notification.stats` | 无写操作（不提供群发、已读重置）；不在本轮自行新增业务页面 |

> 路由元数据只做“进入页面所需的查看权限”提示；聚合父路由采用 OR，子页签/区域和导航采用各自查看权限（同一规则见 7.2）；若实现中某模块没有独立权限码，路由可仅要求对应父级权限；所有按钮/数据请求始终单独判断实际返回的权限码，后端为最终判定方。没有权限的子页签/数据请求不应凭前端静态映射放行。

### 8.4 超级管理员保护的 UI 行为

- `super_admin` 角色的权限矩阵页面**只读全选、不可取消勾选、不可保存修改**；展示 `A-RBAC-09` 返回的全部权限/锁定状态。
- “新增管理员”“角色权限矩阵保存/调整其他角色权限”入口只有当前账号实际拥有 `super_admin` 角色（`auth.roles` 中包含 `code=super_admin`，并待 `A-AUTH-03` 服务端确认状态有效）才显示/允许；不仅依赖 `admin_user.create` 或 `role.update_permission` 权限码，即使后端意外下发了这些码，非 super_admin 也不能进入这些超级管理员保护操作。
- 管理员管理中的停用、分配角色、编辑角色权限矩阵等若涉及移除/停用最后一名有效超级管理员，前端正常提交由服务端锁定校验；收到 `40909` 时用 Dialog/Toast 展示后端具体消息并刷新管理员/角色数据，不用前端本地计数替代最终保护。
- 角色管理页面只展示固定五角色列表；不出现“新增系统角色”“删除角色”按钮/可执行入口；不要从角色类型定义中硬编码超级管理员以外的全部权限集。

### 8.5 无权限与权限变化

1. 路由守卫在进入前按权限码判断：聚合父路由执行 OR 判断（拥有任一子模块查看权限即可进入）；具体子页签/区域/子路由按对应查看权限判断；不满足时导航至无权限状态（可在当前页显示 403 面板，或 `/403` 非独立业务状态），不向无权限的目标接口发请求。
2. 任何页面/按钮请求若收到 `40301`（无操作权限）或 `40303`（超级管理员核心配置越权），展示服务端消息（没有就统一无权限文案），不让 React 崩溃，不隐去业务记录。
3. 权限变更（如其他管理员调整本账号角色、停用账号、撤销 Token）后：下一次 `A-AUTH-03` 或受保护 API 返回反映最新状态。前端在应用重新聚焦/重新进入页面时可刷新 `A-AUTH-03`；不自行假设实时推送。
4. 超级管理员在角色/分配页面提交成功后，后端会失效权限缓存；对应角色管理员在新的 `A-AUTH-03` 或受保护请求响应后刷新权限，当前页面占位依据当前有效权限决定。
5. 退出登录后清理：`admin` Token、当前管理员对象、`roles`、`permissions`、所有用户私有 Query 缓存（移除或整个 QueryClient 清理）、弹窗/上传任务临时状态、未完成业务请求；调用路由跳转到 `/login` 并替换 history，阻止后退看到缓存的受限数据。

---

## 九、登录认证与 Token 管理

### 9.1 登录流程

管理员账号登录仅使用 `A-AUTH-01` `POST /api/v1/admin/auth/login`，Body 必填 `username`（1～64）与 `password`（8～100）；不调用微信登录、不调用小程序个人资料接口、不使用 `mini_user` Token。

```mermaid
sequenceDiagram
    actor A as 管理员
    participant P as LoginPage
    participant S as Auth Store/API
    participant B as Laravel /api/v1/admin/auth/*
    A->>P: 输入管理员账号 + 密码并提交
    P->>S: 客户端字段校验；调用 A-AUTH-01
    S->>B: POST /admin/auth/login
    alt 200 成功
        B-->>S: token, token_type, expires_at, admin, roles, permissions
        S->>S: 保存 admin Token 与初始会话（按确认的存储策略）
        S-->>P: 登录成功
        P->>B: /auth/me（确认当前管理员/最新权限）
        P->>P: 清理旧用户查询缓存，跳转来源/仪表盘
    else 401/40103
        B-->>S: 统一错误账号或密码错误
        S-->>P: 表单/页面显示统一错误，不暴露账号是否存在/禁用
    else 42901
        B-->>S: 请求频繁
        S-->>P: 提示稍后再试，不循环重试
    else 网络/超时/5xx
        B-->>S: 无明确登录结果
        S-->>P: 提示网络/服务异常，允许用户再次提交
    end
```

- 首次登录返回 `must_change_password=true` 时，**前端路由守卫强拦截其他后台路由**，仅允许停留在强制改密弹窗/页面调用 `A-AUTH-04` 修改本人密码或调用 `A-AUTH-02` 退出登录；改密成功后刷新 `/auth/me` 状态并放行后台页面（已于 2026-12-19 收口定稿）。
- 登录错误统一展示服务端文案“账号或密码错误”，不实现“忘记密码”入口；由超级管理员通过 `A-RBAC-06` 重置他人初始密码并要求首次改密。
- 登录流程图中“保存 admin Token”按 9.2 节定稿策略执行：**勾选“保持登录状态”时存 `localStorage`，未勾选时存 `sessionStorage`**，不引入 Refresh Token。

### 9.2 Token 保存策略

- Token 来源：登录响应 `token` 与 `token_type`，使用 `Authorization: Bearer <token>`；`expires_at` 仅作提示信息显示，不作为前端自行判定有效性的唯一依据；服务端返回 40101 才确认失效。
- Token 存储策略（2026-12-19 开发前总审查定稿）：与登录页 `web_7`「保持登录状态」复选框语义对齐——**勾选时持久化至 `localStorage`，未勾选时仅存当前标签页 `sessionStorage`**；页面初始化或刷新后必须通过 `A-AUTH-03` 向服务端核验会话有效性，登出或收到 `40101`/`40102` 时同步清空两处存储与 Query 缓存。同时须严格配合 CSP 与受限安全 HTML 渲染防止 XSS 读取。
- 当前 API 未定义 Refresh Token（也未定义 HttpOnly Cookie/CSRF 登录机制）；不得设计或假设存在 Refresh Token 自动刷新、自动重试换 Token，不得自行假设后端提供相应支持。
- 不允许把数据库密码、普通用户 Token、Refresh Token 或凭据写入持久化存储；不把 Token 放 URL、Query、页面可见文本、控制台日志、错误详情或 `data-*`。Token 在浏览器可被 JavaScript 读取的存储方式不宣称为 XSS 防护措施。
- 本地只保存最小当前管理员 `admin` 摘要与 `roles/permissions` 缓存；展示敏感字段时遵循接口掩码，不自行请求全量敏感信息。

### 9.3 Axios 请求拦截

```mermaid
flowchart LR
    REQ["业务 API 调用<br/>api/*.ts"] --> INST["Axios instance<br/>baseURL + timeout"]
    INST --> INT["request interceptor"]
    INT --> AUTH{"请求是否属于无需 Token？"}
    AUTH -->|"仅 A-AUTH-01 登录"| NO["不附加 Token"]
    AUTH -->|"其余管理层请求"| TOK{"会话中存在已保存的 admin Token？<br/>（按确认的存储策略读取）"}
    TOK -->|"有"| H["Authorization: Bearer token<br/>X-Requested-With / JSON"]
    TOK -->|"无（未登录/已清除）"| STOP["不发起需 auth 请求<br/>跳登录"]
    H --> SRV["Laravel API"]
```

- 唯一实例 Base URL 来自环境配置（如 `VITE_API_BASE_URL=https://.../api/v1`），不得在组件里硬编码服务器地址；凭据模式、跨域 Cookie、是否携带 Content-Type JSON 由 Axios 实例统一配置。
- 请求默认使用 `Accept: application/json`；JSON 写请求由统一配置设置 `Content-Type: application/json`，文件上传由 Axios 自动生成 multipart boundary，不手动覆盖错误 boundary（若确认 `multipart/form-data`）。
- Token 注入仅对 `/api/v1/admin/*` 请求有效；`A-AUTH-01` 不带旧 Token；Token 不在 URL。
- 请求超时可配置（如 15～30 秒；具体数值待确认），上传/下载使用独立超时；Axios 取消请求时由调用方 `AbortController`/取消信号释放，不在页面卸载后 setState。

### 9.4 响应拦截与 401/403 处理

统一后端响应：`{code, message, data, request_id}`；HTTP 200 且 `code=200` 成功返回 `data`（是否保留 `request_id` 给调用方可由 API 层返回封装）；失败由业务错误归一化。

| 条件 | 认证/权限层行为 | 页面/用户反馈 |
|---|---|---|
| HTTP 401 / `40101` 未携带/格式错误/无效/过期/已撤销 Token | 视为当前会话失效：同步清除已保存的 Token、当前管理员/roles/permissions 及 QueryClient 用户私有缓存；跳登录并记录内部 `redirect`；不自动重新发出原请求、不降级为游客 | 登录页或 Toast 提示“登录已过期，请重新登录”；若当前操作是写请求，提示未确认结果，不能声称已提交成功 |
| HTTP 401 / `40102` 管理员账号被禁用 | 清理会话同上；提示“账号已禁用/请联系超级管理员”，不跳回受保护页面 | 登录页状态提示；不自动重试原请求 |
| HTTP 403 / `40301` 无权限 | 不清理登录态；不重复重放；不对原页面无限重试 | 显示服务端业务消息/403 面板或 Toast；关键入口触发时可关闭弹窗并刷新权限或重新获取 `/auth/me` |
| HTTP 403 / `40303` 超级管理员保护拒绝 | 不视作 Token 失效 | Dialog/Toast 明确显示“仅超级管理员可执行/超级管理员矩阵只读”，不提示可重试绕过 |
| HTTP 409 | 不当作通用系统错误吞掉；交业务层处理 | 使用 Dialog 或 Toast 展示具体冲突原因，并刷新对应详情/列表/库存/角色等 |
| HTTP 422 | 参数/业务字段校验错误 | 有 `data.errors` 的显示在字段附近；无字段映射的业务消息以 Dialog/Toast 说明；不隐去对象上下文 |
| HTTP 429 | 不自动重试 | 页面提示请求过于频繁，按服务端消息稍后再试 |
| HTTP 5xx/503 | 不自动重放写请求；读取可按用户操作重试 | 错误状态/Toast + request_id；50301 显示系统配置初始化异常，不使用假默认配置 |
| 网络/超时/取消 | `AbortError` 不弹出用户错误；网络/超时保持表单现场 | 网络异常可重试读请求；写请求显示“结果未确认，请先刷新/核对”，不得宣称失败可随意重试 |

**防并发重复退出/跳转**：在 Auth Store 中实现单例 `sessionExitPromise`/`isHandlingExpired` 状态。多个并发请求同时返回 401 时，仅第一个请求触发清 Token、清缓存、跳 `/login`、弹提示；后续 401 只返回归一化错误，不重复清理/导航/Toast。清理后对仍处于 pending 的请求由统一取消/忽略机制不再触发第二次跳转；用户若已有登录页激活则只保留一个提示。登录成功时重置该状态。

**登录过期返回源路径**：保存当前 pathname+search（只允许同源内部后台路径），跳 `/login?redirect=...`；重新登录成功校验该路径是受保护白名单/内部路径（外链/不安全协议丢弃），无权限则按 403 呈现，不跳回原页面强行缓存旧数据。主页等根路径回 `/dashboard`。

### 9.5 启动/刷新恢复登录态

```mermaid
flowchart TD
    START["Web 刷新/首次加载"] --> TOK{"按最终确认的存储策略<br/>能否读到已保存的 admin Token？"}
    TOK -->|"否（纯内存或未存/无 Token）"| GUEST["authStatus = anonymous<br/>显示 /login 或保护路由跳登录"]
    TOK -->|"是（如 sessionStorage 刷新后仍有）"| REST["authStatus = restoring<br/>等待鉴权恢复结果"]
    REST --> ME["调用 A-AUTH-03 /admin/auth/me"]
    ME --> OK{"结果"}
    OK -->|"200"| LOGIN["更新 admin/roles/permissions<br/>authStatus = authenticated"]
    OK -->|"40101"| EXP["清 Token、角色权限与私有缓存<br/>authStatus = expired → 登录页"]
    OK -->|"40102"| DIS["清会话 → 提示账号禁用 → 登录页"]
    OK -->|"网络/超时/5xx"| UNK["保留 Token 并标 authStatus = unknown<br/>不谎称未登录/不展示旧权限作为有效"]
    UNK --> RETRY["页面显示网络异常 + 用户手动重试"]
```

- 刷新后不直接信任本地 `expires_at` 或本地角色对象；以 `/api/v1/admin/auth/me` 服务端结果为准。刷新后是否能读到 Token 取决于最终确认的存储策略：**纯内存存储无可恢复 Token，只会回落 anonymous 并显示登录页；只有选定可在页面刷新后保留的方式（如 `sessionStorage`）时才读取并进入 `restoring` 调用 `A-AUTH-03`**。当前不得把任一存储方式写成已确认方案，也不得将 `sessionStorage`/`localStorage` 说成防 XSS 的安全存储。
- 在 `authStatus=restoring` 阶段，不并发发出依赖权限的页面列表请求；路由显示骨架/等待守卫；网络失败保留当前已读到的 Token 并提示手动重试，不擅自清 Token、不降级游客、不重复跳转登录。
- 当前会话关联当前 `admin.id`；如 Token 或账号切换，先清除上一管理员用户私有 Query/弹窗/表单上传临时数据。

### 9.6 退出登录

1. 管理员点击账号菜单“退出登录”，打开确认提示（避免误点）；确认后禁用重复点击。
2. 调用 `A-AUTH-02` `POST /api/v1/admin/auth/logout`；成功 `logged_out=true` 后清空 Token、admin/roles/permissions、QueryClient 所有业务缓存、页面弹窗/上传状态，导航到 `/login`（replace）。
3. 若退出请求返回 40101，视为 Token 已失效，仍按本地清理流程退出；若为非认证网络异常，提示退出未确认并允许重试，不宣称已退出成功；不得让用户返回已退出的后台继续查看缓存。
4. 不自动发送启动时刷新 Token 或 Refresh Token 请求；本项目现有 API 未定义 Refresh Token，不设计或假设 Refresh Token 刷新机制。

---

## 十、API 请求与数据访问架构

### 10.1 请求调用链

```mermaid
flowchart TD
    U["用户触发<br/>查询/提交/上传/下载"] --> P["页面组件 / modules 业务 Hook"]
    P --> A["src/api/模块.ts<br/>参数与路径组装"]
    A --> H["src/api/http.ts<br/>Axios 实例/拦截器"]
    H --> S["Laravel /api/v1/admin/..."]
    S --> R["统一响应 code/message/data/request_id"]
    R --> E{"请求结果"}
    E -->|"200 + code=200"| D["解包 data<br/>返回给 TanStack Query / mutation"]
    E -->|"401/403/409/422/5xx"| N["ApiError 归一化<br/>request_id/业务码/字段错误"]
    D --> UI["页面渲染/表单更新/Query 失效"]
    N --> UI2["字段错误/Toast/Dialog/403/重试状态"]
```

职责边界：

- **`src/api/*`** 只描述 URL、HTTP 方法、查询/请求体、响应数据形状和必要的幂等键；不弹出 UI、不做导航。
- **`src/modules/*`** 将 API 函数组合为带 QueryKey、查询参数归一化、mutation 成功后 `invalidateQueries`、表单 schema 等的业务 Hook；不复制后端权限和状态机。
- **页面/组件** 使用业务 Hook 渲染；不从视觉组件里直接 `axios.get`。

### 10.2 后台 API 模块组织（实际 107 个）

| API 文件 | 对应接口组 | 数量 | 主要页面/用途 | 关键调用约束 |
|---|---|---:|---|---|
| `auth.ts` | `A-AUTH-01`～`04` 管理员登录、退出、当前信息、改密 | 4 | `/login`、AppShell、修改登录密码 Dialog | `A-AUTH-01` 无需 Token；`A-AUTH-02/03/04` 需 `admin` Token；`A-AUTH-04` 三字段完整提交，改密成功保留当前 Token、撤销其他 Token |
| `administrators.ts` | `A-RBAC-01`～`07` 管理员列表/详情/创建/修改/启停/重置密码/分配角色 | 7 | `/users?tab=admins`、管理员管理 Dialogs | `A-RBAC-03` 仅实际 `super_admin`；`A-RBAC-05/07` 保护最后有效超级管理员；重置密码不回显明文；角色分配为完整替换 |
| `roles.ts` | `A-RBAC-08`～`10` 角色列表/详情/权限调整 | 3 | `/rbac/roles`、用户与权限页签 | `A-RBAC-08/09` 只读；`A-RBAC-10` 仅 super_admin 且不能改 super_admin 权限；权限调整完整替换 `permission_ids` |
| `permissions.ts` | `A-RBAC-11` 权限项列表 | 1 | `/rbac/roles` 权限矩阵列/分组 | 只读；权限项按 `module`、`permission_type` 提供列/行展示，不在前端造新权限码 |
| `users.ts` | `A-USR-01`～`04` 用户列表/详情/启停/业务档案 | 4 | `/users`、`/users/:id` | `A-USR-04` 的 `type` 必须为 `reservation|borrowing|activity_registration`，状态筛选遵循对应枚举 |
| `specimen-categories.ts` | `A-SCAT-01`～`05` 分类列表/详情/新增/修改/删除 | 5 | `/specimen-categories` | 图片字段先经 `A-MEDIA-01`，提交 `image_path`；有引用时删除由 `40901` 拒绝；启用/禁用可走 `A-SCAT-04` 的 `is_enabled` |
| `specimens.ts` | `A-SP-01`～`09` 标本列表/详情/新增/修改/上下架/删除/图片上传/排序/删除 | 9 | `/specimens`、`/specimens/new`、`/specimens/:id/edit` | 档案编辑不得提交库存四计数/`display_status`；状态走 `A-SP-05`、库存走库存接口、图片走 `A-SP-07/08/09`，编号创建后不可编辑 |
| `inventory.ts` | `A-INV-01`～`09` 库存列表/详情/入库/调整/流水/异常列表/异常详情/修复/报废 | 9 | `/inventory`、入库/调整/异常 Dialog | `A-INV-03/04/08/09` 使用 `Idempotency-Key`；数量方向和异常状态只展示服务端结果；库存四计数与流水不可前端直接覆盖 |
| `reservations.ts` | `A-VIS-01`～`06` 预约列表/详情/通过/拒绝/取消/人工到馆 | 6 | `/reservations`、`/reservations/:id`、审核/到馆 Dialog | 审核仅 `pending_review`；到馆仅 `approved` 且 attended 实际人数 1..party_size、no_show 为 0；不接受团体类型/二维码签到未定义字段 |
| `visit-settings.ts` | `A-VIS-07`～`13` 时段列表/新增/修改/启停、闭馆日期列表/新增/删除 | 7 | `/settings` 或 `/reservations` 配置入口 | 时段容量修改不得低于受影响未来日期有效占用，冲突 `40910`；闭馆日期与有效预约冲突 `40911`；时段无删除接口，启停走 `A-VIS-10` |
| `borrowings.ts` | `A-BRW-01`～`08` 申请列表/详情/附件/审核/拒绝/取消/实际借出/归还验收 | 8 | `/borrowings`、`/borrowings/:id`、审批/借出/归还 Dialog | 私附件只 `A-BRW-03` 获取；审核通过→待借出；借出/归还分别 `A-BRW-07/08` 并有幂等键；归还数量/说明必填冲突走 `42207/40906` |
| `articles.ts` | `A-ART-01`～`11` 文章分类/文章/状态/删除/浏览收藏数据 | 11 | `/content` 文章页签、文章编辑、文章分类弹窗 | 文章编辑普通字段与状态分离：`A-ART-08` 不提交状态/发布时间；发布下架走 `A-ART-09`；内容/封面按 API 字段，关联标本无 API |
| `activities.ts` | `A-ACT-01`～`11` 活动列表/详情/新增/修改/发布下架/删除/报名名单/审核/拒绝/取消/实际参加或爽约 | 11 | `/content` 活动页签/活动编辑、`/content/activities/:id/registrations` | 编辑与发布状态分离；已占用人数与报名统计由 `A-ACT-01/02/07` 返回；容量不得低于占用，冲突 `40908`；到场仅已通过且活动结束后 |
| `announcements.ts` | `A-ANN-01`～`06` 公告列表/详情/新增/修改/发布撤回草稿/删除 | 6 | `/announcements` 公告页签 | 普通编辑不提交 `status/published_at`，状态走 `A-ANN-05`；公告分类为 API 固定五类枚举 |
| `banners.ts` | `A-BAN-01`～`06` 轮播列表/新增/修改/启停/排序/删除 | 6 | `/announcements` 轮播页签 | `A-BAN-03` 不提交启停；`A-BAN-05` 完整覆盖未删除轮播排序；目标类型以 API 为准（当前支持 `none` 及公告/活动/文章/标本四类目标，不造预约/外链等未定义类型） |
| `notifications.ts` | `A-NOT-01`～`03` 后台通知列表/详情/统计查询 | 3 | 通知只读查询入口（无独立后台原型页面，需确认落点） | 只读，不提供发送/群发/批量已读接口 |
| `operation-logs.ts` | `A-LOG-01`～`02` 操作日志列表/详情 | 2 | `/users?tab=logs` | 只读，不可编辑删除；按筛选条件分页；详情展示变更快照，不展示密码/敏感数据 |
| `settings.ts` | `A-CFG-01`～`02` 查询/修改系统设置 | 2 | `/settings` | `PUT` 完整替换场馆配置字段；`reminder_advance_hours` 为部署环境只读，不提交修改；`system_settings.id=1` 缺失/异常 `50301` |
| `media.ts` | `A-MEDIA-01` 公共业务图片上传 | 1 | 分类、文章、活动、轮播图片上传 | `usage` 枚举 `specimen_category|article_cover|activity_cover|banner`；单文件 JPEG/PNG/WebP ≤10MB；返回 `image_path` 写入业务字段；不得用于私有借用证明 |
| **合计** | | **107** | | 与第四阶段 107 个后台接口一致，不含 51 个普通用户端接口 |

> 计数核对：`A-AUTH` 4 + `A-RBAC` 11 + `A-USR` 4 + `A-SCAT` 5 + `A-SP` 9 + `A-INV` 9 + `A-VIS` 13 + `A-BRW` 8 + `A-ART` 11 + `A-ACT` 11 + `A-ANN` 6 + `A-BAN` 6 + `A-CFG` 2 + `A-NOT` 3 + `A-LOG` 2 + `A-STAT` 2（归 `dashboard.ts`/`statistics.ts`）+ `A-MEDIA` 1 = **107**。`A-STAT-01`（仪表盘）与 `A-STAT-02`（分维度统计）在 API 文件组织上归 `dashboard.ts`（或 `statistics.ts`）并从属于管理统计模块，不与模块表重复计数。

补充模块文件：`dashboard.ts` 承载 `A-STAT-01` `GET /admin/dashboard`，`statistics.ts` 可承载 `A-STAT-02` `GET /admin/statistics`（`domain` 必填 `specimens|reservations|borrowings|activities|users|content`、`date_from/date_to`、`group_by` 白名单）；图表展示按接口 `metrics/series` 渲染，不在前端重算 `borrow_quantity`（默认取 `actual_lent_quantity`）。

### 10.3 统一响应、分页和查询参数

- **成功结构**：`{ code: 200, message, data, request_id }`。API 层统一校验 `code===200`，将 `data` 返回业务层；对 `request_id` 保留用于错误/日志关联。
- **失败结构**：`{ code, message, data, request_id }`；若 `data.errors` 存在则是字段校验错误对象（`Record<field, string[]>`）；`request_id` 一直保留。
- **分页响应**：所有列表是 `data.items` + `data.pagination`，其中 `pagination` 含 `page`、`page_size`、`total`、`total_pages`、`has_more`；前端不自定义另一套分页结构。
- **分页请求**：`page` 默认 1，`page_size` 默认 20、最大 100；页码越界由服务端返回空 `items` 与正确分页信息（或按实际 API 响应），页面不自行清理 `pagination` 结构。
- **日期参数**：各接口不同字段名为准（如 `date_from/date_to`、`visit_date_from/visit_date_to`、`registered_at` 等）；前端将日期选择值按接口规范传 `YYYY-MM-DD`，时间戳使用带 `+08:00` ISO 8601；不把本地时区无偏移字符串直接发后端。
- **排序/筛选**：只提交接口白名单里的 `sort_by`/`sort_order`/状态枚举/ID 等；不发送未在白名单的字段；状态集合用逗号分隔且不超过服务端限制。

### 10.4 拦截器与错误归一化

`src/api/http.ts` 建议对外返回以下统一错误对象（示意类型，不是业务代码）：

- `Status`: `401 | 403 | 404 | 409 | 422 | 429 | 5xx`
- `BusinessCode`: 数字业务码（如 `40101`, `40303`, `40901`, `40909`, `42201/42203/42207`, `50001`, `50301`）
- `Message`: 后端消息（面向用户）
- `Data`: `data.errors`（字段错误）及其他结构化业务数据（如冲突数据）
- `RequestId`: `request_id`
- `Kind`: `unauthorized | forbidden | not_found | conflict | validation | server | network | timeout | cancelled | unknown`

处理顺序：网络/取消 -> HTTP 状态 -> JSON 结构 -> `code` 业务码 -> 字段错误与消息；不让 Axios 原始异常直接进入页面。若 HTTP 200 但 `code!==200` 仍按失败处理；非 JSON/结构非法按协议错误并保留可用 `request_id`。

### 10.5 文件上传、下载与特殊请求

- **JSON 请求**：统一通过 Axios `data` 对象；不手拼查询 JSON。
- **文件上传**：
  - 图片上传 `A-MEDIA-01`、`A-SP-07`：`FormData` 按接口字段（`A-MEDIA-01` 为 `file` + `usage`；`A-SP-07` 为 `images[]`，1～10 个/请求），显式给 Axios `onUploadProgress` 显示每个上传批次的进度；
  - 一次上传多个标本图时按接口一次 `images[]` 或单文件循环调用均可，但必须对齐接口限制；一次失败不谎报另一部分成功；
  - 上传请求不自动重试；网络/超时后需要用户确认（没有幂等接口保证，不能自动重复调用产生重复文件）；成功后用返回 `image_path`/图片列表刷新。
- **下载/私有附件**：体现 `responseType: 'blob'` 或临时可用下载 URL；`A-BRW-03` 返回的 `download_url` 是短期签名地址（有效期 10 分钟），不要拼接公开 URL，不缓存到 localStorage/日志；具体 PDF/图片访问方式见第 14 章。
- **超时/取消**：可在请求配置中设置 timeout 并通过 AbortSignal 取消；Query 取消的请求由 TanStack Query 管理，页面卸载后忽略迟到结果；不把 `AbortError` 显示成业务错误。
- **幂等键**：`A-INV-03`、`A-INV-04`、`A-INV-08`、`A-INV-09`、`A-BRW-07`、`A-BRW-08` 使用请求头 `Idempotency-Key`；每次用户动作意图生成新键，同一意图网络超时后用户主动重试复用同键同请求体；表单字段/操作对象变化时产生新键；不能给不支持幂等的接口伪造幂等保证。
- **详情/列表刷新**：API 层只返回数据；是否失效缓存、重置页码或刷新详情由 Query Hook 和 mutation 决定，不在 Axios 拦截器里改变业务列表。

### 10.6 API 类型定义策略

- 以第四阶段 API 字段 `snake_case` 作为 JSON 契约；`src/types` 可统一维护请求/响应 `DTO` 与状态联合类型，但不在前端把 `status` 改为其它名称后忘映射；展示层可用小适配函数。
- `ApiList<T>` 统一为 `{ items: T[]; pagination: PaginationMeta }`；`ApiError` 统一结构与字段校验错误类型。
- TypeScript 采用时可从手写类型开始，Zod schema 仅用于必要的运行时解析/校验；不建议本科项目用重型自动代码生成器维持巨大生成链。接口变化时先改 `src/api` 适配和 `src/types`，再改 Hook/组件；不直接改后端契约。
- 各枚举（预约、借用、活动报名、异常、内容发布等）以 API 文档为唯一来源，页面显示优先使用接口 `*_label`，无 label 的局部标签只做纯展示映射，不替代服务端业务判断。

---

## 十一、状态管理架构

### 11.1 状态分类

| 状态类别 | 例子 | 归属/工具（建议） | 生命周期与说明 |
|---|---|---|---|
| 服务端数据状态 | 标本列表/详情、库存四计数、预约/借用列表/详情、文章/活动/公告/轮播、管理员/角色/权限项、操作日志、通知统计、系统设置 | TanStack Query（推荐待确认） | 以 QueryKey 缓存和 `staleTime`/失效控制；不是长期前端业务事实；写成功后失效/重设对应 Query |
| 全局客户端状态 | 当前管理员摘要、`roles`/`permissions`、认证状态、是否正恢复、全局 Toast/顶层确认 | 轻量 Auth Store（React Context + reducer/可观察 store）+ 全局 UI | 只放跨页面状态；权限/管理员以服务端 `/auth/me` 为准 |
| 路由/URL 状态 | 页签、分页、筛选、排序、关键词、当前模块 | React Router `useSearchParams` 或页面本地 state，按业务决定是否写 URL | 刷新/返回可恢复；列表筛选变化重置到 page 1 |
| 页面局部状态 | 表单草稿、Dialog 开关、行选中、表格展开、当前选中的角色/活动、上传队列 | React `useState`/`useReducer` 在页面/弹窗；表单字段由 RHF（待确认）管理 | 关闭弹窗/离开页面清空或由明确缓存保留 |
| 表单临时状态 | 输入值、字段错误、dirty/touched、提交中、文件选择 | React Hook Form + Zod resolver（均为推荐待确认） | 不写 localStorage（除明确的深色/偏好设置）；提交成功/关闭时重置 |

### 11.2 为什么不需要 Redux/Zustand/MobX

- 本项目后台的核心数据几乎全来自服务端，TanStack Query 已覆盖缓存、加载、错误、分页、失效和重试；剩余全局状态只有当前管理员/权限与会话状态，预计复杂度小于一个 reducer。
- 页面局部状态放页面内，组件通过 props/回调传递；不为“统一”把所有弹窗开关、表格数据搬进全局 store。
- 如果最终未确认 TanStack Query，可采用轻量自定义 `useApiQuery`（含 `AbortController`/query key 失效约定）+ Context；如果团队已熟悉 Zustand 也可作为 Auth Store 容器替代，但不应同时引入多个状态库。
- 明确不建议引入 Redux Toolkit、MobX、Pinia 或使用服务端数据放入全局 store 的惯例；复杂度对本科项目无收益。

### 11.3 各业务数据处理

| 场景 | 数据归属与刷新策略 |
|---|---|
| 列表分页与筛选 | QueryKey 包含模块、已提交筛选、排序、page、page_size；筛选输入用本地草稿，点击查询/筛选变更时更新 URL/QueryKey；分页切换保持筛选条件；返回详情时保留列表 lastQuery 或通过 URL 恢复 |
| 详情数据 | 列表卡/行仅带 ID 跳转；详情用独立 QueryKey `['module','detail',id]` 请求 `GET detail`，不用列表缓存伪装完整详情（列表缺字段）；更新/审核成功后 invalidate 该详情和列表，必要时短重取（等待最新） |
| 新增/编辑 | 新建表单初始值来自 API 约束而非假数据；编辑时请求详情再填充表单；提交成功 `invalidateQueries` 列表/详情并给出成功 Toast；创建/修改响应不足以生成完整展示时重新拉详情 |
| 删除/作废/状态变更 | 成功后失效该实体详情+列表+关联计数/仪表盘 Query；按实际响应 patch 或 refetch；删除确认前先关闭前一次错误；失败保留 Dialog 并展示服务端业务错误 |
| 角色/管理员/权限变更 | 管理员创建/改角色/停用后 invalidate 管理员、角色、当前管理员、各模块权限视图；影响当前登录管理员本身时重新调用 `/auth/me`；退出或跨账号时重置整个 QueryClient |
| 仪表盘/统计 | 以 `date_from/date_to` 为 QueryKey，点击刷新可调用 `refetch`；聚合约 30～60s 缓存由后端控制，前端不作实时承诺；涉及新业务写操作后按业务关联适度失效 |
| 弹窗开关 | 组件本地 `useState` 或轻量 `useDialogState`；减少为每个弹窗建立全局 store；页面卸载自动丢弃 |
| 表单临时数据 | RHF 本地状态；不持久化敏感密码；页面刷新会丢的编辑草稿是否符合项目预期可在实现时决定，不在本次强加 localStorage 草稿 |

### 11.4 QueryKey 与失效原则

```text
['auth','me']
['dashboard', dateRange]
['stats', domain, dateRange, groupBy]
['specimens', listFilters, page, pageSize]
['specimens', 'detail', id]
['inventory', listFilters, page]
['inventory', 'logs', logFilters, page]
['inventory', 'anomalies', filters, page]
['reservations', listFilters, page]
['reservations', 'detail', id]
['visit-settings', 'slots', filters, page]
['visit-settings', 'closed-dates', filters, page]
['borrowings', listFilters, page]
['borrowings', 'detail', id]
['articles', listFilters, page]
['activities', listFilters, page]
['activities', id, 'registrations', filters, page]
['announcements', listFilters, page]
['banners', filters, page]
['users', listFilters, page]
['users', id, 'records', type, status, page]
['rbac', 'admins', listFilters, page]
['rbac', 'roles']
['rbac', 'roleDetail', id]
['rbac', 'permissions', filters]
['logs', listFilters, page]
['settings']
```

- QueryKey 小数组按模块前缀；mutation 成功后用前缀失效相关列表/详情/仪表盘，不全局清空所有 Query 来省心（除登出/换账号）。
- 默认 `staleTime` 对列表和详情可设 0～30s（按最终确认工具配置）；关键业务提交后强制 invalidate/refetch；不要让用户长期看到过期库存/审核状态。
- 后端缓存（30～60s 统计、公共列表）由 Laravel 控制；前端不应假定按钮点击后全站立即同步，写后需读最新详情。

---

## 十二、公共组件与业务组件架构

### 12.1 三层组件分类

| 分类 | 目录 | 定位 | 例子 | 不能做什么 |
|---|---|---|---|---|
| shadcn/ui 基础 UI | `src/components/ui/` | 由 shadcn/ui 提供的无业务原语，只在业务样式/Token 上二次配置 | Button、Input、Textarea、Select、Checkbox、Radio、Dialog、AlertDialog、Sheet、Tabs、Table、DropdownMenu、Tooltip、Toast/Sonner、Card、Badge、Label、Form、Progress | 不直接发业务 API；不写“标本审核”等业务语义 |
| 项目通用组件 | `src/components/common/` | 跨模块复用的后台壳和通用交互封装 | AppShell、Sidebar、Topbar、PageHeader、Breadcrumb、DataTable、Pagination、FilterBar、SearchInput、StatusBadge、ConfirmDialog、EmptyState、LoadingState、ErrorState、PermissionGate、FormField、DateRangeFilter、ImageUploader、PrivateFileViewer | 不把各模块特有业务规则藏进通用组件；不把 22 页面强行抽象成一个万能页面 |
| 业务模块组件 | `src/components/business/`（或模块内 components） | 只服务某一业务域的复杂交互/展示 | SpecimenImageGallery、SpecimenShelfControls、InventoryAdjustDialog、InventoryInboundDialog、AnomalyProcessingDialog、ReservationReviewDialog、ArrivalCheckDialog、BorrowReviewDialog、BorrowLendDialog、BorrowReturnDialog、BorrowProofViewer、ActivityRegistrationTable、ArticleEditorFields、ActivityEditorFields、AnnouncementFormDialog、BannerFormDialog、RolePermissionMatrix、AdminAssignRoleDialog、OperationLogDetailDialog、UserRecordTabs | 不把页面级跨模块状态隐藏其中；不在模块组件里发明 API |

### 12.2 关键公共组件接口约定

| 组件 | 主要 props/职责 | 说明 |
|---|---|---|
| `AppShell` | `children`、`navGroups`；组合 Sidebar/Topbar/Outlet；登录与错误页不用 | 桌面固定侧边 + 主工作区；受保护路由使用 |
| `Sidebar` | 当前路由、权限判断结果、折叠状态；按组渲染菜单、当前项高亮、badge 可选 | 不从 permissions 硬推断业务；无权限项目不渲染或置为不可用 |
| `Topbar/PageHeader` | 页面标题、说明、主操作 slot；账号菜单显示姓名/角色/退出 | 账号菜单操作：修改密码、退出；退出按钮有确认 |
| `Breadcrumb` | 路由 meta 的路径数组、当前页名称；可点击回到列表 | 详情/编辑页有返回按钮时无需重复过深面包屑 |
| `DataTable` | columns、rows、loading、empty、rowKey、可选排序/行操作 slot；与 shadcn Table 配合 | 负责横滚/列宽/加载骨架/空态；不整合所有筛选/弹窗 |
| `Pagination` | `page/page_size/total/total_pages/has_more`、onPageChange、可选 pageSize | 使用后端统一分页元数据；不自行按 total 猜最后一页 |
| `FilterBar` | 搜索、下拉、日期、重置/提交查询 slot；可折叠高级筛选 | 筛选输入与已提交查询区分，避免每次键入立刻请求 |
| `StatusBadge` | status 值 + 是否业务 label（或文本）；按语义映射色 token | 已发布/已通过可用 success；待审核/待修复用 warning；错误/丢失/拒绝用 error；普通/草稿用 neutral；接口有 label 时优先用 |
| `ConfirmDialog` | title、impact text、confirm/cancel、loading；基于 AlertDialog/Dialog | 删除、作废、拒绝、取消、停用、重置密码、调整权限前二次确认，文案写明影响 |
| `PermissionGate` | `permission` 或 `anyOf` + fallback | 只做界面显隐/禁用；不能作为接口安全边界；超管专属操作还需 `role=super_admin` 检查 |
| `ImageUploader/FileUploader` | accept/大小/个数限制、预览、进度、重试/取消、上传结果 | 统一处理 A-MEDIA-01/A-SP-07 选择与展示、错误；私有附件查看用单独业务组件，不套公共图片上传器 |
| `EmptyState/LoadingState/ErrorState` | 图标/说明/操作按钮、error/retry、skeleton | 列表无数据、真实加载失败与用户无权限分开显示；不用假数据装饰 |
| 表单组件 | `FormField`、`FormSection`、字段错误 slot；底层 shadcn Form/Input/Select/Checkbox | 标签与输入关联、必填星号、帮助文字、错误文本 aria-describedby；字段名遵循 API |

### 12.3 业务组件映射建议

- **标本**：`SpecimenImageGallery`（图片排序/封面设置/删除，封装 A-SP-07/08/09 的交互，实际请求在 modules Hook）；`SpecimenForm` 可按“基础/采集/科普/图集/库存借用”分节；库存四计数在表单中以只读行展示。
- **资料/借还**：`ReservationSummaryCard`、`ReservationReviewDialog`、`ReservationArrivalDialog`；`BorrowingSummaryCard`、`BorrowReviewDialog`、`BorrowLendDialog`、`BorrowReturnDialog`；`BorrowProofViewer` 只调用 `A-BRW-03` 并走第 14 章私有访问方式。
- **库存**：`InventoryStockTable`、`InventoryInboundDialog`、`InventoryAdjustDialog`、`AnomalyDetailDialog`（修复/报废按钮根据状态与权限展示）。库存显示用后端四计数，不在 UI 自行计算借方数量。
- **内容**：`ActivityRegistrationTable`（报名审核/取消/到场；活动结束后才允许到场）、`ArticleCategorySheet`、`ArticleForm`、`ActivityForm`、`AnnouncementFormDialog`、`BannerFormDialog`（目标类型选择与目标 ID 对应，字段量纲/枚举遵循 A-BAN 定义）。
- **RBAC/用户**：`AdminListTab`、`AdminCreateDialog`、`AdminAssignRoleDialog`、`AdminResetPasswordDialog`、`RolePermissionMatrix`、`UserRecordsPanel`。修改重置密码时：输入初始密码及确认/随机生成逻辑只在内存；成功弹窗不展示初始密码明文（如演示需向操作者安全告知，另行确认，不自行回显）。
- **系统/日志**：`SystemSettingsForm`、`VisitSlotDialog`、`ClosedDateForm`、`LogDetailDialog`（JSONB 变更快照格式化展示）。
- 图表展示：`DashboardStatCard`、`DashboardTrendChart`、`DashboardDistributionChart` 等业务包装；图表库未选型前，可用轻量 SVG 或由后续项目负责人确认单一图表库（不在本方案引入重型图表体系）。

### 12.4 组件边界与避免过度抽象

1. shadcn/ui 原语不复制成“大而全”组件；业务特有行为（审核通过/拒绝等）保留在业务模块组件，避免把不同表单塞入一个万能弹窗。
2. 公共组件只处理布局、可访问性、loading/empty/error、通用交互；业务字段、状态流转、权限码由使用它的业务模块/页面传入。
3. 组件用 `children`/slot 组合，表单字段和业务错误呈现尽量通过 RHF/字段错误映射完成，不在通用组件里硬编码 API 字段。
4. 只为真正复用/有清晰边界的组件抽层；页面私有的小卡片/小局部状态保留在页面文件，避免空目录。

---

## 十三、表单与校验架构

### 13.1 推荐表单栈（均待项目负责人最终确认）

- **React Hook Form**：字段注册、dirty/touched、错误、提交中、重置、嵌套数组（图片排序/权限矩阵）；对后台多字段表单可减少重复受控 state 和重渲染。
- **Zod resolver**：声明字段类型、必填、长度、范围、枚举和交叉字段校验（如 `end_at > start_at`、新密码确认一致）；校验规则是“UX 预检”，不是最终业务规则。
- **shadcn/ui Form**：基于 Label/FormField/FormMessage 连接 RHF 字段错误；错误文本放在相应字段下。
- 更简单替代：若暂不采用 RHF/Zod，可用受控组件 + schema-free 校验函数；字段映射和后端错误归一化边界不变。复杂、跨字段较多的标本/借用/活动表单建议使用 RHF + Zod。

### 13.2 前后端校验职责

| 项目 | 前端负责 | Laravel 后端负责 |
|---|---|---|
| 字段格式/必填/长度/枚举 | 立即提示、阻止明显无效提交 | 最终校验；返回 `422` `42201` + `data.errors` |
| 唯一性 | 不冒充唯一性保证；可提前提示已知约束 | 唯一性冲突返回 `40901` 或字段错误 |
| 状态/权限 | 隐藏/禁用不适用操作入口，提供体验引导 | 每个接口以 `admin` Token + 权限码/限制 + 业务状态最终判断，失败 `40301/40303/40901` |
| 库存/名额/超借/超还 | 可展示当前数量，可做明显超界提示 | 锁行 + 事务 + 实时数量校验；库存/数量约束错误由对应 409/422 业务码返回 |
| 日期/时间窗口 | 检查明显先后/必填/格式 | 服务器时间、开放预约/时段窗口/闭馆日期等规则最终判定 |
| 私有文件 | 类型/大小/数量提示、预览 | 真实 MIME/大小/权限/状态鉴权；`42203` 等最终错误 |
| 密码 | 非空/复杂度提示、二次确认一致 | 原密码校验、复杂度/不相同、撤销其他 Token、永不回显/不记录密码日志 |

**禁止**：前端仅做正则/长度后跳过服务端校验，或根据本地缓存声称某操作一定可成功；**禁止**用前端校验替代后端授权/CSRF 等安全控制。

### 13.3 表单类型与字段归属（以 API/DB 为准）

| 表单 | 主要字段/边界（摘要） | 保存接口与交互 |
|---|---|---|
| 登录 | `username` 1～64；`password` 8～100 | `A-AUTH-01`；提交中禁用，不显示是否账号存在；无忘记密码入口 |
| 修改本人密码 | `current_password`、`new_password`、`new_password_confirmation` 均必填，新密码 8～20 位字母数字且不得与原密码相同 | `A-AUTH-04` PUT 完整提交；成功后显示当前 Token 保留、其他 Token 撤销信息，错误来自字段错误 |
| 管理员新增/资料 | 新增：`username`≤64 唯一、`name`≤50、`password` 8～20 字母数字、`phone`≤20、`role_ids` 非空去重；编辑只发 `username/name/phone` | `A-RBAC-03/04`；创建仅 super_admin；编辑未提交字段保持原值 |
| 重置管理员密码/分配角色 | 重置：`initial_password` 8～20；分配：完整 `role_ids` | `A-RBAC-06/07`；重置不回显；分配失败 `40909` 保留 Dialog 并显示“至少一名有效超级管理员”等 |
| 标本分类 | `name`≤100、`code`≤32 唯一、`image_path`≤500、`description`、`sort_order`≥0、`is_enabled` | `A-SCAT-03/04`；图片先调用 `A-MEDIA-01` usage=specimen_category，成功回填 `image_path` |
| 标本档案 | 创建：`category_id`、`specimen_code`、`name` 必填；可选字段按 `A-SP-03`；初始入库 `initial_quantity`≥0；编辑不提交库存/展示状态/编号；`allow_borrow` 按接口 | `A-SP-03/04`；上下架走 `A-SP-05`；图片另走 `A-SP-07..09`；删除 `A-SP-06` 仅无未完结借用时成功 |
| 库存入库/调整/异常处理 | 入库字段 `specimen_id`、`quantity`>0、`storage_location`、`reason`（必填≤1000）按 `A-INV-03`；调整：`specimen_id`、`adjustment_type`、`quantity`>0、`reason`；修复/报废：`processing_note` | `A-INV-03/04/08/09`；生成/绑定幂等键；提交网络超时先查询/由用户确认重试；冲突/状态错误展示业务消息并刷新库存 |
| 预约审核/取消/到馆 | 审核通过 `review_note` 可选；拒绝 `review_note` 必填；取消 `cancel_reason` 必填；到馆 `arrival_result`、`actual_attendee_count`、备注 | `A-VIS-03/04/05/06`；到馆仅已通过且实际人数满足 `attended:1..party_size/no_show:0`，错误 `42206` |
| 参观时段/闭馆日期 | 时段 `name/start_time/end_time/capacity/description/sort_order`；启停独立 `is_enabled`；闭馆 `closed_date/reason` | `A-VIS-08/09/10/12/13`；容量低于未来有效占用`40910`；闭馆与有效预约冲突`40911`；日期/时间字段按 API 格式传 |
| 借用审批/借出/归还 | 审核通过推待借出；借出 `actual_quantity, lent_at, remark`；归还 `good_quantity, damaged_quantity, lost_quantity, returned_at, anomaly_note`（损坏/丢失时必填） | `A-BRW-04/05/07/08`；`A-BRW-07/08` 带幂等键；借出三上限错误`42205/40903`；归还超剩余`40906`；说明校验`42207` |
| 文章/文章分类 | 文章：`category_id/title/content/author` 必填、封面/摘要/置顶；编辑不提交 `status/published_at`；分类：`name/sort_order/is_enabled` | `A-ART-07/08/09/10`；分类 `A-ART-02/03/04`；发布/下架 `A-ART-09`；分类禁用不能发布 `40901`；SVG/非允许封面格式在前端预检并展示42203 |
| 活动/报名处理 | 活动：标题、分类、起止、报名起止、地点、容量、是否审核、封面等；`publish_status` 独立；报名 audit/cancel/attendance 按 API | `A-ACT-03/04/05/06/07/08/09/10/11`；容量低于占用`40908`；`requires_review=false` 报名自动通过；到场仅 approved 且活动结束 |
| 公告/轮播 | 公告：title/category/content/publisher/is_pinned；状态 `A-ANN-05`；轮播：title/image_path/target_type/target_id/sort_order；启停 `A-BAN-04`，排序 `A-BAN-05` | `A-ANN-03/04/05/06`、`A-BAN-02/03/04/05/06`；`A-ANN-05` 发布/撤回/草稿；公告编辑器以 API `content` 字段为准，不假设未确认富文本结构 |
| 系统设置 | 场馆资料/预约规则字段；`reminder_advance_hours` 只读展示；`closed_day_note` 可为 null | `A-CFG-02` PUT 完整提交，不提交 id/不增加行；`50301` 不静默用默认值 |
| 用户状态/启用管理员 | `status=active|disabled` | `A-USR-03`、`A-RBAC-05`；禁用用户/管理员均需二次确认；管理员停用若导致无有效 super_admin，`40909` |

### 13.4 提交过程与重复提交保护

1. 打开新增/编辑表单：编辑先取详情数据、默认值来自接口/明确默认；加载失败显示 ErrorState/重试，不填假数据。
2. 用户输入：RHF/Zod 与轻量受控结合，字段级校验时机为 blur + submit；不要每输入字符就打扰，复杂字段如数量/日期可即时提示。
3. 点击提交：校验通过后进入 `isSubmitting`，按钮 loading/disabled，并发防抖；同一弹窗/表单在提交中不得再次发起写请求。
4. 仅对带 `Idempotency-Key` 接口在本次意图内生成一个 idempotency key（如使用 crypto 安全随机/稳定辅助）；网络超时后用户主动按“重试/再次提交”复用同键同请求体；表单值或对象改变则旧键丢弃；无幂等键接口不做自动重试，避免重复入库/重复借出/重复审核请求。
5. 提交结果：200/code200 → 若页面仍需完整详情则 refetch/invalidate；成功 Toast（具体动作，如“审核通过”“已登记借出”）；关闭弹窗/重置后离开。401 走全局退出路径；403/409/422/5xx 按第 15 章分支。
6. 后端字段验证错误映射：HTTP 422/code42201 的 `data.errors` 的键直接对应表单字段；RHF `setError(field, { type:'server', message: first })`；通用业务错误（非字段）显示表单顶部/弹窗 Alert 或 Toast；未在表单中出现的错误字段仍显示通用错误，不吞掉。
7. 编辑与新建复用：同一业务表单组件通过 `mode`/初始值/提交函数复用字段与校验；差异处（编号只读、状态单独操作、允许借用权限、图片只在编辑已有标本后上传）显式处理，不把无关字段混入同一 PATCH。
8. 离开脏表单：关闭弹窗/返回编辑时若有未保存改动，可弹确认提醒，避免误丢输入；登录过期/切换账号直接清理并提示重新登录，不泄漏上一位管理员草稿。

---

## 十四、图片与附件处理架构

### 14.1 文件类型、大小与访问方式边界

| 文件类别 | 允许格式/上限 | 上传/业务接口 | 访问方式 | 绝不做什么 |
|---|---|---|---|---|
| 公共业务图片（标本分类、文章封面、活动封面、轮播图） | JPEG/PNG/WebP；单文件 ≤10,485,760 字节（10 MB） | `A-MEDIA-01` `POST /api/v1/admin/media/images`；FormData `file`+`usage`；返回 `image_path`/`image_url`；分类/文章/活动/轮播创建修改时将 `image_path` 写入字段 | 后端返回的 `image_url` 用于 `<img>` 预览；`image_path` 是保存路径（不自行拼对象存储域名） | 不把私有证明放进公共媒体；不假设 SVG/GIF 允许；不把 path 当 URL 直接展示 |
| 标本图集图片 | JPEG/PNG/WebP；每张 ≤10 MB；一次 `images[]` 1～10；支持多图/排序/封面 | `A-SP-07` `POST /specimens/{id}/images`；`A-SP-08` 完整排序与封面集合；`A-SP-09` 删除指定图 | 返回 `images[].image_url` 公共展示；`is_cover` 最多一张，封面可后设；右上角/删除确认 | 用 A-MEDIA-01 替代已有标本图集管理；直接把二进制度放进 Web 本地状态库/长期缓存；前端伪造排序响应 |
| 借用证明材料（私有附件） | PDF/JPEG/PNG；≤10 MB；仅后台查看，不提供后台新增/删除借用证明附件接口；上传由用户端 `U-BRW-02` 完成 | `A-BRW-03` `GET /admin/borrowings/{id}/attachments/{attachmentId}` 只读返回元数据及 `download_url`（短期 10 分钟即有效期 600 秒的签名 URL，`expires_in` 提示） | 在 `BorrowProofViewer` 内按以下安全规则获取并打开；不在后台管理员的普通图片预览器中直接嵌私有 URL | 不当作公共图片、不拼公开永久 URL、不写 localStorage/sessionStorage/IndexedDB/日志、不长期缓存签名地址；不伪造上传/替换接口 |

### 14.2 上传与 UI 交互规范

1. **选择前**：`FileUploader/ImageUploader` 按 usage 设置 `accept`（如 `.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp`），提示单文件 ≤10MB/数量上限；只做预检，不把预检当服务端结论。
2. **选择后**：图片在上传前使用 `URL.createObjectURL` 本地预览，上传成功/取消/卸载调用 `URL.revokeObjectURL` 释放；文件对象不入持久化；不把 base64 大图放全局 state 或缓存；不在前端未经确认地进行有损压缩或修改原文件。
3. **上传中**：一次一批或单文件任务有各自进度（Axios `onUploadProgress`）、取消按钮（AbortController）、上传中禁用相同提交并防重复；一次失败只标失败项，不谎报整批全部成功；失败原因由业务层 `42203`（类型、大小）或网络错误展示；不自动重试。
4. **服务端校验**：成功后以 `A-MEDIA-01` 返回的 `image_path`/`image_url` 或 `A-SP-07` 返回 `images` 为准；如果客户端在提交业务表单前仅为“尚未保存的封面/分类图”，须按接口能力先上传并记录 path（媒体上传独立，业务保存前放弃时是否有清理由后端实现策略确认，不自行增加接口）；`A-SP-07` 只能在标本已创建后调用，因此新建标本先保存/进入编辑态再上传图集，不在保存前假设已有标本 ID。
5. **失败状态**：显示失败项和重试/重新选择；已成功的标本图不因另一个文件失败重复上传；`A-SP-07` 或 `A-MEDIA-01` 结果不确定时，重新打开标本详情/媒体响应并不自动重传；若产生重复图片，在 `A-SP-09` 可删除范围内让用户通过确认删除，避免浏览器自动重放网络请求。
6. **业务字段绑定**：分类 `image_path`、文章 `cover_image_path`、活动 `cover_image_path`、轮播 `image_path` 必须来自媒体上传成功响应的 path；不要将临时 blob URL 或原文件名提交到这些字段。标本图集通过 `A-SP-07` 专用接口绑定标本，成功后刷新 `A-SP-02` 图片列表。
7. **排序和封面**：标本图片 `PUT A-SP-08` 交付完整 `images` 集合（每项 `id`、`sort_order`、`is_cover`；不重复 ID、最多一个封面），提交前前端显示当前完整集合且冲突 `40901` 时刷新 `A-SP-02` 重新加载，不能静默丢掉其他图片。

### 14.3 私有借用证明附件访问

**前提约束**：全部 `A-BRW-03` 调用需当前管理员具备 `borrowing.view` 且当前持有有效 `admin` Token；只传入属于目标申请 ID 的附件 ID。不通过 `A-MEDIA-01` 上传/访问借用证明。

```mermaid
flowchart TD
    A["管理员在借用详情 web_20 点击证明材料"] --> API["调用 A-BRW-03<br/>GET /admin/borrowings/{id}/attachments/{attachmentId}"]
    API --> RESULT{"A-BRW-03 自身结果"}
    RESULT -->|"40301 无权限"| F403["展示无权限提示，不自动重试<br/>不把它当作 URL 过期或去重取 URL"]
    RESULT -->|"40401 或附件不存在"| F404["展示附件不存在提示，不自动重试"]
    RESULT -->|"其他明确业务错误"| FB["按后端错误处理，不重取签名 URL"]
    RESULT -->|"200 code=200"| META["组件内存中取得 id/original_name/mime_type/file_size_bytes<br/>download_url/expires_in（600 秒短期签名 URL）"]
    META --> TYPE{"按 mime_type 选择访问方式"}
    TYPE -->|"图片 JPEG/PNG"| PREV["使用临时签名 download_url 在本页内查看<br/>不写入持久化；不直接暴露为公共图片"]
    TYPE -->|"PDF"| PDF["下载/打开 PDF（临时 Blob/查看器）<br/>下载结束不持久化"]
    TYPE -->|"若接口实际返回需 Authorization 的 URL"| AUTH["带 Authorization: Bearer admin Token 下载<br/>→ 内存 Blob URL：图片显示/PDF 查看，结束后 revoke"]
    PREV --> ACCESS{"访问签名 URL 结果"}
    PDF --> ACCESS
    AUTH --> ACCESS
    ACCESS -->|"成功"| OK["在临时查看区域展示/下载<br/>关闭后释放 Blob/对象 URL"]
    ACCESS -->|"能明确确认签名 URL 已过期：明确过期信息或可确认过期响应"| EXPIRE["记录本次签名链接明确过期"]
    ACCESS -->|"存储服务 HTTP 403/404 或其他响应，但没有明确签名过期信息"| FAILACCESS["按签名 URL 访问失败处理<br/>不自动判定为过期，不重取 URL"]
    ACCESS -->|"网络异常、连接失败、超时或其他不可确认原因"| FAILNET["展示访问失败/网络异常<br/>不重取 URL"]
    FAILACCESS --> FAILSHOW["展示附件无法访问及重试/关闭提示<br/>不映射为 A-BRW-03 业务码；用户关闭后可再手动打开"]
    FAILNET --> FAILSHOW
    EXPIRE --> RETRY{"本次查看是否已重取过新签名 URL？"}
    RETRY -->|"否：最多一次"| RENEW["重新调用一次 A-BRW-03 获取新 download_url"]
    RENEW --> RENEWOK{"新 A-BRW-03 结果"}
    RENEWOK -->|"40301/40401/其他明确业务错误"| RF["按 A-BRW-03 自身结果展示<br/>无权限/不存在/业务错误；停止自动重试"]
    RENEWOK -->|"200 code=200"| REOPEN["用新签名 URL 允许用户重新打开/下载<br/>本次查看仅尝试一次"]
    REOPEN --> ACCESS
    RETRY -->|"是，新 URL 再次访问失败"| FINALERR["停止自动重试，展示附件无法访问<br/>用户关闭查看器后可稍后再手动打开；本次查看不循环重试"]
```

> **关于 URL 类型的核对**：第四阶段 `A-BRW-03` 明确返回“有效期 10 分钟的短期签名下载 URL”（`download_url`），因此正常实现为第一类“URL 自身带授权，在有效期内直接访问”，由浏览器/BLOB 查看器使用它；如果实施中后端返回的是需要 `Authorization` 的受保护 URL（例如下载地址需要 Bearer 头），则必须走 `fetch(..., { method:'GET', headers:{ Authorization:'Bearer <admin-token>' }})` 取得响应，再以 `URL.createObjectURL(response.blob())` 在内存中查看，结束后 `URL.revokeObjectURL`；不能用 `<img src>` 直接对该受保护 URL 发请求，也不能因为图片 UI 组件不便就改用公开图片接口。
>
> 小程序使用 `wx.previewImage` 无自定义头能力，故有签名 URL/受保护 URL 两分支；**Web 端正常契约是 A-BRW-03 明确的短期签名 URL，不额外发明后端接口**。但为遵循既定附件安全规则，上面仍明确如果响应是受保护 URL 时的前端安全访问方式。

**安全细则**：

1. `download_url` 只保存在 `BorrowProofViewer` 的组件内存/短期查看状态；绝不放入 localStorage、sessionStorage、IndexedDB、日志、Error 自动上报、页面 `data-*`、Toast，也不把链接写成长期书签/复制永久链接。
2. 不在 Query cache 中设置持久化（如 TanStack Query persist/serialize to localStorage）；`A-BRW-03` 的元数据查询结果只在当前组件内存中临时存在，不跨刷新持久化，关闭查看器/失效时丢弃 URL/Blob，刷新借用详情或重开时重取。
3. `URL.revokeObjectURL`、关闭弹窗/卸载释放组件对 Blob URL/下载对象的引用；PDF Blob 不在本地持久化长期保存，不把原文件路径展示给用户。
4. 图库/借用详情页的主页也不把证明缩略图作为公开 `<img src>` 长久加载；列表只显示附件元数据名称/大小/类型和“查看”，点击后按需调用 `A-BRW-03`，不在列表一次请求/缓存所有封面。
5. **两层错误严格区分，不为了下载直接提交新接口或使用 `A-MEDIA-01`**：
   - **情况 A：`A-BRW-03` 自身调用失败**。`40301` 直接展示当前管理员无权限提示，不自动重试；`40401` 直接展示附件不存在提示，不自动重试；其他明确业务错误按后端业务结果处理，统一不当作签名 URL 过期，不重取签名 URL。
   - **情况 B-1：签名 URL 明确过期**。`A-BRW-03` 已成功返回签名 URL 且访问时能明确确认链接已过期（例如存储服务响应包含明确的签名过期信息，或客户端可据明确的有效期信息判定已过期且确认需要重取），本次查看最多重新调用 `A-BRW-03` 一次获取新的 `download_url`，允许用户重新打开/下载；新 URL 再次访问失败后停止自动重试，展示访问失败，用户关闭查看器后可稍后再手动打开。若重取的 `A-BRW-03` 自身返回 40301/40401/其他明确业务错误，直接按情况 A 展示并中止重试。
   - **情况 B-2：无法确认签名的失败**。存储服务返回 HTTP 403/404 但响应未给出明确签名过期信息、网络异常、连接失败、超时或其他无法确认签名的访问失败，统一按访问失败展示，**不自动重新获取 URL**，也不把 HTTP 状态码映射成 Laravel 业务码；用户可关闭查看器后稍后再手动打开。
   - **三层概念严格区分**：Laravel `A-BRW-03` 自身业务错误（如 `40301` 无权限、`40401` 附件不存在、其他业务错误）、签名 URL 访问时存储服务的 HTTP 403/404（可能因权限/对象不存在/过期等，不能直接判为过期）、以及网络/连接等访问异常；前端只根据明确证据判断“签名 URL 已过期”，不得将存储服务 HTTP 状态码直接映射为 `40301/40401`，也不得把任何 403/404 或网络异常都当成过期重取。
   - **重试预算**：每次查看对“明确过期”自动重取签名 URL 最多一次；不应因存储服务 HTTP 403/404 无法确认过期、普通网络异常或其他访问失败而自动重取；重取后的新 URL 再失败时停止自动尝试，等用户关闭后手动再开查看（新的一次查看重新计算预算）；不得用定时器或循环自动链无限重试。
6. 不合并管理员角色决定私有文件可见性；服务端 `borrowing.view` 和附件归属最终校验，前端只对决定查看入口的权限做展示控制。
7. 私有附件无后台上传、编辑、替换或删除管理接口；只能查看借用证明。切勿在后台 UI 添加“上传证明”或“删除证明”动作。
8. 图片原文件格式和大小限制以 API 报错为准：`A-MEDIA-01` 和 `A-SP-07` 支持的公共图片类型/上限，`A-RBAC` 等无文件上传；`A-BRW-03` 附件返回元数据用于展示，不当作可上传限制放宽。

---

## 十五、错误处理与用户反馈

### 15.1 统一错误对象

所有 API 异常经 `src/api/http.ts` 和 `utils/error.ts` 归一化：

- `kind`: `network | timeout | cancelled | unauthorized | forbidden | not_found | conflict | validation | business | rate_limit | server | protocol | unknown`
- `status`: HTTP 状态码或 `0`（网络）
- `code`: 后端业务码（如 `40101`、`40303`、`40909`、`42203`、`50301`）
- `message`: 适合展示的文本（优先服务端 `message`，不能直接暴露原始堆栈）
- `fieldErrors`: `data.errors`（字段名→消息列表）
- `requestId`: `request_id` 供反馈/排查

### 15.2 反馈方式选择

| 情形 | 首选表现 | 行为说明 |
|---|---|---|
| 字段校验失败（422/42201/42203/42204/42206/42207 等带字段 errors） | 字段下方红色错误文本 + 聚焦首错 | 表单保留输入；最大值/长度/枚举以服务端规则为准；不把全部错误堆成单个 Toast |
| 明确业务操作完成（保存/审核通过/删除/启用） | Toast 成功，明确动词文案 | 成功后关闭弹窗/invalidate Query/进入详情；只在操作实际成功后显示 |
| 删除/作废/拒绝/取消/停用/重置密码/调整角色/改变库存的二次确认 | ConfirmDialog（基于 shadcn AlertDialog/Dialog） | 标题说明目标与影响，如“删除/作废标本”“取消借用申请”“将停止该账号访问”；确认中 loading 防重复，取消不改变数据 |
| “无法删除分类/当前不存在关联”等业务冲突（40901 等） | AlertDialog 或字段/行内提示 | 展示后端具体原因、提供刷新/关闭/去禁用分类等适当入口；不静默吞掉、不伪造成功 |
| 权限不足（40301/40303） | 403 状态面板或 Toast/AlertDialog | 提示当前操作无权/仅超级管理员；不自动重试、不清会话 |
| 40401 记录不存在 | 当前页面 ErrorState/NotFound | 提供返回列表；不保留失效对象操作 |
| 私有附件 `A-BRW-03` 自身返回 `40301`/`40401`/其他业务错误 | 无权限/附件不存在/业务 ErrorState，或当前查看区域的错误提示 | 40301 无权限、40401 附件不存在均直接展示，不自动重试，不把它们误当签名 URL 过期；其他业务错误按服务端结果处理，不自行重取地址 |
| 签名 URL 访问错误：明确签名过期 | 当前查看区域错误状态/提示，说明链接已过期并尝试更新 | 确认签名过期才重新调用 `A-BRW-03`（每次查看最多一次）获取新 URL 允许重试打开/下载；新 URL 再次失败则停自动重试并提示关闭后手动再开 |
| 签名 URL 访问错误：存储服务 HTTP 403/404（无明确签名过期响应）、网络/连接/超时或其他访问异常 | 当前查看区域访问失败提示（不展示为“无权限”或“附件不存在”业务码；网络异常可按网络文案） | 不自动重新获取签名 URL，不将 HTTP 403/404 映射成 Laravel `40301/40401`；提示用户检查网络/稍后关闭查看器再手动打开，不循环重试 |
| 库存/名额/状态冲突（40903/40904/40905/40906/40907/40908/40909/40910/40911） | Dialog/Alert 或在弹窗内显著业务提示，可结合 Toast | 显示服务端具体业务原因（如“库存不足”“至少保留一名有效超级管理员”“该日期存在有效预约”“实际借出超出申请/可借库存”），按业务刷新相关详情/列表；不自动重放请求 |
| 网络断开/请求超时 | 表单/页面内 Alert 或 Toast | 读请求提供手动重试；写请求保留表单/对象现场，提示结果未确认，查询/确认状态后再由用户重试；不盲目重复提交 |
| 40101/40102 | 全局认证处理 + 登录页提示 | 只执行一次清理/跳转；若在关键写操作中，提示无法确认是否已成功，不能显示成功 |
| 42901 请求频繁 | Toast/Alert | 展示服务端提示，稍后用户手动操作，不自动延时重试 |
| 50001/50301/其他 5xx | ErrorState 或 Toast + request_id | 提示服务暂不可用；配置异常 50301 不自动用默认值，提示稍后重试/管理员检查；不暴露堆栈 |
| 无数据 | EmptyState（图标+说明+适当引导按钮） | 与加载失败分开；不显示“暂无数据”替代错误 |
| 加载中 | Skeleton/Spinner/按钮 loading | 防重复点击；不显示过期数据作为当前最终状态 |

### 15.3 关键业务操作与并发失败处理

| 操作组 | 典型服务端业务码 | 前端必须做的事 |
|---|---|---|
| 审核通过/拒绝预约、取消预约、人工到馆 | 状态冲突 `40901`；人数/到馆 `42206`；`40301` | 关闭/保留 Dialog 显示错误；刷新 `A-VIS-02` 详情与列表；不直接改本地状态为成功；只有成功后才改视图 |
| 预约时段容量/闭馆日期维护 | `40910`、`40911`、`40901` | 在弹窗内显示容量/有效预约冲突及后端 `data` 可用信息；刷新时段/闭馆列表与相关预约计数，不本地强制覆盖 |
| 借用通过/拒绝/取消/借出/归还 | `40901`（状态）、`42205`（借出超上限）、`40903`（库存不足）、`40906`（归还超剩余）、`42207`（归还异常说明） | 保留弹窗与用户输入（若可修正），呈现具体业务错误；对数量/状态失败重取借用详情与标本库存；不通过刷新前的本地差值伪造结果 |
| 库存入库/调整/修复/报废 | `40902`（幂等冲突/重复）、`40903`（可借不足）、`40907`（异常状态）、`42201`（原因/数量字段） | 400/409/422 在 Dialog 或字段提示；成功后 invalidate 库存详情/流水/异常和仪表盘数据；幂等冲突按业务提示查询结果，不自动再试；状态不可处理提示刷新异常 |
| 标本/内容状态变更或删除 | `40901`（关联借用/引文/不可用）、`40401`、权限 | 展示服务端具体拒绝原因并刷新列表/详情；不把删除按钮执行后当作本地隐藏成功 |
| 管理权限/角色/超管保护 | `40909`、`40303`、`40301` | Dialog 显示具体保护原因；刷新管理员/角色；非 super_admin 永不显示超管保护操作的保存入口 |
| 文件上传 | `42203`（格式/大小）、网络超时等 | 上传项级错误+重新选择；不自动重复上传；可取详情核对已成功文件；区分 `A-MEDIA-01`/`A-SP-07` 上传失败与访问已有图片失败 |
| 私有附件访问 | `A-BRW-03` 自身：`40301`、`40401`、其他明确业务错误；签名 URL 访问：明确签名过期、存储 HTTP 403/404（无明确过期信息）、网络/连接/超时等 | `A-BRW-03` 失败按权限/不存在/业务错误直接处理，不自动重试；`A-BRW-03` 成功后仅当明确确认签名 URL 过期时才在本查看内最多重取 `A-BRW-03` 一次，新 URL 仍失败停止自动重试并提示用户关闭后手动再开；存储 HTTP 403/404 无法确认过期或网络/连接/超时异常按访问失败，不自动重取，不映射为 Laravel 业务码 |
| 表单验证 | `42201/42202/42204/42205/42206/42207` | 按 `data.errors` 键回填字段错误；错误消息展示在对应输入下方；保留其他字段 |

**统一原则**：前端不吞业务错误、不把失败渲染成成功、不自己发明业务错误码；可重试性与幂等键支持以第四阶段列表为准，未知后端结果的写请求必须由用户确认而非后台自动重试。服务端返回错误 `request_id` 可在非生产敏感场景写入脱敏前端日志，但不记录 Token、密码、私有附件 URL/内容。

### 15.4 按 API 业务错误码的页面反馈示例

| 业务码/HTTP | 页面处理示例 |
|---|---|
| `40103` / 401（登录） | 登录页只显示统一“账号或密码错误”；不区分账号不存在、密码错误、禁用，不记录密码到日志 |
| `A-BRW-03` 自身 `40301`/404 | 无权限/附件不存在直接展示，不自动重试，不进入签名 URL 过期重取流程；其他业务错误按服务端结果处理 |
| 签名 URL 明确过期（访问响应明确表明签名过期） | 本次查看最多重新调用一次 `A-BRW-03` 获取新 URL，允许用户重新打开/下载；再次访问失败停止自动重试并提示用户关闭后手动再打开 |
| 签名 URL 访问的存储服务 HTTP 403/404（响应不含明确签名过期信息） | 与 `A-BRW-03` 的业务 `40301/40401` 分开；按访问失败展示，不自动重新获取 URL，不将 HTTP 403/404 映射为业务 `40301/40401`；用户可关闭后稍后手动再开 |
| 签名 URL 访问网络异常/连接失败/其他不可确认原因 | 展示访问失败/网络异常，不自动判定签名过期，不自动重取 URL；用户关闭后稍后手动再开 |
| `40901` / 409 | 标本删除有未完结借用、分类/文章分类有关联、标本/文章/活动/公告当前状态不允许、审核对象已变化等：展示服务端具体错误；刷新后重新读列表/详情，按错误类型决定关闭或保留弹窗，不自动重复提交 |
| `40902` / 409 | 幂等键同键不同请求或处理中：提示请先查看结果/刷新，不自动再次发送；用户核对状态后再发起新意图 |
| `40903` / 409 | 实际借出/库存调整可借不足：在借出/调整弹窗内提示库存变化，刷新标本/库存/借用详情，用户调整数量或重新确认 |
| `40904` / 409 | 名额已满冲突（不在后台现有写接口中预先假设出现）：若接口返回此码，按通用业务错误展示并刷新当前相关业务数据；不篡改占用数，不凭空新增后台报名接口 |
| `40906` / 409 | 归还数量超过剩余未还：保留归还弹窗，提示并重新加载借用详情目前剩余未还/历次归还，用户调整数量 |
| `40907` / 409 | 异常已处理/非待修复损坏或为丢失记录：提示并刷新异常详情/列表，隐藏无效处理入口 |
| `40908` / 409 | 活动容量低于当前占用量：保留活动表单，展示后端占用信息，重新加载活动详情，用户调整容量 |
| `40909` / 409 | 最后有效超级管理员保护：管理员/角色 Dialog 显示后端说明，刷新管理员/角色/当前登录账号权限；不绕过 |
| `40910` / 409 | 时段容量低于未来有有效预约日期的占用：保留时段 Dialog，展示 `data` 可用的 `max_occupied` 等，刷新时段与相关预约数据 |
| `40911` / 409 | 新增/解除闭馆日期存在有效预约：保留闭馆日期 Dialog，显示冲突，重新加载闭馆日期和预约数据，不静默调整已有预约 |
| `42203` / 422 | 图片格式/大小不符或附件限制：文件上传组件标记该文件错误并提示重新选择；不重试同文件 |
| `42204` / 422 | 日期/时间窗口不合规：在相应起止/日期字段提示；保留表单，不替用户修改日期为其它值 |
| `42205` / 422 | 实际借出数量超过申请数量或库存：借出 Dialog 中标示数量错误，刷新借用/标本数据，等待用户修改 |
| `42206` / 422 | 到馆人数不符合：attended 需 1..party_size，no_show 必须 0；显示字段/弹窗错误，不提交成功 |
| `42207` / 422 | 归还数量或异常说明不合规：字段级/弹窗提示；损坏/丢失>0 时要求非空说明；保留数值让用户修正 |
| `50001/50301` / 500/503 | 错误状态 + request_id；50301 配置初始化异常在系统设置/预约相关页面明确告知，不回退伪造默认配置或自动创建单行 |

**展示约定**：表中的 HTTP/业务码由 Laravel 最终返回，Web `ApiError` 只做映射和文案呈现，不修改或补充后端错误码定义；每个响应保留 `request_id` 以便联调和日志排查。对小程序端专属错误码（如 `42202` 手机验证码）后台不自行消费/制造，除非接口实际返回。

---

## 十六、页面数据加载与交互规范

### 16.1 首次加载、刷新与后台重取

- 首次进入：页面骨架/表格 Skeleton；页头和筛选区先显示布局，数据区域加载完成后替换；关键路由加载失败展示 ErrorState + 重试按钮；权限/认证恢复期间先待 `authStatus` 确定再发业务请求。
- 刷新：支持页面内刷新按钮/Query invalidate 或 refetch；仪表盘/统计遵循后端聚合缓存（约30～60s）；用户主动点击刷新时读取新值；迟到响应若旧 QueryKey 已切换则忽略。
- 列表刷新：保持当前筛选与页码，显示已有数据加行内加载态或整表骨架；不丢失滚动/选中筛选；若刷新后 page 超过新 `total_pages`，回到最后有效页或第 1 页并提示；`pagination.has_more` 可按服务端返回控制“下一页”。
- 分页切换：`page` 或 `page_size` 写入 URL 查询参数（或无 URL 的本地 state，依据路由策略）；查询参数变化触发新 QueryKey，前一请求可取消；默认 `page_size=20`，上限 100；切换页不重新加载不必要的下拉选项（分类等共享查询可缓存）。

### 16.2 搜索与筛选

1. 关键词输入用本地草稿；点击“查询”或按 Enter 才提交为 QueryKey，避免每击键入请求；如最终确认做防抖（如 300ms），需取消上一请求且不自动刷新写结果。
2. 下拉/状态变化可直接提交查询并重置 page=1；筛选草稿与 URL/已提交条件分离，提供“重置”清空所有筛选并 page=1。
3. 状态筛选用 API 允许枚举；多个状态若接口支持逗号分隔，按接口限制数量（最多10个），不造标签页状态；只展示当前角色的数据入口。
4. URL 刷新后可恢复关键词、状态、日期、page、tab；URL 参数经过白名单/枚举解析，非法参数安全重置或提示，不将非法值直接发请求造成无意义 422。
5. 搜索结果为空≠无权限/加载失败：三态分别显示 EmptyState/403/ErrorState；清空筛选提供明确按钮。

### 16.3 详情、弹窗和变更操作

- 从列表进入详情/编辑：只传记录 ID/路由参数，详情页按自己的 Query 请求最新服务端数据；列表卡片上的快照仅用于过渡显示或加载占位，不作为保存基线；缺少字段以详情响应为准。
- 详情页返回：回对应列表并保留筛选/分页（浏览器 back 或传入保存的列表查询）；编辑成功后回详情或列表按页面约定，Toast 说明结果。
- 弹窗打开：从行数据取 ID/必要摘要立即显示，详情型弹窗（预约审核、借用审批、库存异常等）需拉取对应详情/最新状态，避免依据列表过时状态提交；弹窗自身有 loading/error/关闭。
- 删除确认：先确认目标和影响，确认请求中禁止重复点击；成功关闭并刷新列表；失败保留确认/错误提示；取消不发请求、不修改状态。
- 状态变更（发布/下架、启用/停用、审核等）：在按钮所在位置显示 loading，成功后按服务端子状态与接口结果刷新区块；不能根据静态枚举自行把被服务端拒绝的操作改成“成功”。

### 16.4 多请求并发与页面作用域

- 页面多个独立数据模块（例如仪表盘卡片与图表、详情的基本信息+审核记录+附件）可并发请求，通常以独立 Query 分别渲染；不要用一个全局 loading 屏蔽其他已就绪区域。
- 页面卸载或切换对象/日期时，由 Query 的 `AbortSignal` 或 API 请求作用域取消可取消请求；旧请求回调不能对已卸载页面 `setState` 或覆盖新对象详情。
- 筛选/详情 ID 快速连续切换时，新 Query 先发起，旧 Query 取消或忽略；已取消请求不弹错误 Toast；如果多个请求都 401，由单例会话退出处理合并成一次跳转/提示（见第八章/第九章）。
- 同一数据被多个区域展示：以相同 QueryKey 共享；mutation 成功后统一 invalidate；避免组件各自请求同一接口并在本地各自维护过期数据。
- 表格行内操作成功后只影响相关行与关联列表查询，不要求整页 reload；若影响库存/统计/仪表盘，则对这些 Query 按需失效重取。

### 16.5 空、加载、错误和权限状态总览

| 页面/区域 | 无数据 Empty | Loading | 错误 Error | 无权限/不可用 |
|---|---|---|---|---|
| 列表/表格 | 无匹配/无记录说明 + 重置/新建入口（若既有） | Skeleton rows 或整表 loading；不显示旧错误 | 页面/表格区域 ErrorState + 重试 | 路由守卫直接 403，不请求接口 |
| 详情 | 404 不存在，不展示假摘要 | 详情骨架/字段占位 | 请求失败保留返回/重试，不把空表单当“无内容” | 403 面板 |
| 表单 | 新建为合理空初值/编辑加载后再填 | 加载详情时 skeleton；提交按钮 loading | 字段级错误 + 顶部错误；全局网络错误保留输入 | 无写权限关闭/禁用保存入口，仍可按查看权限浏览 |
| 上传/私有附件 | 无附件列表空状态 | 图片预览占位/上传进度 | 选择/上传失败项提示；签名 URL 仅在明确确认已过期时，在本次查看最多重取 A-BRW-03 一次，新 URL 再失败停止自动重试；存储 HTTP 403/404 但无明确过期信息、网络异常及其他失败只展示访问失败，不自动判定过期或重取 | 无 `borrowing.view` 不显示入口；A-BRW-03 自身 40301/40401 直接提示，不自动重试，最终由服务端判定 |

---

## 十七、UI 设计系统落地方案

### 17.1 设计原则与视觉基线

Botanical Herbarium 设计系统以 **暖纸白背景、植物森林绿主色、标本琥珀强调色、学术衬线标题 + 清晰无衬线正文 + 等宽编号**为核心。React + shadcn/ui 仅替换实现技术，不重新设计视觉；页面应按原型保持 240px 侧栏、浅色容器层、细边框、16px 大圆角和低阴影，不使用重型悬浮投影。

| 语义 | 主色/Token（浅色） | 用途 | shadcn/ui 映射建议 |
|---|---|---|---|
| 主操作/品牌 | `light.primary #00462D`，hover/container `#1F5E43`，on-primary `#FFFFFF`；primary-container 内可配 `on-primary-container #96D5B3` | 主按钮、当前导航、焦点、关键编号 | `--primary`、`--primary-foreground`、`--ring`；主按钮保留原型绿色 |
| 页面/卡片 | background/surface `#FBF9F4`；surface-container-low `#F5F3EE`；container-lowest `#FFFFFF`；其余层级按 design system | 背景、侧边栏/表头、卡片底色、弹窗 | `--background`、`--card`、`--muted`、`--border`；用 CSS 变量支持 light 主题 |
| 正文/辅助 | on-surface `#1B1C19`；on-surface-variant `#404943`；outline `#707973`；outline-variant `#BFC9C1` | 正文、说明、输入框边框/分割线 | `--foreground`、`--muted-foreground`、`--border`、`--input` |
| 成功/已通过 | success `#1B6E47`，success-container `#D3F4E2`，on-container `#0A3D25` | 已发布、通过、可借/已归还等正向状态（严格按语义） | Badge/Alert 变体自定义 semantic class；不把绿色用于非法状态 |
| 警示/待审核 | warning `#8C5000`，warning-container `#FFDCBF`，on-container `#4B2800`；secondary amber `#8C5000` / `#FEAC5A` | 待审核、待修复、库存异常待处理、提醒 | warning Badge / Alert |
| 错误/拒绝/危险 | error `#BA1A1A`，error-container `#FFDAD6`，on-container `#93000A` | 拒绝、损害/丢失、危险删除按钮 | destructive button / error Alert / field error |
| 其他强调 | tertiary `#632B2C`、tertiary-container `#7F4142` | 需要时的辅助强调 | 自定义 semantic token；保留原型层级 |

Dark tokens 在 `design_system.md` 已定义，但 22 个 Web 原型主要展示浅色界面；本方案保留未来切换的 token 结构，**不强制本期实现暗色主题开关**。Web 原型中的 `darkMode:'class'` 是设计预览，不是功能要求。

### 17.2 Tokens 组织

1. **颜色**：在 `src/styles/tokens.css` 定义 CSS variables（如 `--color-light-primary`、`--color-surface-container-low` 等），将 Botanical 语义映射到 shadcn/ui 主题变量（`--background`、`--foreground`、`--primary`、`--primary-foreground`、`--secondary`、`--muted`、`--accent`、`--destructive`、`--border`、`--input`、`--ring`）；业务组件只用语义类，禁止零散硬编码颜色。
2. **字体/字号**：`design_system.md` 明确 Playfair Display 标题、Noto Sans SC 正文/UI、Source Code Pro 编号/行列数字；`src/styles/globals.css` 设置字体族回退链（`"Playfair Display", Georgia, "Noto Serif SC", serif`；正文 `"Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif`；等宽 `"Source Code Pro", Consolas, monospace`），不因字体未加载阻塞使用；字体获取/授权与自托管方案为待确认，不依赖第三方 CDN 作为生产必需。
3. **间距/网格**：4px 基准；页面/X 轴 24px gutter（原型 `p-gutter-xl` =24px），紧凑处 16/12/8/4px；桌面内容 12 列流体区；页面主 section 垂直 24px，卡片内 16～24px；表单字段组间距 12～16px。
4. **圆角/边框/阴影**：卡片/大容器 16px `rounded-lg`（设计系统圆角层级）；输入/按钮 12px `rounded-md` 或 8px default；小标签 6px、badge 9999px pill；边框 1px outline-variant；表面分层优先于阴影，仅 sticky/弹层轻阴影。
5. **动效**：token 化 `state-change 120ms ease-out`、`surface-enter 240ms cubic-bezier(0.2,0,0,1)`、`surface-exit 160ms cubic-bezier(0.3,0,1,1)`；按钮/筛选 chip 120ms 反馈，Dialog/drawer 无弹跳；遵循 `prefers-reduced-motion` 可简化。
6. **数字/日期**：计数、库存、ID 用等宽字体 `tabular-nums`；日期显示统一格式并可加时区注释（接口数据已带 `+08:00`，页面展示清晰本地时间），不在前端隐式改变业务判断日。

### 17.3 shadcn/ui 定制与组件视觉映射

- 在 `components/ui` 中按 Botanical Herbarium 定制 Button、Card、Input、Textarea、Select、Checkbox、RadioGroup、Dialog、AlertDialog、Sheet、Tabs、Table、DropdownMenu、Tooltip、Toast/Sonner、Badge、Form/FormField、Progress 等；修改 component token/class variants 而非全站写原始 HTML。
- **Button**：primary 用森林绿背景 + 浅色文字（12px 圆角，内边距 12/16px，Label 12～14px）；secondary/outline 用 surface-container-low + outline 边框；danger/destructive 用 error-container 浅红背景 + dark red 文字用于表内删除，或在关键 Dialog 用错误红色确认；icon button 用方形/圆形，保持 18～20px 图标。
- **Card/Section**：外层白 `surface-container-lowest`、`border-outline-variant`、16px 圆角和内边距 16/24px；表头背景 surface-container-low；标题层级 headline-md/标题和 body-sm 说明。
- **Badge/Status**：全部 pill；语义色组搭配：success-container/on-success-container，warning-container/on-warning-container，error-container/on-error-container，neutral surface-container-high/on-surface；映射依据业务状态，不从角色名猜颜色。
- **Dialog/AlertDialog**：复刻原型模态卡布局（header标题 + body描述/字段 + footer右对齐按钮）；确认危险动作标题清晰、说明影响；使用 Radix 焦点陷阱/ESC 关闭/ARIA 标签，提交中禁用关闭/重复提交按钮。
- **Tabs**：原型使用胶囊式主/次页签（选中 forest green 白字，未选 outline 白底）；shadcn Tabs 可配置胶囊 variant，当前选中与面板 `aria-controls` 关联。
- **Form 控件**：Input/Select 用暖白 surface 或 surface-container-low 背景、outline-variant 边框，focus 绿色/ring；错误状态边框/提示 error color；标签 11～12px Label，提示 body-sm。
- **Table**：th 用 label-md + on-surface-variant，tbody body-sm/title-md；行分隔细边框；操作列右对齐；空/加载/错误行与普通数据分层。
- **导航/布局**：Sidebar `surface-container-low` 背景、右边细边框、项目图标 18px + label-lg；当前项 forest green 背景白字圆角 md；分组标题 label-sm muted；顶栏/区块标题复用 PageHeader。

### 17.4 原型特点保留与不照搬项

| 保留 | 说明 | 不照搬/转换 |
|---|---|---|
| 登录页左图右表单 6:6 布局与深绿视觉 | `web_7` 主视觉与登录卡 | 静态 `cdn.tailwindcss.com`、Google Fonts/Material Symbols 外链改成 Vite/React 本地构建与本地字体/图标方案（待确认） |
| 侧栏 240px、10 个顶层信息架构项 + 分组 | 运营概览、藏品与库存、预约与借用、科普与系统 | `web_14` 中“新增/删除系统角色”按钮、`web_16` 系统与时段设置标签等按需求/API修正为固定角色/系统设置 |
| 12 列内容区、5/7 或 7/5 分栏 | 详情卡片与表单/历史并排；列表单卡片主区 | 原型静态重复导航只在每个演示页面出现；真实 AppShell 用路由 Outlet 统一 |
| 表格/筛选/状态 chip/确认弹窗布局 | 沿用 `web_2/3/4/5/6/8/9/10/16` 的结构 | 不把原型静态行数据当真实状态；用真实接口空态/错误/权限/分页 |
| 编号/数量用等宽字体、少量衬线标题 | 体现收藏档案气质的视觉语言 | 避免页面级自定硬编码色值与 CSS 冲突 shadcn token；不照搬内联 SVG 展示数据 |
| 语义提示与“明确动词”文案 | 保存并发布、确认借出并扣减库存、确认验收等 | 不显示 `TODO`/mock/虚构按钮，不把无 API 的“预览效果/导出/新增角色”作为可执行按钮 |

### 17.5 一致性保障

1. `tokens.css` 是全局样式单一来源；页面与业务组件不得自建第二套主色、字体、圆角体系。
2. shadcn/ui 只在 `components/ui` 统一定制 variant；页面不反复复制原始 Button/Input 视觉 class，跨页复用 StatusBadge/Card/Dialog/Toast 规范。
3. 新增样式服从已有语义 token（如 `bg-primary`、`bg-card`、`border-border`、`text-muted-foreground`）；状态色只用于业务状态/告警，不作为普通强调或装饰泛滥。
4. 可用键盘/焦点可见/无障碍标签/对比度检验 Table、Button、Dialog、Form；图表如使用也须提供颜色对比/文本替代（不强制新增图表库）。
5. 不直接复制 Stitch HTML 的 Tailwind CDN 脚本、内联 Google Fonts/Material Symbols CDN 到正式 React 工程；转换成 CSS tokens、本地图标（推荐 Lucide 或本地 SVG，待确认）与自托管/系统回退字体。

---

## 十八、关键业务流程架构示例

### 18.1 管理员登录

```mermaid
sequenceDiagram
    actor A as 管理员
    participant P as LoginPage
    participant H as http.ts/Auth Store
    participant API as Laravel Admin API
    participant Q as QueryClient
    A->>P: 输入账号、密码；点击“登录后台管理系统”
    P->>P: 前端校验（账号/密码必填，长度提示）
    P->>H: login(username, password)
    H->>API: POST /api/v1/admin/auth/login
    alt 200 code=200
        API-->>H: token, token_type, expires_at, admin, roles, permissions
        H->>H: 按照最终确认的会话存储策略保存 Token（具体方式待确认）<br/>与当前管理员概要
        H->>Q: 移除旧管理员私有查询缓存/弹窗状态
        H->>API: GET /api/v1/admin/auth/me
        API-->>H: 当前管理员最新角色/权限
        H-->>P: 认证成功
        P->>P: 安全校验 redirect/无权限则403；默认跳 /dashboard
        Note over H,API: 后续请求自动 Authorization: Bearer <admin token>
    else 401/40103
        API-->>H: 统一登录失败
        H-->>P: 显示“账号或密码错误”，保留账号、清空密码可选
    else 42901 / 网络 / 5xx
        API-->>H: 限流/错误
        H-->>P: 明确提示，不自动重复登录
    end
```

补充：路由进入受保护页 → `RequireAuth` 先等会话恢复（若有 Token 则 `A-AUTH-03`）；`40101` 清会话并跳回 `/login?redirect=原路径`；`40301` 由页面/操作权限呈现；`40303` 由超管专属保护提示。登录、退出和权限校验均只使用管理员认证体系。

### 18.2 标本新增及图片上传

```mermaid
sequenceDiagram
    actor A as 标本管理员/超管
    participant P as SpecimenFormPage
    participant M as modules/specimens
    participant API as Admin API
    A->>P: 点击“录入新标本”，填写基础/采集/科普字段
    A->>P: 可选先选择本地图片（未上传）
    P->>M: 前端校验必填/长度/分类/数字等
    M->>API: POST /admin/specimens （category_id/specimen_code/name 等）
    alt 409/422 等错误
        API-->>M: 编号重复/分类不存在等业务错误
        M-->>P: 映射字段错误/Toast，不创建成功、不去上传图片
    else 200 code=200
        API-->>M: 新标本 id、specimen_code、display_status、库存等
        M-->>P: 保存 id，提示“已创建，可继续上传图集”
        P->>M: 对每个/每批图片：本地类型/大小/数量检查
        M->>API: POST /admin/specimens/{id}/images (multipart images[])
        API-->>M: images[].{id,image_url,sort_order,is_cover}
        M->>API: PUT /admin/specimens/{id}/images/order（如需设封面/排序）
        API-->>M: updated_count/cover_image_id
        M->>API: GET /admin/specimens/{id}
        API-->>M: 最新标本详情与图片集合
        M->>P: 更新详情查询/列表/仪表盘/库存查询
        P->>A: Toast 成功并跳转编辑/详情（表单保持已保存）
    end
```

要点：标本**创建成功后才上传图集**（`A-SP-07` 依赖 `specimen.id`），不在创建前调用图集接口；分类/文章/活动/轮播的封面等公共图片则先 `A-MEDIA-01` 取 path 再在对应表单保存（按接口假设与字段）；任何上传失败不回滚已成功创建的标本，保留标本与已成功图片，失败图片可进入编辑重试；数量上限/格式/大小统一在客户端预检，最终 `42203` 由服务端返回。上传图片不自动重复请求；选中图片的本地预览/临时 URL 仅内存生命周期，提交关闭清理。

### 18.3 参观预约审核

```mermaid
flowchart TD
    L["/reservations 列表/详情"] --> Q["GET A-VIS-01 / A-VIS-02<br/>展示最新状态/审核信息"]
    Q --> PERM{"有 visit_reservation.review<br/>且状态 pending_review？"}
    PERM -->|"否"| HIDE["不显示/禁用审核入口"]
    PERM -->|"是"| D["打开 ReservationReviewDialog"]
    D --> ACTION{"管理员选择"}
    ACTION -->|"通过"| AP["POST A-VIS-03 approve<br/>review_note 可选"]
    ACTION -->|"拒绝"| RJ["POST A-VIS-04 reject<br/>review_note 必填"]
    AP --> RESP{"响应"}
    RJ --> RESP
    RESP -->|"200"| OK["更新成功 Toast<br/>invalidates 预约列表/详情/仪表盘/统计<br/>重新请求 A-VIS-02 取得最新状态"]
    RESP -->|"40901 状态已变化"| C["Dialog 展示服务端错误<br/>刷新 A-VIS-02/A-VIS-01，关闭过期审核入口"]
    RESP -->|"42201"| E["字段错误显示在 review_note<br/>保留 Dialog 供修正"]
    RESP -->|"40301/409/5xx"| O["按错误层显示/保留上下文<br/>不自动重复提交"]
```

补充：审核通过将状态置 `approved` 且**名额仍占用**；拒绝将状态置 `rejected` 并释放对应名额；审核结果通知由后端事务提交后生成（失败不回滚审核，不在前端推断通知生成结果）。到馆登记由 `approved` 调用 `A-VIS-06`，`attended` 实到 `1..party_size`、`no_show` 必须 0，更新为 `completed`；未定义的“修改预约人数/类型”不在界面强行模拟。时长/容量/闭馆日期改动走 Settings 独立接口与冲突处理，不在预约审核弹窗提交。

### 18.4 标本借用审核与实际借出登记

```mermaid
sequenceDiagram
    actor A as 借用管理员
    participant P as BorrowingsPage / Detail / Dialog
    participant M as modules/borrowings
    participant API as Laravel Admin API
    A->>P: 打开借用列表或详情
    P->>API: GET /admin/borrowings 或 /admin/borrowings/{id}
    API-->>P: 申请数量、实际借出、剩余未还、状态、逾期、标本/库存摘要等
    P->>A: 按权限/状态显示审核、取消、借出、归还按钮
    A->>P: 待审核：打开审核弹窗，选择通过/拒绝
    P->>M: POST /admin/borrowings/{id}/approve 或 /reject
    API-->>M: 通过→status=pending_lend（不扣库存）；拒绝→rejected
    M->>P: 成功后刷新详情/列表；通过通知后端提交后生成
    A->>P: 待借出：打开实际借出登记
    P->>M: 校验 actual_quantity>0 等；生成意图幂等键
    M->>API: POST /admin/borrowings/{id}/lend 带 Idempotency-Key
    alt 成功
        API-->>M: status=borrowed, lend_id, 最新库存四计数
        M->>P: 刷新借用详情/列表、标本、库存、仪表盘
    else 40903/42205/40901
        API-->>M: 可借不足/超申请或库存/状态冲突
        M->>P: 展示业务错误，重取详情和库存，不重复提交
    else 超时/连接中断
        M->>P: 写请求结果未确认，提示用户核对/刷新详情；不自动重发
        P->>M: 用户确认后用同幂等键同请求体重试（仅此意图）
    end
    Note over P,API: 借用中/部分归还：POST /admin/borrowings/{id}/returns；damage/lost 必填异常说明；返回剩余/库存/异常；归还全部后通知由后端提交后生成
```

要点：审核通过不等于实际借出，实际借出（`A-BRW-07`）才扣 available、增 borrowed 并写流水；归还（`A-BRW-08`）按好/损/失更新库存与异常并写流水。前端不自行调整库存四计数，也不将 `overdue` 当独立状态；逾期标签用接口 `is_overdue`。重复借出/归还由后端返回 `40901/40902/40906` 等，页面必须展示与刷新，不静默吞掉。

### 18.5 管理员权限控制

```mermaid
flowchart TD
    LOGIN["管理员有效登录"] --> ME["A-AUTH-03 返回 admin/roles/permissions"]
    ME --> P1["Route Guard：聚合路由按 OR 任一子模块查看权限<br/>非聚合路由/子页签按对应查看权限"]
    P1 -->|"否"| E403["403 状态面板"]
    P1 -->|"是"| RENDER["渲染 AppShell + 页面"]
    RENDER --> M["Sidebar：单模块按查看权限；聚合入口仅当至少一个子模块可访问时显示"]
    RENDER --> B["按钮/行操作 PermissionGate 判断权限码"]
    B --> REQ["仍然向 Laravel 发出请求<br/>服务端校验 admin Token + 权限码 + 资源/超级管理员保护"]
    REQ --> DECIDE{"服务端结果"}
    DECIDE -->|"200"| DONE["渲染服务端数据/刷新 Query"]
    DECIDE -->|"401/40101/40102"| EXIT["单例清理会话 → 登录/禁用提示"]
    DECIDE -->|"40301/40303"| DENY["显示无权限/超管保护提示<br/>不自动重试"]
    DECIDE -->|"40909"| PROT["超级管理员保护冲突<br/>显示具体原因并刷新管理员/角色"]
```

**超管矩阵示例**：角色页从 `A-RBAC-08/09/11` 读取固定五角色+权限项；`super_admin` 只显示全选只读（`is_protected_core`/角色 code 判断）；其他四角色矩阵由实际 `permissions` 勾选；保存用 `PUT A-RBAC-10` 完整 `permission_ids`。仅自身 `roles` 含 `super_admin` 的有效管理员看见创建管理员/矩阵保存；服务端返回 `40303` 时前端无权绕过。管理员被改角色、角色权限变化后，各管理员会在下一次 `/auth/me`/受保护 API 响应中更新；不在前端推演他人权限。

**聚合页面与页签补充**：`/content`、`/announcements`、`/users`、`/settings` 按 7.2/8.3 的 OR 规则进入；页签/区域和其数据请求必须独立匹配对应查看权限；路由守卫、侧边栏和页签读取同一权限元数据，服务端接口权限仍是最终边界。

---

## 十九、可维护性与扩展性设计

### 19.1 模块隔离与代码归属

- **业务模块隔离**：`modules/<domain>` 管理自己的 Query/Mutation/表单 schema/展示组件；跨模块复用公共 API 请求、UI 原语与工具，不直接 import 另一个模块的页面；若确实共用实体组件，提升到 `components/business` 并保持 props 明确。
- **页面薄、业务 Hook 适中**：页面负责组合布局/路由参数/弹窗开关；查询和提交编排在模块 Hook，API 协议在 API 文件；避免页面写几十个原始 `useState`/Axios 请求，也避免为每个字段建一层抽象。
- **公共组件先有复用事实再抽象**：只抽在多页面重复的表格/筛选/上传/确认/状态组件，不急着一开始做万能表格；业务专用审核/库存组件放业务侧，避免把业务流程藏进通用组件。
- **依赖方向**：`pages -> modules -> api/utils/types`；`components/common -> ui/types/utils`；`api` 不依赖页面、模块；`store/auth` 不依赖页面；业务组件不导入另一个页面模块。路径/循环依赖可用 TypeScript/ESLint 边界规则或模块代码评审约束（lint 工具未确认，不是新增强制库）。

### 19.2 类型与契约演进

- 类型 `src/types` 按 API 文档模块维护，不直接依赖页面表单类型；API 变更先经由正式需求/API 流程确认，再更新类型/API 适配/相关 UI；不以前端类型反推修改后端。
- 响应字段 `snake_case` 保持；如果局部需要驼峰，适配只放模块层，不两份命名混用。
- API 兼容变化优先集中修改 `src/api/*` 和对应模块 Query/Mutation，避免波及无关联模块；错误码统一经 `utils/error` 映射，业务独特错误在模块/页面扩展处理。
- `api.ts` 公共类型（统一响应/分页/错误）和模块实体类型分层，枚举/状态标签说明在类型旁注明 API 来源。

### 19.3 新增后台页面规范（未来增量）

1. 先核对是否有正式需求/页面规划/API 契约；无 API 或未确认业务规则不得直接新增页面或伪造假接口。
2. 路由加入 `routes` 懒加载与权限元数据；单模块按查看权限控制 Sidebar 导航，聚合页面父路由按任一子模块查看权限（OR）显示/进入，页签/区域独立按对应查看权限判断（7.2/8.3）；保留面包屑/标题，选择独立页或聚合页签策略。
3. 在 `src/api/<module>.ts` 增加 API 函数；`src/types` 增加对应类型；`modules/<domain>` 增加 QueryKey/mutation/hooks；页面/组件实现真实状态/空/错/权限/表单。
4. 复用现有表格、分页、确认、Toast、StatusBadge、Form Field、Upload 组件与设计 token；必要时扩展公共组件而非每页重造。
5. 确认响应字段、错误码、权限码、后端校验映射；按可用权限/三态/文件规则测试；不手动修改旧 API 契约。

### 19.4 推荐用而不用的扩展机制

- **推荐**：TypeScript 类型、模块目录约定、API层集中适配、QueryKey约定、轻量公共组件、ESLint/Prettier（工具是否采用待确认）帮助一致性和静态检查。
- **不引入**：微前端、模块联邦、插件注册系统、复杂动态表单设计器、服务端渲染/Next.js、多租户、按学院/部门的复杂数据范围权限；本期不需要，增加本科毕业设计维护成本。

---

## 二十、待确认事项、风险与资料差异

### 20.1 待项目负责人/复审确认事项

| 编号 | 待确认事项 | 当前状态与建议 | 影响 |
|---|---|---|---|
| Q-01 | React 及配套技术（TypeScript、Vite、Tailwind CSS、React Router、TanStack Query、Axios、React Hook Form、Zod、Lucide React）是否正式采用 | **已于 2026-12-19 冻结采用**：整套采用推荐组合（React 19 + TS 5.x + Vite 6 + Tailwind CSS 4 + shadcn/ui + React Router 7 + TanStack Query 5 + Axios 1.x + React Hook Form 7 + Zod 3 + Lucide React） | 工程初始化依赖与目录规范已锁定 |
| Q-02 | 是否采用 TypeScript 及相关版本/tsconfig | **已冻结采用 TypeScript 5.x（strict 模式）** | 统一 API 类型与表单 Schema |
| Q-03 | “保持登录状态”实际语义与 Token 存储方式 | **已定稿**：勾选“保持登录状态”存 `localStorage`，未勾选存 `sessionStorage`；启动/刷新均以 `A-AUTH-03` 为准，登出/401 清空两处存储；无 Refresh Token，配合 XSS 白名单清洗与 CSP 防护 | 认证与请求层可直接按此实现 |
| Q-04 | `must_change_password=true` 的首次登录强约束 | **已定稿**：前端路由守卫强拦截其他后台路由，仅允许改密（`A-AUTH-04`）与退出（`A-AUTH-02`） | 首次登录路由与操作边界明确 |
| Q-05 | 操作日志/通知查询在后台是否有独立原型入口 | **已定稿**：日志沿用 `web_6` 页签；22 个 Web 原型无独立通知页，本期前端不新增独立通知查询页（预留扩展位，后台 `A-NOT-01~03` 保持接口就绪） | 避免超出 22 页原型范围 |
| Q-06 | 仪表盘/统计图表的具体展示库或原生实现 | **已定稿**：优先使用轻量原生 SVG 或单一图表库（Recharts），严格绑定 `A-STAT-01/02` 真实字段 | 依赖体积可控、无假数据 |
| Q-07 | `content` 正文格式（纯文本/Markdown/HTML）与对应安全渲染/编辑器 | **已定稿（三端统一）**：采用**受限安全 HTML**——Web 端提供基础排版编辑器，Laravel 后端入库前执行严格白名单清洗（防 XSS），小程序端使用 `<rich-text>` 渲染 | 文章/公告/活动正文三端契约闭环 |
| Q-08 | 公共图片最终存储 URL 返回方式与媒体上传失败清理 | **开发期已定稿**：后端开发期采用本地 `public` 盘返回 `image_url`，生产可平滑切换对象存储；前端始终按 API 返回字段渲染，不自行拼域名 | 预览、失效图、孤儿文件处理 |
| Q-09 | 字体授权与加载、图标库是否采用 Lucide/本地字体 | **已定稿**：图标库统一采用 `Lucide React`；字体采用系统无衬线/等宽回退栈（禁外链 Google/Material CDN），按需可自托管开源子集 | 设计一致性、网络可用性/包体 |
| Q-10 | 管理员账号显示的掩码/联系字段、重置密码初始密码安全告知方式 | 接口返回掩码字段；重置成功只返回状态/token 数，原型成功文案不应明文显示密码 | 安全展示/管理员交接流程 |
| Q-11 | 隐藏/未落地原型能力的处理（导出、预览效果、新增/删除角色等） | **已拍板裁决**：以正式 API 基线为准，本期隐藏新增/删除角色弹窗、导出按钮、文章预览与结构化关联标本卡片（见 20.3 `D-01 ~ D-03`） | 消除需求/原型与 API 验收争议 |
| Q-12 | 开发/体验/正式环境 API 地址、跨域/CSP、静态部署路径 | 开发期通过 `.env` 配置 `VITE_API_BASE_URL`（本地联调走 Vite 代理或 Laravel CORS 白名单）；生产 CloudBase 部署参数延后至部署阶段 | 联调/构建配置/安全策略 |

### 20.2 前端架构风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| API 契约字段多/状态多，前后端各自手写类型漂移 | 页面字段错误/联调反复 | 按 API 文档维护 `types/api`，以 `*_label` 展示，接口联调回归；变更走正式流程 |
| `admin` Token 失效/多请求同时 401、跨标签页会话 | 重复跳转/弹窗/短暂闪现 | 单例退出状态/de-dupe，统一拦截，清理 Query 缓存，不自动重放；跨标签页同步可作为 app 确认项 |
| 依赖 shadcn/ui 但没有锁定 Tailwind/Radix 配置 | 视觉和交互不统一 | 在确认 Tailwind/shadcn 后集中 `components/ui`/token；不为每个页面重做主题 |
| 私有附件 URL 落入浏览器缓存/日志/截图 | 借用证明隐私泄露 | 仅在内存/临时 Blob 查看，不持久化、不写日志/Error report；点击按需获取；仅明确签名过期时按本次查看最多重取一次，遵循访问方式区分 |
| 库存/审核/借还并发后客户端旧数据误操作 | 后端拒绝/用户困惑 | 展示服务端最新数据；提交失败展示 409/422 具体错误并 refetch；不本地重算库存/状态；关键操作按需幂等键与手工重试 |
| 富文本/XSS 或插图注入 | 安全问题 | 确认 `content` 格式，渲染时清洗/白名单；不使用 `dangerouslySetInnerHTML` 原样渲染未可信内容 |
| 无正式 Toast/Dialog/表格复用，各页体验割裂 | 可维护性降低 | 公共组件层和设计 token 约束；业务专属复杂弹窗放业务组件 |
| 过度等待/未确认的重试造成重复写 | 重复记录/重复文件 | 除支持幂等且同意图外禁止自动重试写操作；上传不自动重放；按用户确认 |

### 20.3 原型与需求/API 的差异登记（只记录，不修改原型/基线）

| 编号 | 位置 | 原型/现有资料表现 | 正式基线及 Web 架构处理 |
|---|---|---|---|
| D-01 | `web_14` “新增/编辑系统角色”“删除角色”“保存角色”；`web_6` 角色管理相关 | 原型显示“新增系统角色”、删除角色弹窗及“新增/编辑”动作等，像可自定义角色 | **【2026-12-19 最终拍板】** 以 DB/API 固定五类角色基线为准，`A-RBAC-08` 仅返回固定角色，不提供角色新增/删除接口；Web 端隐藏新增/删除角色弹窗，仅展示固定角色、成员分配与权限矩阵调整（`super_admin` 权限矩阵只读全选） |
| D-02 | `web_2` “导出台账”；`web_3` “导出预约数据”；`web_4` “导出借用记录”等 | 原型有导出按钮 | **【2026-12-19 最终拍板】** 本期不包含数据导出功能（107 个后台 API 无导出接口），开发时隐藏原型中的导出按钮、不伪造客户端导出；如需导出留待二期正式变更 |
| D-03 | `web_13` “预览效果”；`web_12/web_13` 结构化“关联馆藏标本”卡片/选择区 | 原型显示文章预览和关联标本 | 第四阶段无预览接口；`A-ART` 明确禁止提交关联标本字段，数据库无文章-标本关联；Web 不显示/不实现这些字段或伪造功能；正文只按 API `content` 展示/编辑，关联标本以普通文字为准 |
| D-04 | `web_19` “团体预约（生态2301班）”、`web_3/web_4` 团体相关提示/字段 | 预约原型显示团体类型/团体人数 | 正式需求/数据库/API 不区分个人/团体预约，无团体类型字段；只展示/提交 `party_size`、联系人等既有字段；`A-VIS-06` 到馆人数规则按 `party_size` |
| D-05 | `web_6` 用户身份显示“在校学生”、`web_22` 专业/学院等示例 | 原型出现“专业”“生态学”等静态示例，身份展示中文可能不一致 | 数据库 `users` 只有 `college` 无专业字段；`identity_type` 固定 `student/teacher/other_campus`，中文统一为**“学生/教师/其他校园人员”**（对齐需求文档与原型）；不新增专业字段，展示以接口 `identity_type_label` 为准 |
| D-06 | `web_12` 借出/归还弹窗、`web_19`/`web_20` 等 | 原型有“确认借出并扣减库存”等静态演示数值、文案；个别示例包括团体/历史超量 | API 契约状态/数量/库存以真实服务端响应为准；原型数字是演示示例不作硬编码、参考业务语义，实际公式/上限由 API（如 40903/42205、40906、42207）判定；借出/返还展示 `actual_quantity/remaining/status` 字段 |
| D-07 | `web_21` 到场操作/活动报名名单 | 原型可能直接展示操作按钮 | 正式 API 要求仅已通过且活动结束后可登记 `attended/no_show`，`attended/no_show` 均保留占用；Web 按钮按状态+权限+接口返回显示，不用静态按钮模拟不可用状态 |
| D-08 | `web_17` 修改密码提示与会话过期 | 原型为通用异常状态集；无完整登录检查接口行为 | 修改密码实际调用 `A-AUTH-04` 三字段；会话过期由 40101 全局处理；403 由 40301/40303 后端最终校验；原型中静态 403 文案不是业务权限表 |
| D-09 | `web_1` 仪表盘的统计示例、“分类浏览量占比”“活动报名趋势”等 | 含静态指标数字/图表假数据，个别维度超出简单机柱状图 | 仪表盘仅展示 `A-STAT-01`/`A-STAT-02` 实际返回字段与可支持 domain/group_by 指标；不改变 `borrow_quantity` 口径（默认 `actual_lent_quantity`），无接口的显示项降级为不展示/待确认，不前端伪造趋势 |
| D-10 | `web_16` 侧边栏文字“系统与时段设置”；其他原型顶部显示“陈馆长（超级管理员）”固定徽标 | 静态管理员名/角色/文案为演示内容 | 真实顶部显示当前 `/auth/me` 的管理员姓名/角色/权限菜单；侧栏菜单采用需求/页面规划“系统设置”；默认权限不因原型超级管理员演示文字改变 |
| D-11 | `web_18` 弹窗字段“入库来源说明”等；`web_2`/`web_5`/`web_10` 等静态分类/状态示例 | 原型静态字段标签/值可能与 API 参数名、枚举不一致；推断如只写部分字段 | 所有请求字段必须按第四阶段 API 定义/数据库字段映射；页面展示接口 label；无法确认的附加标签/来源字段不自行增加后端字段，按 API 验证 rename/注释，未确认项列入 Q-11 |
| D-12 | `web_11` 标本表单“库存与借用权限” | 原型可能有可编辑的库存可借数输入框 | `A-SP-04` 修改标本档案不得提交库存四计数/display_status；库存字段只读展示四计数，实际调整走 `A-INV-03/04`，上下架走 `A-SP-05`，不得在编辑档案里伪造库存修改 |
| D-13 | `web_14` 权限矩阵/角色编辑 | 原型有静态角色/权限可能不是 API 权限项全集 | `permissions` 只来自 `A-AUTH-03` 和 `A-RBAC-11`；矩阵列/行按 `permissions` 项动态组织，不硬编码五角色完整权限表；超管核心权限只读 |
| D-14 | `web_6` 等搜索/页签显示全局搜索框对所有页签、重置密码/导出等 | 静态搜索框也许没有 API 参数；重置密码原型可能演示弹窗 | 搜索仅发送当前 API 支持的 `keyword` 等参数；重置密码只调用 `A-RBAC-06` 且不回显明文；不存在接口的功能不新增后台自定义功能 |

> 以上差异不改变需求/数据库/API；Web 实现以正式需求、31 表、107 个后台 API 和已定稿架构为准。若项目负责人要求实现导出/预览/角色自定义等原型项，必须先经正式需求/API/数据库设计变更流程，不在本次架构中私自扩展。

---

## 二十一、架构总结与完成状态

### 21.1 关键架构决策总结

| 决策 | 结论 |
|---|---|
| 前后端关系 | Web 是独立 React + shadcn/ui SPA，只经 HTTPS 调 Laravel `/api/v1/admin`，不直连 PostgreSQL/对象存储 |
| 技术基线 | React + shadcn/ui 已确认；TypeScript/Vite/Tailwind/React Router/TanStack Query/Axios/React Hook Form/Zod/Lucide React **推荐待确认**，非强行定稿 |
| 分层 | 入口→路由→页面→模块业务 Hook→API HTTP 层→工具/类型；通用 UI 与业务组件分离，避免庞杂 `components` |
| 页面与路由 | 依据 22 个 Web 原型梳理为列表/详情/表单路由与弹窗；22 个原型全覆盖，不新增业务功能或页面，聚合页/独立路由遵循需求 |
| RBAC | 后端为最终权威；前端基于实际 `permissions` 做菜单/路由/按钮控制；超级管理员矩阵只读全选、保护操作只对实际 super_admin 展示，409/403 照实呈现 |
| 认证 | 独立 `admin_users`/`admin` Token；按最终确认的会话存储策略保存（具体方式待确认；内存刷新不恢复、session/local 均可被 JS 读取）；刷新后如读到 Token 以 `A-AUTH-03` 校验恢复；40101/40102 单例清理与跳转；不假设 Refresh Token 或游客降级 |
| API/状态 | 每请求归一化响应/错误/分页/上传下载；服务端数据由 TanStack Query，少量全局会话状态由轻量 Auth Store；页面/表单局部，不引入重型全局状态库 |
| 表单/文件 | RHF+Zod 推荐用于表单前端预检与字段映射，Laravel 最终校验；公共图片与私有证明严格分开，私有短期 URL 不持久化/不写日志；标本新建后上传图集，A-MEDIA-01 先上传公共图片 |
| 视觉 | Botanical Herbarium token 落地到设计系统 → shadcn/ui 主题/组件；保留原型的布局与色彩体系，不重新设计 UI，不依赖原型 CDN |

### 21.2 完成清单（本次文档工作）

- [x] 阅读需求、设计系统、22 个 Web HTML 原型、第一至三阶段数据库报告、第四阶段 API、复审与修订记录、整体与小程序架构、技术栈统一修订报告。
- [x] 完成 22 个 Web 原型的逐页梳理（`web_1`～`web_22`）和差异登记。
- [x] 明确 React + shadcn/ui 已确认，9 项配套技术推荐/待确认及替代方案。
- [x] 完成总体架构、前端分层与目录、路由、RBAC、登录/Token、API、状态、组件、表单、图片附件、错误、页面交互、UI 设计、关键流程、维护性、待确认事项文档。
- [x] 不修改任何需求/数据库/API/其他已定稿架构/原型文件；不编写代码、不开展 Laravel 后端与部署架构。

### 21.3 文档完成状态

本文档完成第五阶段第三项“Web 管理后台架构设计”。按任务要求，不自行宣布正式定稿，等待 ChatGPT 独立复审。未开展 Laravel 后端专项架构、CloudBase 部署架构或微信小程序架构调整。
