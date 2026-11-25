# PurCarte-Plus 壁纸预览版

基于 PurCarte-Plus `v2026.08.20.1` 的 Komari 主题修改版，已在 Komari `1.5.1` 上使用。

## 壁纸预览

- 使用图片背景时，壁纸按钮与首页右上角的其他按钮一起出现。
- 打开预览后，监控内容淡出，当前壁纸保持原来的缩放和位置。退出时，监控内容淡入，壁纸保留手动调整后的取景。
- 桌面端支持拖动和滚轮缩放，移动端支持单指拖动和双指缩放。也可以使用预览工具栏放大、缩小或复位。
- 下载按钮使用当前正在查看的原图地址。同源图片可直接下载，跨域图片会在新标签页打开。

## 构建与安装

需要 Node.js 20（至少 20.19）或 22.12 及以上版本，以及 Yarn Classic、`jq` 和 `zip`。

```sh
yarn install --frozen-lockfile
yarn build

package_dir=$(mktemp -d)
jq --arg version '2026.08.20.1' '.version = $version' komari-theme.json > "$package_dir/komari-theme.json"
cp LICENSE preview.png "$package_dir/"
cp -R dist "$package_dir/"
(cd "$package_dir" && zip -r komari-theme-purcarte-plus-wallpaper.zip LICENSE komari-theme.json preview.png dist)
printf '%s\n' "$package_dir/komari-theme-purcarte-plus-wallpaper.zip"
```

在 Komari 后台上传生成的 ZIP 并启用主题。然后把背景模式设为「图片」，填写桌面端或移动端的壁纸地址。

普通图片地址可以直接使用。本部署的随机壁纸地址另外通过同源的 `/wallpaper-api/v1/random?kind=pc|pe` 解析到 `/wallpaper-api/v1/files/` 下的固定图片地址，使预览和下载始终对应当前壁纸。迁移这套随机壁纸接口时，可在 `src/components/DynamicContent.tsx` 中调整地址匹配和解析逻辑。

## 上游与许可证

本项目基于 Yannick Young 的 [PurCarte-Plus](https://github.com/YoungYannick/komari-theme-purcarte-plus/tree/v2026.08.20.1)。PurCarte-Plus 基于 Montia37 的 [PurCarte v1.2.5](https://github.com/Montia37/komari-theme-purcarte/releases/tag/v1.2.5)。

主题沿用 [MIT 许可证](./LICENSE)，保留两位作者的版权声明。原有主题选项见 [上游文档](https://github.com/YoungYannick/komari-theme-purcarte-plus/blob/v2026.08.20.1/README.md)。
