import express from 'express';
import path from 'node:path';
import { securityHeaders } from './security-headers.js';

const port = process.env.PORT || 8001;
const dist = path.join(import.meta.dirname, 'dist');

const app = express();

app.disable('x-powered-by');
app.use((_req, res, next) => {
    res.set(securityHeaders);
    next();
});
app.use(express.static(dist));
app.use('/admin', (_req, res) => {
    res.sendStatus(404);
});
app.use((_req, res) => {
    res.sendFile(path.join(dist, 'index.html'));
});

app.listen(port, () => {
    console.log('Frontend started');
});
