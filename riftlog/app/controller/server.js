// RiftLog - Express web server (Controller Layer)
// Serves the front end (app/view) as static files

import express from 'express';
import { dirname, join } from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VIEW_DIR = join(__dirname, '..', 'view');
const PORT = Number(process.env.PORT || 3000);

const app = express();

// Parse JSON and form data (needed for login and match logging)

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve index.html, CSS, JS, and images from the view folder
app.use(express.static(VIEW_DIR));

// Health-check route to confirm server is running
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
});

// 404 for anything not matched above
app.use((req, res) => {
  res.status(404).json({ type: 'NotFound', message: `No resource at ${req.path}` });
});

app.listen(PORT, () => {
  console.log(`RiftLog running at http://localhost:${PORT}`);
});

