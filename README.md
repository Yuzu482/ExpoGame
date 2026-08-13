# Snack renamed-MP3 importer control

独立 Snack Git importer 对照分支。资产字节内容保持原 MP3 不变，只把文件名扩展名改为 `.png`，用于区分 importer 按扩展名还是按内容嗅探。

资产：`assets/maou_bgm_piano39.png` — 1,871,189 bytes；内容 SHA-256 应与原 MP3 分支资产相同，文件名扩展名不同。

本地验证：`npx expo start --port 8093` 成功启动 Metro；原始 MP3 字节内容已通过 SHA-256 与基准核对。Snack 侧是否按扩展名或内容嗅探，必须以网页手动导入结果为准。

补充打包验证：`npx expo export --platform android --output-dir .expo-export` 失败，原始错误为 `assets\maou_bgm_piano39.png: unsupported file type: undefined`。这是预期的本地扩展名/内容不匹配证据，不能替代 Snack importer 结果。

差异证明（本地 SHA-256/路径脚本核对）：功能文件集合均为 4 个（`App.js`、`app.json`、`package.json`、`assets/maou_bgm_piano39.*`）；`app.json` 与 `package.json` 与基准逐字节相同；`App.js` 只有 `.mp3` → `.png` 的必要引用变化；资产大小均为 1,871,189 bytes，重命名资产 SHA-256 与原 MP3 完全一致。本 README 与生成说明脚本是本对照分支新增的审计材料。原 MP3 分支保持不变。

## 待执行：Snack 侧手动测试

| 分支名 | 资产字节数 | 是否报错 | 错误原文 | requestId |
|---|---:|---|---|---|
| debug-snack-single-png-1 | 1,871,189 |  |  |  |
| debug-snack-single-mp3-1 | 1,871,189 |  |  |  |
| debug-snack-single-mp3-renamed-1 | 1,871,189 |  |  |  |
