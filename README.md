# REDLINE · 公路狂徒

**[直接玩「落日海岬」](https://vorojar.github.io/redline-road-rash/)**

沿海公路 200 米冲刺。四名骑手、右、左、右三段弯道、双向车流。约 119 米处可右转进码头支路，尽头封闭。倒计时结束后，第一次给油或刹车才开始计时。冲线后可立刻重赛。

| 操作 | 键盘 | 标准手柄 | 手机或平板横屏 |
| --- | --- | --- | --- |
| 开始或再来一场 | Enter | Start | 点比赛按钮 |
| 加速 | W 或 ↑ | RT | 自动油门 |
| 转向 | A / D 或 ← / → | 左摇杆或方向键 | 左侧按钮 |
| 刹车，停稳后继续按住倒车 | S 或 ↓ | LT | 刹车 |
| 漂移 | X 配合转向 | X 配合转向 | 漂移配合转向 |
| 回到主路 | R | Y | 右上角复位 |
| 攻击最近的对手 | 空格或 J | A | 拳头 |
| 格挡 | K 或 E | LB | 盾牌 |
| 冲刺 | 给油时按住 Shift | RT + RB | 闪电 |
| 暂停或继续 | Esc | Start 或 B | 右上角暂停 |

## 跑法

- 起步时蓝车在左前方。贴近后点按攻击，松开才能再次出手。红色格挡提示出现时举盾，接触前 0.24 秒内格挡成功，松开后短时间内反击可直接击倒对手。青条是格挡耐力，白条是平衡值。
- 先向右压弯，进港湾急弯前点刹到约 77 km/h，再向左转。最后一个右弯逐步回正，出弯冲刺。冲刺初始约 1.75 秒，可分段使用。命中、精准格挡和近距离超车都能补充冲刺。
- 转向松开后，车会沿当前方向走。低速打满方向可以掉头。按住漂移时后轮会甩出去，及时松开并反打方向。长时间高速甩尾会摔车。
- 轻擦护栏会降速，重撞或平衡耗尽会摔车。人和车分别滑行，2.6 秒后在撞击点附近避开车流复位。倒地滑过终点不计完赛。手动复位退回约 3 米，必要时会退得更远。

切到后台或转到竖屏会暂停。按 F 可查看实际渲染后端、帧率和分辨率。

## 本地开发

新版在 `coast/`，使用 TypeScript、Three.js、Rapier 3D 和 Vite。优先使用 WebGPU，兼容 WebGL 2。建议使用 Node.js 22.13 以上版本。macOS 可以双击根目录的 `启动游戏.command`。也可以在仓库根目录执行以下命令。

```bash
cd coast
npm ci
npm run dev
```

从根目录运行 `./scripts/verify.sh` 检查比赛规则、输入、类型和生产构建。发布目录为 `coast/dist/`，使用相对路径，部署到 GitHub Pages 的 `gh-pages` 根目录。预览构建可在 `coast/` 执行 `npm exec vite preview`。

- `?test` 隔离个人最佳时间，`?test&touch` 模拟触控布局，`?test&gl` 强制测试 WebGL 2。
- 比赛逻辑按 120 Hz 更新，计时按越线时刻插值。本版弯道和驾驶规则已变化，单独保存个人最佳时间，键名为 `redline.sunset-sprint.v3`。
- [素材与许可](coast/public/coast-credits.html)记录了车手、车辆、路面、环境和声音的来源。

## 展示段实现

- 驾驶使用世界坐标和单轨模型。轮胎抓地力限制转向，刹车与转向共用抓地力。直立时由程序控制倾角和悬挂，Rapier 处理平面碰撞。汽车有质量，碰撞后回到原车道。对手按赛道和车流选择路线。
- 摔车时从当前姿势分离出摩托和 15 个关节点。车架、轮胎和人体在三维世界运动。每次重开都释放旧物理世界。
- 骑手用关键帧、动作混合与手脚逆向运动学。模型沿用授权底模，车尾、排气、车把和护具等新增部件在 `coast/src/coachwork.ts` 中生成。
- 重新导出底模时，在仓库根目录执行以下命令。工具依赖只装在临时目录。一般开发和发布直接使用已导出的 GLB。

```bash
mkdir -p work/coast/models
cp scripts/pack-coast.mjs work/coast/models/
npm install --prefix work/coast/models @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.6
node work/coast/models/pack-coast.mjs
```
