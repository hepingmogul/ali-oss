# 阿里云 OSS SDK - Web Worker 使用指南

## 概述

阿里云 OSS SDK 现已支持在 Web Worker 环境中运行。这意味着你可以在后台线程中处理文件上传、下载等操作，而不会阻塞主线程的 UI。

## 修改说明

### 构建脚本修改

在 `browser-build.js` 中，将原来的：

```javascript
code = license + `(function(global){${code}})(window)`;
```

修改为：

```javascript
code = license + `(function(global){${code}})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this)`;
```

### 兼容性

修改后的 SDK 支持以下环境：

- ✅ 浏览器主线程（`window` 对象）
- ✅ Web Worker（`self` 对象）
- ✅ Service Worker（`self` 对象）
- ✅ Shared Worker（`self` 对象）
- ✅ Node.js 环境（`this`/`global` 对象）

## 使用方法

### 方法 1：在 Worker 中直接导入

创建 Worker 文件 `oss-worker.js`：

```javascript
// 导入 OSS SDK
importScripts('../dist/aliyun-oss-sdk.js');

// 初始化 OSS 客户端
const client = new OSS({
  region: 'oss-cn-hangzhou',
  accessKeyId: 'your-access-key-id',
  accessKeySecret: 'your-access-key-secret',
  bucket: 'your-bucket-name'
});

// 监听消息
self.onmessage = async function(e) {
  const { action, data } = e.data;
  
  if (action === 'upload') {
    try {
      const result = await client.put(data.name, data.file);
      self.postMessage({ success: true, result });
    } catch (err) {
      self.postMessage({ success: false, error: err.message });
    }
  }
};
```

主线程使用：

```javascript
const worker = new Worker('oss-worker.js');

worker.onmessage = function(e) {
  if (e.data.success) {
    console.log('上传成功:', e.data.result);
  } else {
    console.error('上传失败:', e.data.error);
  }
};

// 发送上传任务
worker.postMessage({
  action: 'upload',
  data: {
    name: 'test.txt',
    file: fileBlob
  }
});
```

### 方法 2：使用 Blob URL 创建内联 Worker

```javascript
const workerCode = `
  importScripts('https://your-cdn.com/aliyun-oss-sdk.js');
  
  self.onmessage = async function(e) {
    const client = new OSS(e.data.config);
    const result = await client.list();
    self.postMessage(result);
  };
`;

const blob = new Blob([workerCode], { type: 'application/javascript' });
const worker = new Worker(URL.createObjectURL(blob));

worker.postMessage({
  config: {
    region: 'oss-cn-hangzhou',
    accessKeyId: 'your-access-key-id',
    accessKeySecret: 'your-access-key-secret',
    bucket: 'your-bucket-name'
  }
});
```

## 示例文件

项目中包含以下示例文件：

1. **worker-example.html** - 基础测试示例，演示 SDK 在 Worker 中的可用性
2. **oss-worker.js** - 完整的 Worker 实现，包含上传、下载、列表等功能
3. **worker-usage.html** - 实际使用示例，演示如何与 Worker 交互

## 运行示例

1. 构建 SDK：
   ```bash
   npm run build-dist
   ```

2. 启动本地服务器（需要 HTTP 服务器才能使用 Worker）：
   ```bash
   cd example
   # 使用 Python
   python -m http.server 8000
   # 或使用 Node.js
   npx http-server -p 8000
   ```

3. 打开浏览器访问：
   - http://localhost:8000/worker-example.html
   - http://localhost:8000/worker-usage.html

## 注意事项

### 1. 同源策略

Worker 文件必须与主页面同源，或者通过 CORS 正确配置。

### 2. importScripts 路径

在 Worker 中使用 `importScripts()` 时，路径是相对于 Worker 文件的位置，而不是主页面。

### 3. 文件传输

在主线程和 Worker 之间传输大文件时，可以使用 Transferable Objects 来避免拷贝：

```javascript
// 主线程
worker.postMessage({
  action: 'upload',
  buffer: arrayBuffer
}, [arrayBuffer]); // 转移所有权

// Worker
self.onmessage = function(e) {
  const buffer = e.data.buffer; // 直接使用，无需拷贝
};
```

### 4. 安全性

⚠️ **不要在客户端代码中硬编码 AccessKey！**

推荐做法：
- 使用 STS 临时凭证
- 通过后端 API 获取临时凭证
- 使用签名 URL 进行文件操作

示例：

```javascript
// 从后端获取 STS 临时凭证
const response = await fetch('/api/oss/credentials');
const credentials = await response.json();

const client = new OSS({
  region: credentials.region,
  accessKeyId: credentials.accessKeyId,
  accessKeySecret: credentials.accessKeySecret,
  stsToken: credentials.securityToken,
  bucket: credentials.bucket
});
```

## 性能优势

使用 Worker 处理 OSS 操作的优势：

1. **非阻塞 UI**：文件上传/下载在后台进行，不影响用户交互
2. **并行处理**：可以创建多个 Worker 并行处理多个文件
3. **内存管理**：Worker 可以独立管理内存，处理完后可以终止释放资源
4. **错误隔离**：Worker 中的错误不会影响主线程

## 最佳实践

### 1. Worker 池

处理大量文件时，创建 Worker 池：

```javascript
class WorkerPool {
  constructor(workerScript, poolSize = 4) {
    this.workers = [];
    this.queue = [];
    
    for (let i = 0; i < poolSize; i++) {
      const worker = new Worker(workerScript);
      worker.busy = false;
      worker.onmessage = (e) => this.handleMessage(worker, e);
      this.workers.push(worker);
    }
  }
  
  execute(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.processQueue();
    });
  }
  
  processQueue() {
    const availableWorker = this.workers.find(w => !w.busy);
    if (!availableWorker || this.queue.length === 0) return;
    
    const { task, resolve, reject } = this.queue.shift();
    availableWorker.busy = true;
    availableWorker._resolve = resolve;
    availableWorker._reject = reject;
    availableWorker.postMessage(task);
  }
  
  handleMessage(worker, e) {
    worker.busy = false;
    worker._resolve(e.data);
    this.processQueue();
  }
}
```

### 2. 进度报告

Worker 可以定期报告上传进度：

```javascript
// Worker
self.onmessage = async function(e) {
  const client = new OSS(e.data.config);
  
  await client.multipartUpload(e.data.name, e.data.file, {
    progress: function(p) {
      // 报告进度
      self.postMessage({
        type: 'progress',
        progress: p
      });
    }
  });
  
  self.postMessage({ type: 'complete' });
};
```

## 故障排查

### Worker 无法加载 SDK

**问题**：`Uncaught ReferenceError: OSS is not defined`

**解决**：
- 检查 `importScripts()` 路径是否正确
- 确认 SDK 文件可访问（使用开发者工具网络面板）
- 检查 CORS 配置

### Worker 创建失败

**问题**：`Failed to construct 'Worker'`

**解决**：
- 必须使用 HTTP/HTTPS 协议（不能用 file:// 协议）
- 检查 Worker 文件路径
- 查看浏览器控制台的详细错误信息

## 浏览器支持

- Chrome/Edge: 4+
- Firefox: 3.5+
- Safari: 4+
- Opera: 10.6+

所有现代浏览器都支持 Web Worker。

## 更多资源

- [阿里云 OSS SDK 文档](https://github.com/ali-sdk/ali-oss)
- [Web Workers API](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Workers_API)
- [使用 Web Workers](https://developer.mozilla.org/zh-CN/docs/Web/API/Web_Workers_API/Using_web_workers)

