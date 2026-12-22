const fs = require('fs');
const { spawn } = require('child_process');

let ffmpegStaticPath = '';

try {
  ffmpegStaticPath = require('ffmpeg-static') || '';
} catch {
  ffmpegStaticPath = '';
}

const resolveFfmpegBinary = () => {
  const envPath = String(process.env.FFMPEG_PATH || '').trim();
  if (envPath) {
    return envPath;
  }

  if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) {
    return ffmpegStaticPath;
  }

  return 'ffmpeg';
};

const runFfmpeg = (args = [], options = {}) =>
  new Promise((resolve, reject) => {
    const binaryPath = resolveFfmpegBinary();
    const child = spawn(binaryPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    });

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (error) => {
      reject(new Error(`ffmpeg 启动失败: ${error.message}`));
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve({
          binaryPath,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
        });
        return;
      }

      reject(
        new Error(
          stderr.trim() ||
            stdout.trim() ||
            `ffmpeg 执行失败，退出码 ${code}`
        )
      );
    });
  });

module.exports = {
  resolveFfmpegBinary,
  runFfmpeg,
};
