# REDLINE · 公路狂徒

**[直接玩「落日海岬」](https://vorojar.github.io/redline-road-rash/)**

沿海公路 200 米冲刺。四名骑手、两段反向弯道、双向车流。倒计时结束后，第一次给油才开始计时。冲线后可立刻重赛。

| 操作 | 键盘 | 标准手柄 | 手机或平板横屏 |
| --- | --- | --- | --- |
| 开始或再来一场 | Enter | Start | 点比赛按钮 |
| 加速 | W 或 ↑ | RT | 自动油门 |
| 转向 | A / D 或 ← / → | 左摇杆或方向键 | 左侧按钮 |
| 刹车 | S 或 ↓ | LT | 刹车 |
| 攻击最近的对手 | 空格或 J | A | 拳头 |
| 冲刺 | 给油时按住 Shift | RT + RB | 闪电 |
| 暂停或继续 | Esc | Start 或 B | 右上角暂停 |

冲刺可分段使用，共约 1.75 秒。击中对手能将其推开。撞车和擦碰护栏都会减速。切到后台或转到竖屏会暂停。按 F 可查看实际渲染后端、帧率和分辨率。

## 本地开发

新版在 `coast/`，使用 TypeScript、Three.js 和 Vite。优先使用 WebGPU，兼容 WebGL 2。建议使用 Node.js 22.13 以上版本。macOS 可以双击根目录的 `启动游戏.command`。也可以在仓库根目录执行以下命令。

```bash
cd coast
npm ci
npm run dev
```

从根目录运行 `./scripts/verify.sh` 检查比赛规则、输入、类型和生产构建。发布目录为 `coast/dist/`，使用相对路径，部署到 GitHub Pages 的 `gh-pages` 根目录。预览构建可在 `coast/` 执行 `npm exec vite preview`。

- `?test` 隔离个人最佳时间，`?test&touch` 模拟触控布局，`?test&gl` 强制测试 WebGL 2。
- 比赛逻辑按 120 Hz 更新，计时按越线时刻插值。浏览器只保存个人最佳时间，键名为 `redline.sunset-sprint.v1`。
- [素材与许可](coast/public/coast-credits.html)记录了车手、车辆、路面、环境和声音的来源。
- [Godot v0.5 归档](docs/godot-v05.md)保留旧版工程说明。新版独立运行，不读取旧生涯存档。
