# Warframe Collector · 星际战甲收藏手册

一款面向 Warframe 国际服玩家的非官方中文收藏工具。你可以查找还缺哪些装备部件，记录赋能和 MOD 的收集进度，也可以计算紫卡词条区间、对比自己保存的紫卡。

**无需登录，进度保存在当前浏览器。** 手册会更新游戏目录，个人库存和精通状态由你手动记录，不会从游戏账号自动导入。

[开始使用](#开始使用) · [备份与隐私](#备份与隐私) · [本地构建](#本地构建) · [开发与部署](#开发与部署) · [数据来源与许可](#数据来源与许可)

## 开始使用

已有部署地址时，直接用桌面或手机浏览器打开即可。如果下载的是仓库源码，请先完成一次[本地构建](#本地构建)。

| 想做什么 | 在哪里操作 |
| --- | --- |
| 查还缺哪些部件 | 在「装备」中搜索装备或部件，切换列表或网格查看 |
| 记录精通 | 点击装备状态按钮。取消精通后，手册根据已记录的部件重新判断状态 |
| 记录赋能 | 调整持有数量，按类型或赋能包筛选，查看距离满级还差多少 |
| 整理 MOD | 按类型、稀有度或名称筛选，用「已拥有」开关记录收藏 |
| 比较紫卡 | 选择武器族、变体、等级和词条组合，输入数值后存入仓库，置顶多张卡进行对比 |
| 记录段位经验 | 点击页面右上角的段位和经验区域 |
| 查获取方式与价格 | 使用条目旁的 Wiki、掉落及市场入口，或选择价格源后同步当前列表的报价 |

### 装备与部件

装备有「待收集」「已拥有」「已精通」三种状态。有部件的装备在部件齐全后自动显示「已拥有」。蓝图使用对应装备的图片，查看部件提示即可确认名称。

未精通时，需要多件的部件会在右下角显示持有量和需求量，例如 `1/2`。打开浮层可以修改数量或一键补齐。任选槽位可以直接标记为已有，也可以选择具体型号。

### 紫卡计算

手册显示词条的理论区间和输入数值在区间中的位置。融合面板只列出可用配方，不预测随机结果。上游兼容表尚未收录的武器会在页面中提示。

计算参考 [Hardn 公式](https://warframe.hardn.net/learn.html)、[44.1.3 固定倾向说明](https://forums.warframe.com/topic/1529796-iceblade-of-narin-the-icebind-hotfix-4413/) 和 [Update 45 物理伤害调整](https://forums.warframe.com/topic/1534598-update-45-tau/)。计算使用首个导出值及显示符号，正负物理词条均按导出值的 1.5 倍处理。该倍率尚未用游戏内实卡校准。

## 备份与隐私

收藏进度、段位经验、紫卡记录、界面偏好和价格缓存保存在浏览器的 `localStorage` 中。手册没有用于同步个人进度的服务器。

**清理浏览器数据、更换设备或切换访问地址前，请先导出备份。** 直接打开 HTML 文件、本地代理和线上站点可能使用不同的存储空间。

1. 在原页面点击「导出备份」，保存 JSON 文件。
2. 在新页面点击「导入备份」，选择该文件并确认。导入会替换当前进度，建议先备份目标页面的记录。

备份包含个人进度和紫卡记录，不包含界面偏好或市场价格缓存。导入时会校验数据，若备份中的紫卡已不符合当前武器或词条规则，整份备份可能无法导入。请保留原文件。

离线可浏览已构建的目录并记录进度。市场同步和外部查询需要联网，会访问所选价格源、代理或第三方网站。使用自定义代理时，请只填写自己信任的地址。

## 本地构建

使用 Python 3.12、Node.js 22，在项目根目录执行以下命令。Windows 下可将 `python3` 换成 `py -3.12`。

```bash
python3 -m pip install Pillow==12.3.0
python3 scripts/build_data.py --offline
```

构建成功后，直接打开 [index.html](index.html)。首次安装依赖需要联网，离线构建使用仓库内的 [catalog.zip](data/catalog.zip) 和 [装备图片](assets/data/equipment/)，请同时保留两者。

### 可选的本地市场代理

如果需要查询实时挂单，可在构建后运行以下命令。

```bash
python3 scripts/local_proxy.py
```

脚本监听本机 `127.0.0.1:17862` 并打开 [本地手册](http://127.0.0.1:17862/)。在市场价格设置中选择「实时挂单」。使用期间保持终端开启，按 `Ctrl+C` 停止服务。普通收藏功能无需代理。

## 开发与部署

### 更新和验证

在线检查与刷新还需要 Git。游戏版本只从 WFCD README 解析，无法解析时本次刷新终止。

```bash
python3 scripts/build_data.py --check-upstream   # 检查 WFCD 和 Public Export Plus
python3 scripts/build_data.py --refresh          # 获取上游数据，验证并更新本地目录
python3 scripts/build_data.py --refresh --check  # 验证在线刷新，不替换快照和网页数据
python3 scripts/build_data.py --offline --check  # 使用本地快照校验
python3 -m unittest discover -s tests            # 包含模拟上游新增内容的测试
```

`--check-upstream` 返回 `0` 表示有更新，返回 `2` 表示两个来源均未变化。浏览器回归测试见 [tests/browser.js](tests/browser.js)，运行环境和子路径部署示例见 [GitHub Actions 工作流](.github/workflows/update-data.yml)。

### 代码与数据目录

| 位置 | 职责 |
| --- | --- |
| [scripts/sources/](scripts/sources/) | 从两个上游的指定提交获取数据，下载或复用装备图片 |
| [data/catalog.zip](data/catalog.zip) | 保存两个上游的提交号、游戏版本、WFCD 分类数据、Public Export Plus 所需字段和图片校验清单 |
| [scripts/catalog/](scripts/catalog/) | 整理装备、配方、赋能、MOD 和紫卡武器族 |
| [data/rules/](data/rules/) | 定义本地装备分类、模块化组装、成品排除和紫卡规则 |
| [data/overrides/zh-CN.json](data/overrides/zh-CN.json) | 按 ID 修正物品名称，补译部件名称和 MOD 类型 |
| [scripts/build_data.py](scripts/build_data.py) | 组织构建，调用 [validate_catalog.py](scripts/validate_catalog.py) 校验，通过后更新变化的文件 |
| [assets/app/](assets/app/) | 页面调度、目录查询、列表渲染、存档和价格同步 |
| [assets/app/modules/](assets/app/modules/) | 装备、赋能、MOD、紫卡及其交互逻辑 |

浏览器数据包 `core-data.js`、`mods.js` 和 `rivens.js` 生成在 `assets/data/` 下，不提交 Git。物品与部件优先显示简体中文名，缺失时回退到英文。存档按部件 ID 或模块槽位键记数，具体型号按 ID 保存。

常规新增内容随快照重新生成。若 WFCD 新增顶层装备文件，在 [categories.json](data/rules/categories.json) 中声明来源和分类。构建后可在 `dist/review.json` 查看已读取来源中的待分类条目和未分组赋能。全新玩法或上游字段变化可能需要调整解析规则。

列表模块通过 `WF.registerModule` 注册。`dataScript` 指定数据包，`preload` 控制空闲预加载，`batchSize` 控制每批行数。`WF.createCatalog` 按物品 ID 和分类建立索引。更新时整体替换目录数组，完成度从当前存档计算。

### GitHub Pages

工作流 `Catalog and Pages` 支持三种触发方式。

- 推送到 `main` 时，优先使用上次发布的缓存构建。缓存缺失时刷新两个来源。
- 每周一北京时间 04:00 计划检查更新。有发布基线且上游未变化时跳过部署。
- 在 Actions 中手动运行工作流可强制刷新。

刷新或测试失败时不会发布本次构建。定时更新不会回写 Git，因此线上数据可能比仓库内的快照更新。

如需复现某次发布，请检出对应的代码提交，将同一次成功运行的 `catalog-published` 构件解压到项目根目录，再执行离线构建。工作流请求保留构件 90 天，实际期限受仓库设置限制。

## 数据来源与许可

本项目由玩家独立制作，与 Digital Extremes 无隶属关系，未经其官方背书。Warframe 游戏图像与商标归 Digital Extremes 所有。

| 来源 | 用途 |
| --- | --- |
| [WFCD / warframe-items](https://github.com/WFCD/warframe-items) | 物品清单、配方、多语言数据、装备及部件图片 |
| [Public Export Plus](https://github.com/calamity-inc/warframe-public-export-plus) | 紫卡词条系数、兼容武器、词条限制、融合配方、翻译和赋能包归属 |
| [browse.wf](https://browse.wf/Lotus/Interface/) | 游戏分类、赋能和极性图标 |
| [Phosphor Icons](https://phosphoricons.com/) | 界面图标（MIT） |
| [FrameForgePricing](https://github.com/WyrmStudios/FrameForgePricing) 与 [warframe.market](https://warframe.market/) | 历史报价和实时挂单 |
| [Warframe Wiki](https://wiki.warframe.com/)、[掉落查询](https://drop.wf.wiki/) 和 [世界状态](https://worldstate.wf.wiki/) | 外部查询入口 |

本项目原创代码采用 [MIT 许可证](LICENSE)。第三方资源遵循各自的许可条款。
