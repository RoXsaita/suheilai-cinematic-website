import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sourceDir = join(root, 'assets', 'videos');
const targetDir = join(root, 'public', 'assets', 'video');

await mkdir(targetDir, { recursive: true });

const videos = (await readdir(sourceDir)).filter((file) => file.endsWith('.mp4'));
await Promise.all(videos.map((file) => copyFile(join(sourceDir, file), join(targetDir, file))));

console.log(`[assets] Synced ${videos.length} bundled videos into public/assets/video.`);
