<p align="center">
  <a href="https://jett-wu.github.io/Perler_Beads_Generator/"><img src="docs/perler-beads-banner.svg" width="1200" alt="Perler Beads Generator"></a>
</p>

<h3 align="center">
  <a href="https://jett-wu.github.io/Perler_Beads_Generator/"><img src="docs/open-editor.svg" width="232" alt="Open the editor · 在线制作拼豆图纸"></a><br>
  <a href="https://jett-wu.github.io/Perler_Beads_Generator/"><strong>https://jett-wu.github.io&ZeroWidthSpace;/Perler_Beads_Generator/</strong></a>
</h3>

<p align="center">
  <a name="english" href="#english"><strong>English</strong></a> · <a href="#zh-cn">简体中文</a>
</p>

**Perler Beads Generator** turns photos and illustrations into printable fuse bead patterns with MARD codes and a bead count for each color. No account is required. Images are processed locally in your browser.

Drop or paste an image into the [editor](https://jett-wu.github.io/Perler_Beads_Generator/). Choose **Realistic** for photos or **Cartoon** for illustrations, then set the pattern width and color limit. The defaults are 52 beads wide and up to 24 colors.

<p align="center">
  <a href="docs/realistic-workspace.png"><img src="docs/realistic-workspace.png" width="1100" alt="Ryan Gosling portrait in Realistic mode with the MARD palette and 3D preview"></a><br>
  <strong>Realistic · 78 × 62 · 4,836 beads · 33 colors</strong><br>
  <a href="docs/realistic-source.jpg">Original photo</a> · <a href="docs/realistic-pattern.png">Printable chart</a>
</p>

## Features

- **Image conversion** matches colors to the MARD Basic (221) or Full (291) palette. Cartoon detects white backgrounds automatically. Realistic keeps the background by default.
- **Layer editing** includes 13 tools for drawing, filling, recoloring, mirroring and adding text or shapes. Start with a [blank canvas](docs/blank-workspace.png) or trace a reference image.
- **Color controls** let you search by code and highlight matching beads by hovering over a swatch in **On canvas**. Merge similar shades or limit colors on the active layer to reduce speckles.
- **3D preview** lets you rotate and zoom in on stacked layers. The editor can flag beads with no neighbors directly above, below or beside them on the same layer.
- **Bead counts** include overlaps across selected layers. Set the pack size to estimate how many bags to buy. The Excel export includes totals and a breakdown by layer.
- **PNG and PDF export** creates a chart for each nonempty layer, including hidden layers. Color codes are optional. Select **Canvas size** to keep layers aligned.
- **Bead by color** highlights every visible bead of a [single color](docs/guide-color.png). The [row guide](docs/guide-row-en.png) lists the columns to fill and skips empty rows. Progress is saved in your browser.

<details>
<summary><strong>Shortcuts and preferences</strong></summary>

- `B` pencil, `E` eraser, `G` fill, `/` color search. Hold `Alt` and click to pick a color. Hold Space and drag to pan.
- In the guide, `←` `→` switch colors and `↑` `↓` switch rows.
- Drafts save locally. `Ctrl / ⌘ + S` downloads an editable JSON project. Assembly progress is stored separately in the browser.
- The interface supports English and Simplified Chinese with light, dark and system themes.

</details>

## One-click conversion examples

<p align="center">
  <a href="docs/cartoon-conversion.webp"><img src="docs/cartoon-conversion.webp" width="660" alt="Original illustration and the automatic conversion with H2 white, H7 black, G11 tan and F19 red beads"></a><br>
  <strong>Cartoon · 52 × 70 · 2,120 beads · 4 colors</strong><br>
  <a href="docs/cartoon-source.png">Original illustration</a>
</p>

<p align="center">
  <a href="docs/sample-patterns.webp"><img src="docs/sample-patterns.webp" width="760" alt="16 bead patterns with the number of colors used in each pattern"></a><br>
  <strong>Cartoon · 52 × 52 · 2–9 colors per pattern</strong><br>
  <sub>Artwork from <a href="https://github.com/microsoft/fluentui-emoji">Microsoft Fluent Emoji</a> via <a href="https://www.npmjs.com/package/@iconify-json/fluent-emoji-flat/v/1.2.6">Iconify</a> · <a href="docs/fluent-emoji-LICENSE.txt">MIT license</a></sub>
</p>

<details>
<summary><strong>Run locally</strong> · Node.js 22 and npm</summary>

```bash
npm ci
npm run dev -- 4173
```

Open [localhost](http://127.0.0.1:4173/). After editing the source, run `npm run build` and refresh.

</details>

### Contributors

Thanks to [@RunicBean](https://github.com/RunicBean) for the keyboard shortcuts, action toolbar and canvas color panel ([#1](https://github.com/Jett-Wu/Perler_Beads_Generator/pull/1)).

[Report an issue](https://github.com/Jett-Wu/Perler_Beads_Generator/issues) · [MIT License](LICENSE)

---

<p align="center">
  <a href="#english">English</a> · <a name="zh-cn" href="#zh-cn"><strong>简体中文</strong></a>
</p>

**拼豆图纸生成器**将照片和插画转成带 MARD 色号的可打印图纸，并按色号统计拼豆用量。无需注册，图片只在浏览器本地处理。

将图片拖入或粘贴到[工作台](https://jett-wu.github.io/Perler_Beads_Generator/)，照片选**写实**，插画选**卡通**。图纸宽度和色数上限均可调整，默认宽 52 格，最多 24 色。

<p align="center">
  <a href="docs/realistic-workspace.png"><img src="docs/realistic-workspace.png" width="1100" alt="写实模式下的瑞恩·高斯林人像图纸、MARD 色盘和 3D 预览"></a><br>
  <strong>写实 · 78 × 62 格 · 4,836 颗 · 33 色</strong><br>
  <a href="docs/realistic-source.jpg">照片原图</a> · <a href="docs/realistic-pattern.png">可打印图纸</a>
</p>

## 主要功能

- **图片转换**　按 MARD 基础色盘（221 色）或完整色盘（291 色）匹配色号。卡通模式自动识别白底，写实模式默认保留背景。
- **分层编辑**　支持画笔、填充、换色、镜像、文字、形状等 13 种工具，可在[空白画布](docs/blank-workspace.png)上手绘，也可叠加参考图描摹。
- **配色调整**　支持按色号搜索。鼠标悬停在「画布用色」的色样上可高亮同色拼豆。合并相近色或限制当前层的色数可以减少碎色。
- **3D 预览**　旋转、缩放模型，查看图层叠放效果。编辑器还可标出同一层内上下左右都没有相邻拼豆的位置。
- **用量统计**　按选中的图层分别计数，重叠位置也会累加。设置每包颗数可估算包数，导出的 Excel 包含总表和分层明细。
- **图纸导出**　按非空图层分别导出 PNG 或 PDF，包含隐藏层。可选是否标注色号，多层图纸需要对齐时选「画布尺寸」。
- **逐色拼豆**　[单色模式](docs/guide-color.png)高亮可见图案中同一色号的所有位置。[逐行模式](docs/guide-row-en.png)标出每行要放的列号，自动跳过空行。进度保存在当前浏览器中。

<details>
<summary><strong>快捷键与偏好设置</strong></summary>

- `B` 画笔、`E` 橡皮、`G` 填充、`/` 搜索色号。按住 `Alt` 单击取色，按住空格拖动画布。
- 逐色拼豆时，按 `←` `→` 换色，按 `↑` `↓` 换行。
- 草稿自动保存在本地。按 `Ctrl / ⌘ + S` 下载可编辑的 JSON 工程文件，拼豆进度不随文件转移。
- 界面可切换简体中文和英文，主题可选浅色、深色或跟随系统。

</details>

## 一键生成示例

<p align="center">
  <a href="docs/cartoon-conversion.webp"><img src="docs/cartoon-conversion.webp" width="660" alt="插画原图与一键生成的拼豆图纸对比，使用 H2 白色、H7 黑色、G11 浅棕色和 F19 红色"></a><br>
  <strong>卡通 · 52 × 70 格 · 2,120 颗 · 4 色</strong><br>
  <a href="docs/cartoon-source.png">插画原图</a>
</p>

<p align="center">
  <a href="docs/sample-patterns.webp"><img src="docs/sample-patterns.webp" width="760" alt="16 张插画的拼豆图纸，每张图下方标有实际用色数"></a><br>
  <strong>卡通 · 52 × 52 格 · 每张 2–9 色</strong><br>
  <sub>插画来自 <a href="https://github.com/microsoft/fluentui-emoji">Microsoft Fluent Emoji</a>（<a href="https://www.npmjs.com/package/@iconify-json/fluent-emoji-flat/v/1.2.6">Iconify</a>） · <a href="docs/fluent-emoji-LICENSE.txt">MIT 协议</a></sub>
</p>

<details>
<summary><strong>本地运行</strong> · Node.js 22 和 npm</summary>

```bash
npm ci
npm run dev -- 4173
```

打开 [localhost](http://127.0.0.1:4173/)。修改源码后，运行 `npm run build` 并刷新页面。

</details>

### 贡献者

感谢 [@RunicBean](https://github.com/RunicBean) 贡献编辑器快捷键、操作工具栏和画布用色面板（[#1](https://github.com/Jett-Wu/Perler_Beads_Generator/pull/1)）。

[反馈问题](https://github.com/Jett-Wu/Perler_Beads_Generator/issues) · [MIT 协议](LICENSE)
