# 理小路环线

四川理小路环线自驾攻略，作为站点工具挂在 `tools/sichuan-route/`。

## 文件

- `index.html`：页面结构与可访问性标记
- `styles.css`：页面视觉与响应式布局
- `app.js`：地图交互、站点列表、详情、收藏与导出
- `data/route-points.js`：沿途站点资料
- `data/route-geometry.js`：参考路线几何
- `vendor/leaflet/`：本地 Leaflet 依赖

## 运行

在仓库根目录启动任意静态服务器，然后访问 `/tools/sichuan-route/`。底图使用 OpenStreetMap 在线瓦片，因此需要联网；地图上的路线和点位是行程参考，不是实时导航。
