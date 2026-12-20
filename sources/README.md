# 内容源目录

| 功能 | 仓库中的输入 | 应用入口 |
| --- | --- | --- |
| 网文 | [起点中文网、笔趣阁7](web-novel/bookSource.json) | 阅读 → 网文 → 书源 |
| 轻小说 | [Kakuyomu](kakuyomu/)、[The Wandering Inn](wanderinginn/)、[菠萝包](sf/)、[小説を読もう！](narou/)、[城邦讀書花園](cite/) | 书架 → 书源 → 添加公开书源 |
| OPDS | [维基文库、textos.info、The Anarchist Library](../app/assets/book-sources.js) | 书架 → 书源 |
| 音乐与有声书 | [Kevin MacLeod](incompetech/)、[Open Music Archive](open-music/)、[Internet Archive](archive-audio/) | 唱片室 → 在线音源 → 自定义音源 |
| 洛雪音源 | [第三方脚本索引](../docs/唱片室音源索引.md) | 唱片室 → 在线音源 → 洛雪音源，按需导入 |
| 番剧 | [15 条 KazumiRules 规则](anime/) | 放映室 → 番剧 → 片源管理 |
| 食品营养 | [原始数据与生成命令](food/) | 饮食 → 食物库 |

书架直接检索本地藏书、青空文库及已启用的书源。插件在用户确认域名和权限后启用。目录服务按页加载。仅列在历史调研中的服务、演示账号和外部脚本不会自动导入。在线结果受网络和站点状态影响。

## 维护

修改输入文件后，从仓库根目录执行以下命令。运行时读取 [source-presets](../app/assets/source-presets/)、[web-novel-sources.json](../app/assets/web-novel-sources.json) 和 [kazumi-rules.json](../app/assets/kazumi-rules.json)。请将生成文件与对应输入一起提交。

```sh
python sources/build-packages.py --presets
python sources/build-packages.py --check-presets
node app/scripts/test.cjs public-source-presets.test.cjs shelf-unified.test.cjs theater-anime.test.cjs
```

离线检查会比对轻小说脚本、网文规则、插件内部文件、校验清单与番剧规则。网文只保留适配器支持的公开字段，导入与筛选说明见[网文书架](../docs/web-novel-preview.md)。在线可用性和实际播放需另外验证。
