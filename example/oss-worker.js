/* eslint-env worker */
/* global OSS */
// OSS Worker 示例
// 这个文件演示如何在 Web Worker 中使用阿里云 OSS SDK

// 导入 OSS SDK
importScripts('../dist/aliyun-oss-sdk.js');

// 初始化 OSS 客户端
let ossClient = null;

// 监听主线程消息
self.onmessage = function (e) {
  const { action, data } = e.data;

  switch (action) {
    case 'init':
      initOSS(data);
      break;
    case 'upload':
      uploadFile(data);
      break;
    case 'download':
      downloadFile(data);
      break;
    case 'list':
      listFiles(data);
      break;
    default:
      self.postMessage({
        success: false,
        error: `未知操作: ${action}`
      });
  }
};

// 初始化 OSS 客户端
function initOSS(config) {
  try {
    ossClient = new OSS({
      region: config.region,
      accessKeyId: config.accessKeyId,
      accessKeySecret: config.accessKeySecret,
      bucket: config.bucket,
      secure: config.secure !== false // 默认使用 HTTPS
    });

    self.postMessage({
      action: 'init',
      success: true,
      message: 'OSS 客户端初始化成功',
      version: OSS.version
    });
  } catch (err) {
    self.postMessage({
      action: 'init',
      success: false,
      error: err.message
    });
  }
}

// 上传文件
async function uploadFile(data) {
  if (!ossClient) {
    self.postMessage({
      action: 'upload',
      success: false,
      error: 'OSS 客户端未初始化'
    });
    return;
  }

  try {
    const { name, file } = data;

    // 在 Worker 中处理文件上传
    const result = await ossClient.put(name, file);

    self.postMessage({
      action: 'upload',
      success: true,
      result: {
        name: result.name,
        url: result.url,
        res: result.res
      }
    });
  } catch (err) {
    self.postMessage({
      action: 'upload',
      success: false,
      error: err.message
    });
  }
}

// 下载文件
async function downloadFile(data) {
  if (!ossClient) {
    self.postMessage({
      action: 'download',
      success: false,
      error: 'OSS 客户端未初始化'
    });
    return;
  }

  try {
    const { name } = data;

    // 获取文件
    const result = await ossClient.get(name);

    self.postMessage({
      action: 'download',
      success: true,
      result: {
        content: result.content,
        res: result.res
      }
    });
  } catch (err) {
    self.postMessage({
      action: 'download',
      success: false,
      error: err.message
    });
  }
}

// 列出文件
async function listFiles(data) {
  if (!ossClient) {
    self.postMessage({
      action: 'list',
      success: false,
      error: 'OSS 客户端未初始化'
    });
    return;
  }

  try {
    const { prefix, maxKeys } = data;

    const result = await ossClient.list({
      prefix: prefix || '',
      'max-keys': maxKeys || 100
    });

    self.postMessage({
      action: 'list',
      success: true,
      result: {
        objects: result.objects,
        prefixes: result.prefixes
      }
    });
  } catch (err) {
    self.postMessage({
      action: 'list',
      success: false,
      error: err.message
    });
  }
}

// 错误处理
self.onerror = function (error) {
  self.postMessage({
    success: false,
    error: error.message
  });
};
