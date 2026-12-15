# REDLINE · 公路狂徒

**[直接玩「落日海岬」](https://vorojar.github.io/redline-road-rash/)**

沿海公路 3.6 公里公路赛。四名骑手、港区和海岸连续弯道、双向车流。默认自动起步、跟弯、弯前减速。松开方向时自动避让车流，贴近对手时自动调整间距。主动换线优先于避让，仍保留道路边缘保护。轻擦会被弹开并减速，重撞会摔车。看到来车提醒时尽早松开方向，距离太近可能来不及避开。

| 操作 | 键盘 | 标准手柄 | 手机或平板横屏 |
| --- | --- | --- | --- |
| 开始或再来一场 | Enter | Start | 点比赛按钮 |
| 拳脚连击 | 空格或 J | A | 拳头 |
| 格挡 | K 或 E | LB | 盾牌 |
| 换线 | A / D 或 ← / → | 左摇杆或方向键 | 左侧按钮 |
| 冲刺 | Shift | RB | 闪电 |
| 减速 | S 或 ↓ | LT | 刹车 |
| 暂停或继续 | Esc | Start 或 B | 右上角暂停 |

## 跑法

- 港区出弯后开放高速，六挡直道可超过 200 km/h。沿途经过八个街区、两座桥和两段临海石廊。引擎声跟随挡位、油门和相对车距变化。新版单独计时，保留旧版纪录。

- 左右两侧自动找目标。第一次命中后再按攻击，可以接侧踢。每次出手需要松开再按。红色提示出现时格挡，接触前 0.24 秒内挡住可以立即反击。青条是格挡耐力，白条是平衡值。
- 轻擦自动修正。重撞或平衡耗尽仍会摔车，2.6 秒后在附近安全位置重新上路。
- [手动驾驶](https://vorojar.github.io/redline-road-rash/?manual)保留自由转向、倒车、漂移和码头支路。两种模式分别记录最佳时间。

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
- 比赛逻辑按 120 Hz 更新，计时按越线时刻插值。本版弯道和驾驶规则已变化，单独保存个人最佳时间，自动驾驶键名为 `redline.coast3600.auto`，手动驾驶键名为 `redline.coast3600.manual`。
- [素材与许可](coast/public/coast-credits.html)记录了车手、车辆、路面、环境和声音的来源。

## 赛道实现

- 驾驶使用世界坐标和单轨模型。轮胎抓地力限制转向，刹车与转向共用抓地力。直立时由程序控制倾角和悬挂，Rapier 处理平面碰撞。汽车有质量，碰撞后回到原车道。对手按赛道和车流选择路线。
- 摔车时从当前姿势分离出摩托和 15 个关节点。车架、轮胎和人体在三维世界运动。每次重开都释放旧物理世界。
- 骑手用关键帧、动作混合与手脚逆向运动学。模型沿用授权底模，车尾、排气、车把和护具等新增部件在 `coast/src/coachwork.ts` 中生成。
- 重新导出底模时，在仓库根目录执行以下命令。工具依赖只装在临时目录。一般开发和发布直接使用已导出的 GLB。

```bash
mkdir -p work/coast/models
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/build_rider.py -- --coast
cp scripts/pack-coast.mjs work/coast/models/
npm install --prefix work/coast/models @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.6
node work/coast/models/pack-coast.mjs
```
