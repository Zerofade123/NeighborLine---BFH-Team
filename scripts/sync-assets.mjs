// frontend/ is the authored source of the current interface. Next.js serves static files from
// public/, so this copies them there before every `npm run dev` and `npm run build`.
// Edit frontend/, never the copies.
import { copyFile, mkdir } from 'node:fs/promises';

const files = ['index.html', 'app.js', 'styles.css', 'voice.js', 'community.js', 'request-assist.js', 'request-flow.js'];
await mkdir('public', { recursive: true });
for (const file of files) await copyFile('frontend/' + file, 'public/' + file);
console.log('Synced Ayllo browser assets.');
