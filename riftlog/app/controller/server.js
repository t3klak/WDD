// RiftLog - Express web server (Controller Layer)
// Serves the front end (app/view) as static files

import express from 'express';
import { dirname, join } from 'path';
import { fileURLToPath } from 'node:url';
import matchRoutes from './matchRoutes.js';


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

// REST API for champions and matches (see matchRoutes.js)
app.use('/api', matchRoutes);

// 404 for anything not matched above
app.use((req, res) => {
  res.status(404).json({ type: 'NotFound', message: `No resource at ${req.path}` });
});

// Error handler: catches anything that went wrong in a route (e.g. database errors)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ type: 'BadRequest', message: 'Request body is not valid JSON' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ type: 'ValidationError', errors: ['That champion or user does not exist'] });
  }
  console.error(err);
  res.status(500).json({ type: 'ServerError', message: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`RiftLog running at http://localhost:${PORT}`);
});

