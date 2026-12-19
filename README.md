<p align="center">
  <a href="https://jett-wu.github.io/Perler_Beads_Generator/"><strong>在线制作拼豆图纸 · Open the editor ↗</strong><br>https://jett-wu.github.io/Perler_Beads_Generator/</a>
</p>

<h1 align="center">
  <a href="https://jett-wu.github.io/Perler_Beads_Generator/"><img src="docs/perler-beads-banner.svg" width="1200" alt="Perler Beads Generator · 拼豆图纸生成器"></a>
</h1>

<p align="center">
  <strong>把照片和插画变成拼豆图纸，选好色号，照着一行行拼。</strong><br>
  <a href="#试拼横幅里的橘猫">试拼橘猫</a> ·
  <a href="#本地运行">本地运行</a> ·
  <a href="#english">English</a>
</p>

拖入图片即可生成图纸。「卡通」自动识别白底，「写实」默认保留背景。想少备几种豆子，可以调低色数上限。也可以从[空白画布](docs/blank-workspace.png)开始手绘。图片转换、编辑和导出都在浏览器本地完成，无需注册，图片不会上传。

<p align="center">
  <a href="docs/cartoon-workspace.png"><picture>
    <source media="(max-width: 600px)" srcset="docs/cartoon-mobile.png">
    <img src="docs/cartoon-workspace.png" width="1100" alt="浅色工作台，卡通图转换成 52 × 70 格图纸，左侧是 3D 预览，右侧是 MARD 调色盘">
  </picture></a><br>
  <sub><a href="docs/cartoon-source.png">卡通原图</a> · <a href="docs/cartoon-pattern.png">卡通图纸</a> · <a href="docs/realistic-workspace.png">写实效果</a> · <a href="docs/realistic-pattern.png">写实图纸</a></sub>
</p>

## 试拼横幅里的橘猫

**29 × 16 格 · 8 色 · 239 颗**　[橘猫工程 JSON](docs/tabby.json) · [带色号的图纸 PNG](docs/tabby-pattern.png) · [查看成品预览](docs/tabby-workspace.png)

1. 在橘猫工程的文件页下载 `tabby.json`，回到[工作台](https://jett-wu.github.io/Perler_Beads_Generator/)，点「打开工程」。
2. 点「逐色拼豆」，在图上点猫眼，选中 **C18**。「单色」显示这一色的全部位置，「逐行」会跳过空行。
3. 第 11 行只需放 **8 颗**，分别在第 **4–5、8–9、19–20、23–24** 列。拼完这个色号的所有行，再点「完成此色」切到下一色。

<p align="center">
  <img src="docs/guide-color.png" width="32%" alt="手机浅色模式，单色高亮橘猫的 C18 轮廓，共 71 颗">
  &nbsp;
  <img src="docs/guide-row.png" width="32%" alt="手机深色模式，逐行显示第 11 行的四段列号和 8 颗拼豆">
</p>

临时收工时，浏览器会保留最近一份拼豆进度。在同一浏览器里重新进入「逐色拼豆」即可续拼。进度独立于工程文件，换设备前请先保存工程，已拼标记不会随 JSON 转移。

## 从配色到备料

- **找色**　内置 MARD 基础 221 色和完整 291 色。按 `/` 查色号，按住 `Alt` 点画布取色。点击「画布用色」可展开每种颜色的颗数。实物颜色会受批次、光线和屏幕影响。
- **修图**　用参考图临摹，或用画笔、填充、换色、镜像、文字等 13 种工具分层绘制。「调整」可合并相近色。旋转 3D 预览检查成品，界面支持浅色、深色和跟随系统。
- **备料**　「用量」按勾选图层分别计数，重叠位置也会累加。可按每包颗数估算包数、检查没有相邻拼豆的位置，或导出 Excel。「逐色拼豆」只看当前可见的合成图案。
- **打印与保存**　PNG / PDF 可选图案或整张画布，按非空图层分别导出，隐藏层也包含在内。草稿自动保存在本机，按 `Ctrl / ⌘ + S` 下载可编辑的 JSON 备份。

| 常用操作 | 快捷键 |
| --- | --- |
| 画笔、橡皮、填充、吸管 | `B`、`E`、`G`、`I` |
| 调整橡皮直径或文字高度 | `[` 和 `]` |
| 临时拖动画布 | 按住空格拖动 |
| 逐色拼豆 | `←` `→` 换色，`↑` `↓` 换行，`Esc` 返回编辑 |
| 撤销编辑或上一次完成标记 | `Ctrl / ⌘ + Z` |

## 本地运行

使用 Node.js 22 和 npm。运行以下命令会先构建，再启动静态服务器。

```bash
npm ci
npm run dev -- 4173
```

打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。修改源码后运行 `npm run build` 并刷新页面。`npm run preview -- 4173` 可直接预览已有的 `generated/dist/`。

项目使用 React、TypeScript、Canvas 2D 和 Three.js。在仓库的 **Settings → Pages** 选择 **GitHub Actions** 后，推送到 `main` 会触发[自动部署](.github/workflows/deploy.yml)。

## 贡献者

感谢 [@RunicBean](https://github.com/RunicBean) 贡献编辑器快捷键、独立操作工具栏和画布用色面板（[PR #1](https://github.com/Jett-Wu/Perler_Beads_Generator/pull/1)）。

欢迎提交 [Issue](https://github.com/Jett-Wu/Perler_Beads_Generator/issues) 或 Pull Request。项目采用 [MIT 协议](LICENSE)。

---

## English

**Turn photos and illustrations into printable fuse bead patterns, then follow the chart one color at a time.**

[Open the editor](https://jett-wu.github.io/Perler_Beads_Generator/) · [Try the tabby](docs/tabby.json) · [Printable chart](docs/tabby-pattern.png) · [Local development](#local-development)

Drop or paste an image to generate a pattern. **Cartoon** detects white backgrounds automatically. **Realistic** keeps the background by default. Lower the color limit to use fewer bead colors, or start with a blank canvas. Your browser handles conversion, editing and export locally. No account or image upload is required.

<p align="center">
  <a href="docs/realistic-workspace.png"><img src="docs/realistic-workspace.png" width="1100" alt="Dark editor with a 78 × 62 portrait, a rotating 3D preview and the MARD palette"></a><br>
  <sub><a href="docs/realistic-source.jpg">Original photo</a> · <a href="docs/realistic-pattern.png">Printable portrait</a> · <a href="docs/cartoon-workspace.png">Cartoon example</a></sub>
</p>

### Make the tabby from the banner

Download [tabby.json](docs/tabby.json) from the file page, choose **Open project**, then **Bead by color**. The pattern uses **239 beads in 8 colors** on a 29 × 16 grid.

Click an eye to select **C18**. **Color** highlights the full outline. **By row** skips empty rows and lists the columns to fill. On row 11, place eight beads in four pairs at **4–5, 8–9, 19–20 and 23–24**. Choose **Finish color** once you have placed every C18 bead.

![Row 11 of the tabby pattern with all eight C18 positions highlighted](docs/guide-row-en.png)

Use `←` `→` to change colors, `↑` `↓` to move between rows, and `Ctrl / ⌘ + Z` to undo the last completion mark. Press `Esc` to return to editing. The browser keeps progress for the most recent pattern separately from your project. Reopen the guide in the same browser to resume.

### Edit, plan and print

- **Choose colors.** Search the 221- or 291-color MARD palette with `/`, or hold `Alt` and click to sample a bead. Physical colors may vary with lighting, batch and display settings.
- **Refine the pattern.** Trace a reference, edit layers with 13 tools, merge similar shades and rotate the 3D preview. Use `B` for pencil, `E` for eraser, `G` for fill and `I` for eyedropper. Hold Space and drag to pan. Switch between light, dark and system themes in Preferences.
- **Plan supplies.** Usage counts each included layer, including overlaps. Set the pack size, check for isolated beads and export an Excel workbook. The assembly guide uses the visible composite.
- **Print and back up.** Export a cropped or full-size PNG or PDF for each nonempty layer, including hidden ones. Drafts save locally. Use `Ctrl / ⌘ + S` to download an editable JSON backup. Assembly progress stays in the browser.

### Local development

With Node.js 22 and npm, run `npm ci` and `npm run dev -- 4173`. Open [localhost](http://127.0.0.1:4173/). After editing the source, run `npm run build` and refresh. To serve an existing `generated/dist/` build, run `npm run preview -- 4173`.

Built with React, TypeScript, Canvas 2D and Three.js. Select **GitHub Actions** in **Settings → Pages** to [deploy on pushes to main](.github/workflows/deploy.yml).

### Contributors

Thanks to [@RunicBean](https://github.com/RunicBean) for keyboard shortcuts, the dedicated action toolbar and the on-canvas color panel ([PR #1](https://github.com/Jett-Wu/Perler_Beads_Generator/pull/1)).

[Issues](https://github.com/Jett-Wu/Perler_Beads_Generator/issues) and pull requests are welcome. [MIT License](LICENSE)
