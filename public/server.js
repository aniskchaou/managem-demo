'use strict';
const express = require('express');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

// Serve static assets (JS, CSS, images, etc.)
app.use(express.static(ROOT));

// SPA fallback — any path not matching a real file returns index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.listen(PORT, () => {
  console.log('Managem demo running at http://localhost:' + PORT);
});
