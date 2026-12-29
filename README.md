# 声悦 - NarratorAI

> 一个有记忆、有性格、会成长的 AI 情感陪伴系统

![栗栗、云朵和阿澈的 3D 手办形象](images/figure-gallery.png)

首页可以直接试用 **栗栗（猫耳）、云朵（兔耳）、阿澈（熊耳耳机）**。左右拖动手办可以旋转，轻点会挥手，点击「换表情」预览不同心情。键盘也可以用左右方向键旋转、回车或空格挥手。预览无需模型密钥。

在聊天页点击头像或「更换形象」可以给已有伙伴换装。名字、性格、好感度和记忆保持不变，选择「原头像」可以切回旧照片或表情。聊天页顶部的立方体按钮可以收起手办。设备不支持 WebGL 2 时自动显示静态形象。

## 快速开始

在 [Node.js](https://nodejs.org/) 环境中，打开项目根目录，运行以下命令。

```bash
npm install
npm run dev
```

打开终端显示的地址，默认是 [http://localhost:3000](http://localhost:3000)。先试着让栗栗挥手，再点「逛小屋」换成雨天。走到这里无需填写密钥，也无需单独启动后端。

| 接下来想试什么 | 需要准备什么 |
| --- | --- |
| 和伙伴聊天 | 选好形象，在初始设置填写[模型配置](#本地大模型配置)。对话会发送给你配置的服务。 |
| 听写或轮流通话 | 先完成聊天设置，再允许麦克风访问。浏览器需支持语音识别，通话还需本机中文朗读音色。详见[语音通话和听写](#语音通话和听写)。 |
| 在声音中心合成或设计声音 | 单独配置 [MiMo 语音代理](#可选语音代理配置)。普通通话无需这一步。 |

**聊天前请留意**　删除消息或会话会同步清理对应的近期上下文。其他消息、已生成的摘要和角色事实仍可能包含相关内容，并在后续请求中发给模型。试用时建议用虚构的名字和经历。参见[记忆系统](#记忆系统)。

## 陪伴小屋

![栗栗的陪伴小屋](images/room.png)

首页点「逛小屋」即可预览，选好伙伴后继续创建，刚刚布置的小屋会一起保存。已有伙伴从聊天页点「小屋」或在侧边栏点「陪伴小屋」进入。每个伙伴分别保存晴日、雨天或星夜场景、台灯开关和桌上摆件。使用原头像或设备不支持 WebGL 2 时可以切换三种静态背景，灯和摆件固定。

小屋、聊天、驾驶模式共用同一段聊天记录。在小屋点铃铛，或打开「设置 → 关心提醒」，可以给当前伙伴设置一次性或每天重复的提醒。提醒按设备本地时间计算，在聊天、伙伴或已创建伙伴的小屋页面显示。关闭网页期间不会发送系统通知，重新打开后会补提醒。点「聊聊」只会填入草稿。

## 语音通话和听写

- 在聊天页点输入框旁的麦克风，选择「开始听写」。识别结果会填入输入框，编辑确认后再发送。
- 在聊天、小屋或驾驶页点「语音通话」，阅读提示后点「开始通话」。双方轮流说话。每说完一句，识别出的文字会自动发给已配置的模型，伙伴读完回复后会重新开麦。点「暂停」或切到后台会停止收音和朗读，点「继续」会重新开麦。挂断前已发出的消息仍可能收到回复。
- 通话需要浏览器支持中文语音识别、麦克风权限和本机中文朗读音色。建议使用本机 localhost 或 HTTPS。识别可能使用浏览器厂商的在线服务。应用在聊天记录中保存文字，不保存麦克风录音。通话朗读使用本机中文语音，与声音中心的 MiMo 服务分开。
- 聊天页点扬声器可朗读最新回复。在设置中可关闭语音播放，或单独开启「自动朗读聊天回复」，后者默认关闭。

## 设计理念

角色在对话中逐步成型（量子态坍缩），好感度随互动增长，记忆跨会话保留。
- **量子态角色生成** — 种子只给「轴」不给「点」，角色通过对话自然坍缩出完整人格（代码层硬约束：validator 拒绝 + 强制清空，物理隔离量子态泄漏）
- **大五人格系统** — L2 层 Big Five（开放性/尽责性/外向性/宜人性/神经质），OCEAN 标准排序，心理学理论支撑
- **五维度关系系统** — L3 层（信任感/安全感/亲密感/依恋度/占有欲），动态积分制 0-100
- **三阶段调制** — `effective_Δ = raw_Δ_enum × l2_factor × mood_factor`，枚举化防幻觉
- **压力系统** — 独立短期状态，通过 mood_factor 影响所有关系维度变化
- **情绪深度** — emotionHistory / emotionalMemories / moodFactors，情绪驱动行为
- **角色卡系统** — characterCard 统一数据源，6 类量子态动态 KV（身份/外形/性格/喜好/心事/习惯），成就驱动收集
- **世界观同步** — 天气基于 wttr.in 查询并 15 分钟缓存，节日感知覆盖 16 个固定节日 + 4 个农历节日，时间强制 Asia/Shanghai 时区（7 时段 + 精确小时），位置在首次提到城市时量子态坍缩
- **五种开场策略** — 情绪宣泄 / 感官分享 / 薛定谔提问 / 假装发错 / 观测者静默，脚本随机分配
- **记忆系统** — `characterCard` 统一数据源，`sessionSummaries` 最近 5 次 session 摘要，`recentContext` 最近 10 条对话记录（5 轮完整上下文），`emotionalMemories` 长期情绪记忆
- **语音** — 浏览器识别和本机中文朗读。声音中心可另行配置 MiMo TTS
- **图片** — Agent 直接调用 image-api，gpt-image-2 生成 + 参考照片 edit API
- **表情包** — tangdouz API 免费表情包搜索，情绪驱动
- **游戏化** — 18 个成就 + 6 张角色卡成就，好感度系统（0-1000），每日任务，收集系统
- **Cheat 模式** — `cheat on/off` 控制信息展示（回合小结、聊天建议、详细总结）
- **Debug 模式** — `debug on/off` + 丰富的调试命令

> 本前端使用本地模型配置，支持结构化对话、关系变化和记忆更新。部分设计需要配合 Hermes Agent 和 Telegram 使用。

## 核心机制

NarratorAI 的聊天体验已经迁移为“结构化回合 + 状态结算”模型。它本质上仍是聊天页，但每一轮聊天不再只是展示模型文本，而是走完整的角色状态机：

```
用户消息 → 构造状态 prompt → 模型输出 TurnResult JSON → 校验/兜底 → 显示 visibleText → 结算关系/记忆/角色卡
```

### 核心原则：量子态

> 没有提及就是无限可能，一旦提及，则立刻限定。

角色不会在创建时被一次性写死。创建时只确定人格轴、关系初值和开场策略，身份、喜好、心事、习惯等信息会在对话中自然出现，并通过结构化回合结果写入角色卡。

- **未提及不固定**：模型不能为了丰满人设而凭空写年龄、职业、故乡、秘密、口头禅。
- **提及后坍缩**：只有当角色在 `visibleText` 中自然说出信息，才允许同步进入 `characterCardUpdate`。
- **已知信息保持一致**：已揭示事实会进入后续 prompt，防止角色前后矛盾。
- **程序层校验**：关系变化只接受枚举值；非法字段会被重置为 neutral，避免模型幻觉直接污染状态。

### 四层状态架构

| 层级 | 名称 | 说明 |
|------|------|------|
| L1 | 角色卡层 | 身份、喜好、心事、习惯等量子态字段，随对话坍缩 |
| L2 | 人格层 | Big Five 和人格原型，决定角色表达方式和关系变化敏感度 |
| L3 | 关系层 | trust / security / closeness / neediness / possessiveness，0-100 动态积分 |
| L4 | 记忆层 | revealedFacts、sessionSummaries、emotionalMemories，跨会话保留 |

### 世界观同步

世界状态作为环境上下文进入系统提示词，不要求角色机械播报，而是让角色在对话中自然感知。

- **天气**：基于 `wttr.in` 按坍缩城市查询，结果写入世界状态并在浏览器本地缓存 15 分钟，避免每轮对话重复请求。
- **节日**：内置 16 个固定公历节日，以及春节、元宵、端午、中秋 4 个农历节日。
- **时间**：强制使用 `Asia/Shanghai` 时区，提供 7 个时段（清晨/早上/中午/下午/晚上/深夜/凌晨）和精确小时。
- **位置**：初始保持量子态；当用户首次提到城市时坍缩为确定城市，后续天气和环境描述依赖该城市。

### 记忆系统

进入聊天页的「关系档案 → 角色卡」，点选一条事实、情绪记忆或会话摘要，可以更正或确认忘记。操作前请核对含相同原文的关联项，取消勾选即可保留。选中的聊天消息仍可在本机查看，后续聊天和摘要将跳过它。系统不会识别所有近义说法，也无法撤回已经发出的请求。

当前实现里的记忆分层是：

- `characterCard`：角色信息的统一数据源，身份/喜好/心事/习惯等量子态字段逐步坍缩。
- `sessionSummaries`：每完成 5 轮对话，后台会额外调用一次已配置的模型，汇总最近 5 轮文字，保留最近 5 份摘要。模型服务可能按用量收费。
- `recentContext`：保留最近 10 条对话记录，也就是 5 轮完整上下文。
- `emotionalMemories`：长期情绪记忆，保留更长历史用于情绪连续性。

### 结构化回合输出

模型每轮需要返回 JSON，而不是自由文本。前端只展示 `visibleText`，其余字段用于状态结算。

```json
{
  "analysis": "简短分析这句话如何影响关系",
  "visibleText": "角色真正回复给用户看的文字",
  "currentEmotion": "happy|sad|angry|surprised|fearful|neutral|loving|excited|anxious|grateful",
  "stateDelta": {
    "trust": "neutral",
    "security": "minor_increase",
    "closeness": "minor_increase",
    "neediness": "neutral",
    "possessiveness": "neutral"
  },
  "stressDelta": "neutral",
  "shortTermUpdate": {
    "emotionTrigger": "被用户关心",
    "interactionTrend": "关系升温"
  },
  "memoryUpdate": {
    "revealedFactsAdd": [
      { "category": "preference", "content": "喜欢雨天窝在家里" }
    ],
    "emotionalMemoriesAdd": [
      { "content": "用户在她疲惫时安慰她", "emotion": "grateful", "intensity": 3 }
    ],
    "lastSummary": "用户关心了她的状态"
  },
  "characterCardUpdate": {
    "identity": {},
    "preferences": { "likes": ["雨天窝在家里"], "dislikes": [] },
    "innerWorld": [],
    "habits": []
  }
}
```

### 关系结算

关系变化使用 CyberPersona 的枚举化 delta，避免模型直接输出任意数字：

| 枚举 | 原始分值 | 使用场景 |
|------|----------|----------|
| `major_decrease` | -10 | 严重背叛、重大冲突、发现谎言 |
| `minor_decrease` | -3 | 小失望、轻微误解、冷落 |
| `neutral` | 0 | 普通闲聊、信息交换、无明显影响 |
| `minor_increase` | +3 | 关心、记住小事、普通支持 |
| `major_increase` | +10 | 关键承诺、深层情感支持、重要时刻陪伴 |

实际结算不是简单加减，而是：

```txt
effective_delta = raw_delta × personality_factor × mood_factor
```

- **raw_delta**：模型选择的枚举值。
- **personality_factor**：Big Five 调制，例如高神经质会更容易放大安全感和占有欲变化。
- **mood_factor**：压力调制，压力高时负面变化更强，正面安慰效果会变弱。

### 本地大模型配置

首次选择伙伴后会引导用户填写大模型配置，也可以之后在 **设置 → 大模型配置** 中修改。配置保存在当前浏览器的 `localStorage`。导出备份不包含模型密钥，导入时保留本机的整组模型配置。备份仍包含聊天记录，请妥善保管。

支持两类接口：

| API 格式 | 适用服务 | 调用路径 |
|----------|----------|----------|
| MiMo / Messages | MiMo、Anthropic Messages 兼容服务 | `/v1/messages` |
| OpenAI Compatible | OpenAI、兼容 OpenAI Chat Completions 的服务 | `/v1/chat/completions` |

Base URL、API Key 和模型名都是必填项。项目不再内置默认对话模型，也不会自动使用本地代理。

<div align="center">

![欢迎页面](images/welcome-3d.png)

</div>

## 页面预览

### 聊天界面

| 基础聊天 | 表情包互动 | 好感度面板 |
|:---:|:---:|:---:|
| ![聊天页面](images/chat-sticker.png) | ![表情包](images/chat.png) | ![好感度](images/chat-relationship.png) |

### 任务与角色

| 每日任务 | 角色卡片 | 新发现 |
|:---:|:---:|:---:|
| ![每日任务](images/chat-tasks.png) | ![角色卡片](images/chat-character.png) | ![新发现](images/chat-discovery.png) |

### 成就系统

| 成就面板 |
|:---:|
| ![成就面板](images/chat-achievements.png) |

### 其他页面

| 伙伴管理 | 声音中心 | 设置 |
|:---:|:---:|:---:|
| ![伙伴管理](images/companions.png) | ![声音中心](images/voice.png) | ![设置](images/settings.png) |

## 功能特性

- **多角色陪伴** — 男友、女友、好友、导师等多种陪伴角色，自由设定人设
- **AI 智能对话** — 使用用户配置的大模型服务，支持上下文记忆，自然流畅
- **情绪表情包** — AI 回复时自动匹配情绪关键词，搜索并展示对应表情包
- **语音互动** — 支持单句听写、朗读最新回复和轮流语音通话。手办在朗读时会做说话动作。
- **声音克隆** — 上传音频文件，AI 学习并克隆该声音
- **声音设计** — 通过文字描述生成独特声音
- **伙伴管理** — 独立管理页面，展示所有伙伴卡片、好感度、消息统计
- **好感度系统** — 互动提升好感度，解锁成就与特殊对话
- **成就与收集** — 聊天过程中解锁成就，获得收集品
- **日期分隔线** — 不同日期消息之间显示今天、昨天、具体日期标签
- **快捷回复** — AI 回复后显示 2-3 个上下文相关的快捷回复按钮
- **消息操作** — 右键/长按消息弹出菜单，可复制文本或删除消息
- **自动调整输入** — 输入多行时自动变高，最多 5 行
- **回到底部** — 向上滚动时右下角浮动按钮，点击平滑滚回
- **深色/浅色主题** — 自适应主题切换
- **个性化记忆** — 记住你的喜好和重要时刻

## 技术栈

| 分类 | 技术 |
|------|------|
| 框架 | React 18 + TypeScript |
| 构建 | Vite 5 |
| 样式 | Tailwind CSS 3 |
| 状态管理 | Zustand |
| 动画 | Framer Motion |
| 3D 手办 | Three.js，按需加载。头像和静态预览位于 `public/figures/` |
| 图标 | Lucide React |
| 路由 | React Router 6 |
| AI 接口 | 用户配置的大模型服务 / 可选 MiMo TTS 与声音克隆 |

## 聊天配置与构建

### 首次配置大模型

首次打开首页后选好手办，点击下方的选择按钮。初始设置的第一步需要填写以下信息。

- API 格式：`MiMo / Messages` 或 `OpenAI Compatible`
- Base URL
- API Key
- 模型名

配置会保存在当前浏览器本地，不会提交到仓库。Base URL、API Key 和模型名必须同时填写后才能进入对话流程。

### 可选语音代理配置

语音合成、声音克隆和声音设计可以通过本地 Vite 代理调用 MiMo TTS。首次配置时，将项目根目录的 `.env.example` 复制为 `.env`。已有 `.env` 时在原文件里设置以下变量。

```env
VITE_MIMO_AUTH_TOKEN=你的MiMo API Key
```

保存后重新运行 `npm run dev`。`.env` 已加入 `.gitignore`，请勿分享密钥。配置语音代理后，文字聊天仍需单独填写模型配置。

### 构建生产版本

```bash
npm run build
```

构建产物在 `dist/`。Vite 的开发代理不会随静态文件一起部署。若线上需要声音中心，请另行配置[语音代理路径](#可选-mimo-语音-api)。

## 项目结构

```
src/
├── figures/             # 手办目录、模型和动作
│   ├── catalog.ts         # 形象名称、配饰和文案
│   ├── model.ts           # 人物几何体、关节、材质
│   ├── room.ts            # 小屋、天气与家具
│   └── stage.ts           # 场景、情绪动作和资源回收
├── components/          # 通用组件
│   ├── FigureStage.tsx    # 手办交互与静态预览
│   ├── VoicePanel.tsx     # 听写与通话面板
│   ├── CareReminders.tsx  # 定时关心提醒
│   ├── FigurePicker.tsx   # 形象选择
│   ├── CompanionAvatar.tsx # 列表头像
│   ├── Layout.tsx         # 页面布局
│   ├── Sidebar.tsx        # 侧边导航栏
│   ├── AffectionDisplay.tsx  # 好感度展示
│   ├── RelationshipPanel.tsx # 关系面板
│   ├── AchievementToast.tsx  # 成就提示
│   └── CollectionToast.tsx   # 收集品提示
├── hooks/               # 自定义 Hooks
│   ├── useCompanionSession.ts # 会话初始化与发送状态
│   ├── useChatTurn.ts     # 三个页面共用的对话发送、重试与记忆更新
│   ├── useVoiceCall.ts    # 麦克风、识别、轮流对话
│   ├── useReadAloud.ts    # 本机中文朗读
│   ├── useAudio.ts        # 音频播放
│   ├── useRecorder.ts     # 录音
│   ├── useSticker.ts      # 表情包搜索
│   └── useTheme.ts        # 主题切换
├── pages/               # 页面
│   ├── WelcomePage.tsx    # 欢迎页
│   ├── SetupPage.tsx      # 初始设置
│   ├── ChatPage.tsx       # 聊天主界面
│   ├── RoomPage.tsx       # 陪伴小屋
│   ├── DrivePage.tsx      # 驾驶模式
│   ├── CompanionsPage.tsx # 伙伴管理
│   ├── SettingsPage.tsx   # 设置
│   └── VoicePage.tsx      # 语音设置
├── stores/              # 状态管理
│   └── useAppStore.ts     # 全局状态 (Zustand)
├── types/               # TypeScript 类型
│   └── index.ts
├── utils/               # 工具函数
│   ├── api.ts             # 通用 API
│   ├── mimo.ts            # MiMo API 客户端
│   ├── modelConfig.ts     # 大模型配置校验和规范化
│   ├── characterAnalyzer.ts # 角色、关系、情绪、成就分析
│   └── turnEngine.ts      # CyberPersona 结构化回合协议与状态结算
├── App.tsx
├── main.tsx
└── index.css
```

## API 接口

### 对话模型 API

聊天模型只使用用户在初始设置或设置页填写的本地配置。项目不提供内置默认模型。

| 格式 | 路径 | 说明 |
|------|------|------|
| MiMo / Messages | `/v1/messages` | 兼容 MiMo、Anthropic Messages 风格服务 |
| OpenAI Compatible | `/v1/chat/completions` | 兼容 OpenAI Chat Completions 的服务 |

### 可选 MiMo 语音 API

| 功能 | 代理路径 | 目标路径 | 模型 |
|------|----------|----------|------|
| 语音合成 | `/mimo-tts/v1/chat/completions` | `/v1/chat/completions` | mimo-v2.5-tts |
| 声音克隆 | `/mimo-tts/v1/chat/completions` | `/v1/chat/completions` | mimo-v2.5-tts-voiceclone |
| 声音设计 | `/mimo-tts/v1/chat/completions` | `/v1/chat/completions` | mimo-v2.5-tts-voicedesign |

### 表情包 API

| 功能 | 代理路径 | 说明 |
|------|----------|------|
| 搜索表情包 | `/sticker/a/biaoq.php` | 根据关键词搜索，返回 JSON 数组 |

## 使用流程

1. 在 **欢迎页面** 预览并选择伙伴形象
2. 进入 **初始设置**，先填写大模型配置
3. 设定昵称和陪伴关系，确认形象、名字与性格
4. 进入 **聊天界面**，可点选开场白，编辑后手动发送
5. 普通聊天收到有效的结构化回合后，结算关系、记忆、角色卡和成就。失败时可在应用内检查设置后返回重试，刷新或关闭网页会清除待重试的内容
6. 通过 **伙伴管理** 页面查看所有伙伴的好感度和消息统计
7. 在 **设置** 中调整昵称、切换主题、修改模型配置或管理声音配置

## 许可证

[MIT License](LICENSE)

Copyright (c) 2026 念安@dandan1232
