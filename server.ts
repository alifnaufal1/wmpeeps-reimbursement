import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './api/[...all].ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
    const app = createApiApp();

    if (!IS_PROD) {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
            server: {
                middlewareMode: true,
                hmr: process.env.DISABLE_HMR !== 'true',
            },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    } else {
        const distDir = path.resolve(__dirname, 'dist');
        app.use(express.static(distDir));
        app.get('*', (_req: Request, res: Response) => {
            const indexFile = path.join(distDir, 'index.html');
            if (fs.existsSync(indexFile)) {
                res.sendFile(indexFile);
            } else {
                res
                    .status(404)
                    .send('Build output tidak ditemukan. Jalankan npm run build terlebih dahulu.');
            }
        });
    }

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`People Space server running on http://0.0.0.0:${PORT}`);
    });
}

void startServer();
