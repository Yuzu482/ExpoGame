# Snack single-PNG importer control

独立 Snack Git importer 对照分支。此分支保留单 MP3 复现工程的目录、配置和音频测试入口，只把资产改为 1×1 纯色 PNG，并把必要的 `require` 扩展名改为 `.png`。

生成命令：

```powershell
node scripts/generate-target-png.mjs
```

工具与参数：Node.js 内置 `zlib`，生成 1×1 RGB PNG；使用标准 `tEXt` padding chunk 精确填充到 1,871,189 bytes。没有 EXIF、ICC profile 或随机噪点。

资产：`assets/maou_bgm_piano39.png` — 1,871,189 bytes。

本地验证：`npx expo start --port 8092` 成功启动 Metro；`app.json`、`package.json` 与 MP3 基准逐字节相同。由于此分支的 App 仍是原始音频 harness，Snack 侧 PNG 上传/解析结果必须以网页手动导入为准。

补充打包验证：`npx expo export --platform android --output-dir .expo-export` 成功，Metro 报告 `assets\maou_bgm_piano39.png (1.87 MB)`。

差异证明（本地 SHA-256/路径脚本核对）：功能文件集合均为 4 个（`App.js`、`app.json`、`package.json`、`assets/maou_bgm_piano39.*`）；`app.json` 与 `package.json` 与基准逐字节相同；`App.js` 只有 `.mp3` → `.png` 的必要引用变化；资产文件大小均为 1,871,189 bytes。本 README 与生成脚本是本对照分支新增的审计材料。原 MP3 分支保持不变。

## 待执行：Snack 侧手动测试

| 分支名 | 资产字节数 | 是否报错 | 错误原文 | requestId |
|---|---:|---|---|---|
| debug-snack-single-png-1 | 1,871,189 |  |  |  |
| debug-snack-single-mp3-1 | 1,871,189 |  |  |  |
| debug-snack-single-mp3-renamed-1 | 1,871,189 |  |  |  |
