# Crackly · 第二轮模型验收

上一轮的 Esc 键和门票已取消。以 crackly/objects 上本轮版本为起点。Codex 已完成额度卡、闹钟、爱心原型、主界面、三套声音和关键词路由，负责合并及集成。Claude Code 本轮负责双铃闹钟与水晶爱心的模型细化和视觉复测。

请先 git fetch origin，确认分支包含 src/objects/heart.ts 与 src/objects/limit.ts。独立目录切换到 crackly/objects，npm ci。只改 src/objects/alarm.ts、src/objects/heart.ts 和 OBJECTS-HANDOFF.md，不修改额度卡、公共渲染逻辑和主应用。需要扩展 API 时写在交接文件里。不要带回已删除的物品。

1. 闹钟保留 7 点和复古数字表盘。检查近景刻度、指针与表盘边缘，适度加强层次。铃铛和脚由 models.ts 的 clockParts 提供。
2. 爱心保持圆润双瓣与明显的底部尖角，确保按压时不穿模、尖端不穿地。尽量减少着色器开销。
3. 用 npm run dev 依次点闹钟和爱心，检查 390×844、360×740。验证静音、短按、开裂、破壳、复原、切换，附截图并列出未测项。npm run build，通过后仅推送 crackly/objects，反馈提交号。若现有视觉达标，只提交验收记录即可。
