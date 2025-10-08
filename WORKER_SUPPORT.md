# Web Worker 支持说明

## 修改内容

阿里云 OSS SDK 已修改为支持 Web Worker 环境。

### 技术变更

**文件**：`browser-build.js`

**修改**：第 95 行

```javascript
// 修改前
code = license + `(function(global){${code}})(window)`;

// 修改后
code = license + `(function(global){${code}})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this)`;
```

### 支持的环境

✅ 浏览器主线程 (window)  
✅ Web Worker (self)  
✅ Service Worker (self)  
✅ Shared Worker (self)  
✅ Node.js (global/this)

## 快速开始

### 在 Web Worker 中使用

```javascript
// worker.js
importScripts('../dist/aliyun-oss-sdk.js');

const client = new OSS({
  region: 'oss-cn-hangzhou',
  accessKeyId: 'your-key',
  accessKeySecret: 'your-secret',
  bucket: 'your-bucket'
});

self.onmessage = async function(e) {
  const result = await client.put(e.data.name, e.data.file);
  self.postMessage({ success: true, result });
};
```

```javascript
// main.js
const worker = new Worker('worker.js');
worker.postMessage({
  name: 'file.txt',
  file: blob
});
```

## 示例文件

查看 `example/` 目录：

- `worker-example.html` - 基础测试
- `worker-usage.html` - 完整示例
- `oss-worker.js` - Worker 实现
- `WORKER_USAGE.md` - 详细文档

## 重新构建

```bash
npm run build-dist
```

这将生成支持 Worker 的 SDK 文件：
- `dist/aliyun-oss-sdk.js`
- `dist/aliyun-oss-sdk.min.js`

## 优势

🚀 **非阻塞**：在后台处理文件，不影响 UI  
⚡ **并行**：可创建多个 Worker 并行处理  
🎯 **隔离**：错误不会影响主线程  
💾 **内存**：独立内存管理，用完即释放

## 注意事项

⚠️ 需要 HTTP/HTTPS 协议（不支持 file://）  
⚠️ 注意同源策略  
⚠️ 不要在前端硬编码 AccessKey（使用 STS）

## 文档

详细使用指南请参阅：`example/WORKER_USAGE.md`

