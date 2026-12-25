import { defineConfig } from 'vitest/config';
import { babel } from '@rollup/plugin-babel';
import * as path from 'path';
import { securityHeaders } from './security-headers.js';

export default defineConfig({
    // JSX → jsx() из goget-vdom/jsx-runtime, импорт подставляется сам
    esbuild: {
        jsx: 'automatic',
        jsxImportSource: 'goget-vdom',
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src/'),
        },
    },
    build: {
        rollupOptions: {
            input: { shop: 'index.html', onlineconf: 'admin/index.html' },
        },
    },
    server: {
        port: 5173,
        headers: securityHeaders,
    },
    preview: { headers: securityHeaders },
    test: {
        environment: 'jsdom',
        include: ['src/**/*.test.{ts,tsx}', 'packages/*/src/**/*.test.{ts,tsx}'],
    },
    plugins: [
        {
            ...babel({
                babelHelpers: 'bundled',
                extensions: ['.js', '.jsx', '.ts', '.tsx'],
                exclude: 'node_modules/**',

                babelrc: false,
                configFile: false,

                presets: [
                    [
                        '@babel/preset-env',
                        {modules: false},
                    ],
                    [
                        '@babel/preset-react',
                        {
                            runtime: 'automatic',
                            importSource: 'goget-vdom',
                            development: false,
                        }
                    ],
                    [
                        '@babel/preset-typescript',
                        { onlyRemoveTypeImports: true }
                    ],
                ],
            }),
            enforce: 'pre',
            apply: (_, { command, mode }) => command === 'build' || mode === 'test',
        },
    ],
});
