# 第二轮协作 · 闹钟与门票

本轮以 crackly/objects 分支为起点。先读 X-RESEARCH.md、src/objects/models.ts、src/objects/alarm.ts 和 src/objects/ticket.ts。旧 CLAUDE_TASK.md 的第一轮任务已经完成。

Codex 负责选题、双语匹配、Esc 键、应用交互、渲染接口、音效接线、合并和发布准备。Claude Code 负责闹钟和门票的造型打磨。已有三款可运行的原型，直接优化，不重写引擎。

## 可直接粘贴给 Claude Code

请在独立目录执行 git clone -b crackly/objects https://github.com/Hansiping/crackly.git crackly-objects，进入目录后 npm ci，阅读 CLAUDE_OBJECTS.md 和 X-RESEARCH.md。只改 src/objects/alarm.ts、src/objects/ticket.ts 和 OBJECTS-HANDOFF.md。在当前分支提交并推送，不合并 main。

1. 闹钟从正面看要像复古双铃闹钟。加强铃铛、外圈、金属质感和刻度，保留清晰的 7 点指针。门票强化纸张切口、虚线、条码与票面识别度。用 Design.shape 连续塑形和 draw 绘制表面，保持统一的可爱潮玩风格。几何必须适合现有径向破碎算法，勿添加脱离壳体的悬浮 DOM 元素。标签图案要和外壳一起裂开。
2. 不加依赖或外部请求，不改共享接口。有必要扩展 Design 时在交接文件中说明理由和建议。保留现有命名导出。
3. 运行 npm run build 和 npm run dev。切中文，输入“不想早起”和“抢票失败”，分别点生成按钮。检查 390×844 和 360×740 下的完整、开裂、破壳、复原、切回草莓五个状态。未实测项明确注明。
4. 首款完成即提交。最后 git push origin crackly/objects，交接提交号、截图位置、测试结果和风险。不要在旧 crackly/toy 分支开发。
