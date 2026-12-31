# SkuFold 价序

[产品介绍](https://skufold.github.io/) · [导入商品](https://skufold.github.io/#start) · [体验示例](https://skufold.github.io/#review) · [价格回查](https://skufold.github.io/#verify)

面向 Shopify 店铺的供应商调价复核工具。导入店铺商品和报价，按 SKU 找出需要改价的变体，核实包装、促销和货号冲突，再按已批准的价格生成 Matrixify 更新表。

- 首页可以拖动毛利率滑块试算售价，选择“体验示例”查看 12 条模拟报价，或从具体场景进入商品详情。
- 从“免费开始调价”进入导入页，可直接使用两份文件，或选择一次双表模板自动识别两页。
- 支持 XLSX、CSV 和 TSV。货币和税费口径需一致。单件新进价等于报价除以每包件数，建议价以目标毛利率向上取整。
- 保留两个 ID，确认每条变更后导出更新表。使用 Matrixify 的 UPDATE 操作，先选少量商品试导，再在“价格回查”中比对店铺最新导出表。
- 文件与审核记录仅在当前页面处理。刷新前导出需要保留的结果。

## 本地开发

使用 Node.js 24，依次运行 npm ci、npm test、npm run dev。npm run build 会先检查 TypeScript 类型，再将静态站点生成至 docs 目录。GitHub Pages 从 main 分支的 docs 目录发布。

[反馈与咨询](https://skufold.github.io/#contact) · [Matrixify 商品导入字段](https://matrixify.app/documentation/products/) · [依赖许可](public/third-party-notices.txt)
