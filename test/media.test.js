const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { test } = require('node:test');
const ffmpegPath = require('ffmpeg-static');
const { createGif } = require('../src/media');

const execFileAsync = promisify(execFile);

function makeBmp(width = 32, height = 16) {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelDataSize = rowSize * height;
  const bmp = Buffer.alloc(54 + pixelDataSize);

  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(width, 18);
  bmp.writeInt32LE(height, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(pixelDataSize, 34);

  for (let offset = 54; offset < bmp.length; offset += 3) {
    bmp[offset] = 45;
    bmp[offset + 1] = 135;
    bmp[offset + 2] = 220;
  }

  return bmp;
}

function mockDiscordDownload(t, content) {
  const originalFetch = global.fetch;
  global.fetch = async () =>
    new Response(content, {
      status: 200,
      headers: { 'content-length': String(content.length) },
    });
  t.after(() => {
    global.fetch = originalFetch;
  });
}

function attachmentFor(content, contentType, name) {
  return {
    contentType,
    name,
    size: content.length,
    url: `https://cdn.discordapp.com/attachments/123/456/${name}`,
  };
}

function gifDimensions(gif) {
  return {
    width: gif.readUInt16LE(6),
    height: gif.readUInt16LE(8),
  };
}

test('creates a GIF from an image attachment', async (t) => {
  const image = makeBmp();
  mockDiscordDownload(t, image);

  const gif = await createGif(attachmentFor(image, 'image/bmp', 'sample.bmp'));

  assert.equal(gif.toString('ascii', 0, 3), 'GIF');
  const { width, height } = gifDimensions(gif);
  assert.equal(width / height, 2);
});

test('creates a GIF from a video attachment', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gifbot-test-'));
  const videoPath = path.join(directory, 'sample.mp4');
  t.after(() => rm(directory, { recursive: true, force: true }));

  await execFileAsync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=red:s=160x90:r=15',
    '-t',
    '1',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    videoPath,
  ]);
  const video = await readFile(videoPath);
  mockDiscordDownload(t, video);

  const gif = await createGif(attachmentFor(video, 'video/mp4', 'sample.mp4'));

  assert.equal(gif.toString('ascii', 0, 3), 'GIF');
  const { width, height } = gifDimensions(gif);
  assert.equal(width / height, 16 / 9);
});

test('rejects attachments larger than 25 MB before downloading', async () => {
  await assert.rejects(
    createGif({
      contentType: 'video/mp4',
      name: 'large.mp4',
      size: 25 * 1024 * 1024 + 1,
      url: 'https://cdn.discordapp.com/attachments/123/456/large.mp4',
    }),
    /25 MB o menos/,
  );
});
