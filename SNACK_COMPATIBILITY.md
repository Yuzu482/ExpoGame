# Snack 兼容说明

本分支（`snack`）是 ExpoGame 面向 [Expo Snack](https://snack.expo.dev) 的发布分支。
`master` 保持 expo-router 与全精度素材不变，两边共用 `src/` 下的同一套代码。

## 架构

Snack 没有文件路由，入口固定是根目录的 `App.js`。因此本项目引入了一层可移植的导航：

```
src/nav/route.ts     # navigate / replace / back + 一个极小的路由栈
src/AppRoot.tsx      # GestureHandler / SafeArea / Paper provider 外壳，两个入口共用
src/screens/*.tsx    # 全部界面主体（Splash / MainMenu / Difficulty / Saves / ExplorePlay）
src/SnackApp.tsx     # Snack 宿主：读 useRoute() 渲染对应 screen
App.js               # Snack 入口
app/*.tsx            # expo-router 路由壳，只做转发；_layout.tsx 把 nav 层桥接到 expo-router
```

界面代码**不再直接 import `expo-router`**。它们调用 `src/nav/route.ts` 的
`navigate` / `replace` / `back`：

- **本地 expo-router**：`app/_layout.tsx` 在模块加载时通过 `setNavAdapter()` 注册适配器，
  所有调用转发给 `expo-router`，文件路由、深链、原生返回手势行为不变。
- **Snack**：`app/_layout.tsx` 根本不会被加载，没有适配器，调用落到 `route.ts`
  自带的路由栈上，`SnackApp` 据此渲染。Android 实体返回键在 `SnackApp` 里接到同一个 `back()`。

新增路由时同步改三处：`RouteName` 联合类型、`app/_layout.tsx` 的 `HREF` 表、
`SnackApp` 的 `renderRoute` switch。

## 本分支与 master 的差异

| 项 | master | snack |
| --- | --- | --- |
| `package.json` `main` | `expo-router/entry` | `App.js` |
| 导入路径 | `@/*` 别名（tsconfig paths） | 全部相对路径（**Snack 不读 tsconfig**） |
| 音效 | 7 个 96 kHz/24-bit 立体声 WAV，约 13.5 MB，文件名含空格 | 7 个 44.1 kHz 单声道 96 kbps MP3，共 240 KB，ASCII slug 文件名 |
| BGM | 3 个 160 kbps MP3，6.8 MB | 3 个 96 kbps MP3，4.1 MB |
| 探索贴图 | 1024² 全色深 PNG，4.6 MB | 1024² 256 色 PNG，2.0 MB |

改动记录在 `assets/THIRD_PARTY.md`（含原始文件名对照表）。

`dependencies` 与 master 保持一致，没有刻意精简：从 `App.js` 可达的外部包只有
`react-native-paper` 和 `zustand` 需要 snackager 打包，其余全部已内置于 Expo Go SDK 54，
列在 `package.json` 里不产生额外开销，同时也让 `git merge master` 不会反复冲突。

## Snack 实际打包的内容

从 `App.js` 出发可达：

- **136 个模块，约 530 KB 源码**
- **14 个资源，约 6.5 MB**（BGM 4.1 MB + 贴图 2.0 MB + 音效 240 KB）
- 外部依赖：`react`、`react-native`、`@expo/vector-icons`、`expo-asset`、`expo-av`、
  `expo-gl`、`expo-haptics`、`expo-status-bar`、`@react-native-async-storage/async-storage`、
  `react-native-gesture-handler`、`react-native-reanimated`、`react-native-safe-area-context`、
  `react-native-paper`、`zustand`

以下文件仍在仓库里但**不在 Snack 的模块图中**，因此不影响 Snack：
`FirstPersonStage.tsx`、`SummonPanel.tsx`、`fp/CorridorSvg*.tsx`（连带 `react-native-svg`
和 `.web.tsx` 平台扩展的不确定性一并规避）、`dev/DemoMapDebug.tsx`、
`game/art/themes/yggdrasilGrove.ts`、`app/` 下的路由壳。

## 用法

**本地开发（保持用 master）**

```bash
git checkout master
npm install
npx expo start
```

**同步到 Snack 分支**

```bash
git checkout snack
git merge master          # src/ 的改动直接合过来
git push origin snack
```

然后在 Snack 里 **Import from GitHub**，指向本仓库的 `snack` 分支。

> 注意：`snack` 分支的 `main` 是 `App.js`，所以在这个分支上跑 `npx expo start`
> 走的是 `App.js` + `src/nav/route.ts` 那条路径，不是 expo-router。这是预期行为。

## 不支持 / 降级的能力

| 能力 | 本地 Expo | Snack |
| --- | --- | --- |
| expo-router 文件路由 | 支持 | 不使用；由 `src/nav/route.ts` 的路由栈替代 |
| 深链 / URL 状态 | 支持（scheme `expogame`） | 无 |
| `expo-gl` 第一人称渲染 | 真机 / Expo Go 支持 | **Web 预览不可作为结论**，必须扫码用 Expo Go 真机验 |
| 横屏锁定 | `app.json` `orientation: landscape` 生效 | 不生效，需手动转屏验证 |
| 音频 | 完整 | 可用，但码率已降 |
| 触觉反馈 | 原生设备支持 | Web 预览无，真机可用 |
| 存档持久化 | AsyncStorage | 可用但不可靠，仅供调试 |

## 验收门槛

沿用 `AGENTS.md`：

- 静态：`npm run typecheck`、`npm run test:map`
- Snack Web 预览：Splash → 主菜单 → 难度 / 存档 → 进入游戏，导航链路通
- Expo Go **iOS 与 Android 各一台真机**：首次进入、连续移动/转向、转屏、
  进出战斗/结算、后台恢复、GL context 重建
- 记录目标设备的帧率、卡顿、内存与发热；桌面 Web 正常不等于移动端正常
