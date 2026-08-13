# Expo project premise

当前项目的第一优先级是 **移动端表现：iOS 与 Android 真机**。

- 设计、渲染、交互和性能决策先以横屏手机为基准，再考虑平板和 Web。
- iOS 与 Android 都必须满足；不能把某一平台的可用性推断为另一平台已通过。
- Web 主要用于快速开发、逻辑验证和辅助视觉检查，不是移动端性能上限或发布依据。
- 任何移动端发布结论都需要对应平台的 Expo Go / development build / 真机证据；桌面 Web 正常不等于移动端正常。
- 新增效果默认检查帧率、耗电、内存、GL 兼容性、屏幕旋转和安全区；中低端 Android 与 iOS 高 DPI 设备都要纳入风险评估。

当前安装版本为 Expo SDK 54；编写代码前阅读对应版本文档：
https://docs.expo.dev/versions/v54.0.0/

## 协作：辅助为主，生成为辅

玩法与设计由用户决定。AI 默认做答疑、review、骨架维护；只有明确要求「实现 / 落地」时才写玩法代码。详见 `.cursor/rules/assist-first.mdc`。

## 图形 / FP 引擎：iOS + Android 优先

第一人称与着色器默认服务 **手机 GLES（expo-gl / WebGL1）**：

- 默认管线：`CPU DDA` → `packColumnTexels` → `paintFpFrame`（默认无 AA，可选 FXAA）
- 分层：`columnTexel` / `sceneShaders` / `aaShaders` / `fpGlRuntime`；React 壳仅 `FirstPersonGlStage`
- 列数用 `fpColumnBudget`；禁止把「全屏片元 DDA」当默认移动路径
- 新效果先考虑耗电与中低端机；以真机 / Expo Go 为准，不以桌面 Web 性能为设计上限
- 政策常量：`src/engine/fp/mobilePolicy.ts`
- 默认优先低带宽、低上传频率、低 shader 复杂度和可回收的 GL 资源；避免每帧分配纹理、数组或 FBO
- iOS 与 Android 的 GL 行为必须分别验证，尤其是 `GLView`、纹理上传、FBO、MSAA、透明度和 context 重建
- 视觉降级必须是可解释、可配置且不破坏核心可读性；先保证稳定帧率，再增加后处理和材质复杂度

## 移动端验收门槛

- 静态：`npm run typecheck`、`npm run test:map`
- 运行时：至少检查 iOS 和 Android 各一台真机或等价 development build
- 场景：首次进入、连续移动/转向、屏幕旋转、切换战斗/结算、后台恢复、GL context 重建
- 视觉：墙体/地面/道具遮挡、DPI 清晰度、横屏安全区、AA、主题纹理和异常降级
- 性能：记录目标设备的帧率、卡顿、内存和发热；不能只以桌面浏览器截图作为结论

## 目录骨架

```text
app/                 # Expo Router 页面
  _layout.tsx
  index.tsx
src/
  components/        # UI + FirstPersonGlStage（React 壳）
  engine/fp/         # 射线 / 着色器源 / GL runtime / 政策
  game/              # 规则 / 类型 / 纯逻辑
  platform/          # 布局断点、键鼠、view motion
  store/             # Zustand
  storage/           # AsyncStorage
  theme/
assets/
```

## 已备依赖（与渲染相关）

Expo Router、Reanimated、Gesture Handler、Zustand、AsyncStorage、expo-gl、expo-linear-gradient、react-native-svg（旧 SVG 走廊备用）。
