require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/apis', require('./routes/apis'));

// Serve the React build from the same server (one public link)
const dist = path.join(__dirname, '../client/dist');
app.use(express.static(dist));
app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    require('./services/checker').start();
    app.listen(process.env.PORT || 5000, () => console.log('Server running'));
  })
  .catch((e) => { console.error('MongoDB error:', e.message); process.exit(1); });
