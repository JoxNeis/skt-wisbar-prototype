/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';
import plugin from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import child_process from 'child_process';
import { env } from 'process';

// Front-end prototype only: every /api call is answered by the in-browser mock server (src/mock),
// so there is no proxy to the ASP.NET backend. HTTPS uses the ASP.NET dev certificate when it can be made.
const baseFolder =
    env.APPDATA !== undefined && env.APPDATA !== ''
        ? `${env.APPDATA}/ASP.NET/https`
        : `${env.HOME}/.aspnet/https`;

const certificateName = "skt-wisbar.client";
const certFilePath = path.join(baseFolder, `${certificateName}.pem`);
const keyFilePath = path.join(baseFolder, `${certificateName}.key`);

function loadCertificate() {
    try {
        if (!fs.existsSync(baseFolder)) fs.mkdirSync(baseFolder, { recursive: true });
        if (!fs.existsSync(certFilePath) || !fs.existsSync(keyFilePath)) {
            const made = child_process.spawnSync('dotnet', ['dev-certs', 'https', '--export-path', certFilePath, '--format', 'Pem', '--no-password'], { stdio: 'inherit' });
            if (made.status !== 0) return undefined;
        }
        return { key: fs.readFileSync(keyFilePath), cert: fs.readFileSync(certFilePath) };
    } catch {
        return undefined;
    }
}

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
    plugins: [plugin()],
    // relative asset paths, so the built prototype also opens from a plain folder
    base: './',
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    server: command === 'serve' ? {
        port: parseInt(env.DEV_SERVER_PORT || '49705'),
        https: loadCertificate(),
    } : undefined,
    // Pages are lazy-loaded (src/App.tsx); libraries and the in-browser mock database get chunks of their own,
    // so no single file passes the 500 kB warning and library chunks stay cached between releases.
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
                        { name: 'enterract', test: /node_modules[\\/]enterract[\\/]/ },
                        { name: 'vendor', test: /node_modules[\\/]/ },
                        { name: 'mock-database', test: /src[\\/]mock[\\/]/ },
                    ],
                },
            },
        },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
