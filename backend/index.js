require('dotenv').config();

const express         = require('express');
const cors            = require('cors');
const path            = require('path');
const communityRoutes = require('./routes/communities');
const postRoutes      = require('./routes/posts');

const app = express();

app.use(cors());
app.use(express.json());

// Serve uploaded images as static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/communities', communityRoutes);
app.use('/posts',       postRoutes);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`ClosR backend running on port ${PORT}`));

module.exports = app;
