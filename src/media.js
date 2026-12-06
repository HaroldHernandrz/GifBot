const { spawn } = require('node:child_process');
const { mkdtemp, readFile, rm, stat, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const ffmpegPath = require('ffmpeg-static');

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30;
const PROCESS_TIMEOUT_MS = 60_000;

const MEDIA_TYPES = {
  'image/bmp': { kind: 'image', extension: 'bmp' },
  'image/gif': { kind: 'image', extension: 'gif' },
  'image/jpeg': { kind: 'image', extension: 'jpg' },
  'image/png': { kind: 'image', extension: 'png' },
  'image/webp': { kind: 'image', extension: 'webp' },
  'video/mp4': { kind: 'video', extension: 'mp4' },
  'video/quicktime': { kind: 'video', extension: 'mov' },
  'video/webm': { kind: 'video', extension: 'webm' },
  'video/x-matroska': { kind: 'video', extension: 'mkv' },
  'video/x-msvideo': { kind: 'video', extension: 'avi' },
};

const EXTENSION_TYPES = {
  '.avi': MEDIA_TYPES['video/x-msvideo'],
  '.bmp': MEDIA_TYPES['image/bmp'],
  '.gif': MEDIA_TYPES['image/gif'],
  '.jpeg': MEDIA_TYPES['image/jpeg'],
  '.jpg': MEDIA_TYPES['image/jpeg'],
  '.mkv': MEDIA_TYPES['video/x-matroska'],
  '.mov': MEDIA_TYPES['video/quicktime'],
  '.mp4': MEDIA_TYPES['video/mp4'],
  '.png': MEDIA_TYPES['image/png'],
  '.webm': MEDIA_TYPES['video/webm'],
  '.webp': MEDIA_TYPES['image/webp'],
};

function getMediaType(attachment) {
  const contentType = attachment.contentType?.split(';', 1)[0].toLowerCase();
  return MEDIA_TYPES[contentType] || EXTENSION_TYPES[path.extname(attachment.name || '').toLowerCase()];
}

async function downloadAttachment(attachment, destination) {
  if (attachment.size > MAX_INPUT_BYTES) {
    throw new Error('El archivo debe pesar 25 MB o menos.');
  }

  let url;
  try {
    url = new URL(attachment.url);
  } catch {
    throw new Error('El enlace del archivo adjunto no es válido.');
  }

  if (
    url.protocol !== 'https:' ||
    !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname)
  ) {
    throw new Error('El archivo debe ser un adjunto válido de Discord.');
  }

  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error('No se pudo descargar el archivo adjunto.');
  }

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_INPUT_BYTES) {
    throw new Error('El archivo debe pesar 25 MB o menos.');
  }

  const file = Buffer.from(await response.arrayBuffer());
  if (file.length > MAX_INPUT_BYTES) {
    throw new Error('El archivo debe pesar 25 MB o menos.');
  }

  await writeFile(destination, file);
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const process = spawn(ffmpegPath, args, { windowsHide: true });
    let errorOutput = '';
    const timeout = setTimeout(() => {
      process.kill();
      const details = errorOutput ? ` ${errorOutput}` : '';
      reject(new Error(`La conversión tardó demasiado y se canceló.${details}`));
    }, PROCESS_TIMEOUT_MS);

    process.stderr.setEncoding('utf8');
    process.stderr.on('data', (chunk) => {
      errorOutput = `${errorOutput}${chunk}`.slice(-5000);
    });
    process.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    process.once('close', (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg no pudo procesar el archivo: ${errorOutput}`));
      }
    });
  });
}

function probeDimensions(inputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      ffmpegPath,
      ['-hide_banner', '-i', inputPath, '-map', '0:v:0', '-frames:v', '1', '-f', 'null', '-'],
      { windowsHide: true },
    );
    let output = '';
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('No se pudieron leer las dimensiones del archivo a tiempo.'));
    }, PROCESS_TIMEOUT_MS);

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      output = `${output}${chunk}`.slice(-5000);
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error(`No se pudieron leer las dimensiones: ${output}`));
        return;
      }

      const videoLine = output.split(/\r?\n/).find((line) => line.includes('Video:'));
      const dimensions = videoLine?.match(/\b(\d{1,5})x(\d{1,5})\b/);
      if (!dimensions) {
        reject(new Error('No se pudieron detectar las dimensiones del archivo.'));
        return;
      }

      resolve({ width: Number(dimensions[1]), height: Number(dimensions[2]) });
    });
  });
}

async function createGif(attachment) {
  if (!ffmpegPath) {
    throw new Error('No se encontró FFmpeg. Reinstala las dependencias del bot.');
  }

  const mediaType = getMediaType(attachment);
  if (!mediaType) {
    throw new Error('Adjunta una imagen o video compatible.');
  }

  const directory = await mkdtemp(path.join(os.tmpdir(), 'gifbot-'));
  const inputPath = path.join(directory, `input.${mediaType.extension}`);
  const outputPath = path.join(directory, 'output.gif');

  try {
    await downloadAttachment(attachment, inputPath);
    const dimensions =
      mediaType.kind === 'image' ? await probeDimensions(inputPath) : null;
    const largestDimension = dimensions
      ? Math.max(dimensions.width, dimensions.height)
      : null;
    const imageWidth = dimensions
      ? Math.max(2, Math.round((dimensions.width * 480) / largestDimension))
      : null;
    const imageHeight = dimensions
      ? Math.max(2, Math.round((dimensions.height * 480) / largestDimension))
      : null;
    const imageFilter =
      `scale=${imageWidth}:${imageHeight},zoompan=z='min(zoom+0.002,1.12)':d=1:s=${imageWidth}x${imageHeight}:fps=15`;
    const videoFilter =
      'fps=12,scale=480:480:force_original_aspect_ratio=decrease';

    const inputArgs =
      mediaType.kind === 'image'
        ? [
            '-max_pixels',
            '40000000',
            '-f',
            'image2',
            '-loop',
            '1',
            '-framerate',
            '15',
            '-t',
            '3',
            '-i',
            inputPath,
          ]
        : ['-max_pixels', '40000000', '-t', String(MAX_VIDEO_SECONDS), '-i', inputPath];
    const filter =
      mediaType.kind === 'image'
        ? `${imageFilter},split[a][b];[a]palettegen[p];[b][p]paletteuse`
        : `${videoFilter},split[a][b];[a]palettegen[p];[b][p]paletteuse`;
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      ...inputArgs,
      '-vf',
      filter,
      '-an',
      '-t',
      String(mediaType.kind === 'video' ? MAX_VIDEO_SECONDS : 3),
      '-loop',
      '0',
      outputPath,
    ];

    await runFfmpeg(args);

    const outputInfo = await stat(outputPath);
    if (outputInfo.size > MAX_OUTPUT_BYTES) {
      throw new Error('El GIF supera el límite de salida de 20 MB. Prueba con un video más corto.');
    }

    return await readFile(outputPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

module.exports = { createGif };
