# 贡献指南

## 报告问题

在 Issue 中说明：

- 运行环境：微信开发者工具 / Chrome / Edge，以及版本；
- 是微信小游戏端还是浏览器预览；
- 复现步骤、期望结果和实际结果；
- 已脱敏的相关日志或截图。

不要提交真实 AppID、服务器地址、内网 IP、Chrome 配置、私人截图或开发者工具安装包。

## 提交修改

1. Fork 仓库并从 `main` 创建分支。
2. 保持改动聚焦，一个 PR 解决一个问题。
3. 提交前运行：

```bash
node tests/test_flow.js
python tools/check_repo.py
```

4. 在微信开发者工具里导入 `minigame/`，用 `touristappid` 编译检查。
5. 用 Chrome / Edge 打开 `web/index.html`，检查键盘和触摸操作、音效和读屏朗读。
6. 在 PR 中说明改动、测试结果和兼容性影响。

## 代码风格

- 小游戏端和网页端保持行为一致；改规则时两边都要改。
- 新增音频素材必须写清来源和许可，并更新 `NOTICE`。
- 不提交 `project.private.config.json`、Chrome 配置、日志、真实 AppID 或服务器信息。
- 纯音频是主通道，视觉只做辅助；不要新增必须看屏幕才能完成的玩法。

## 许可

提交的贡献按 Apache License 2.0 授权。音频素材仍适用各自许可。
