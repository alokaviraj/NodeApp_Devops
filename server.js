require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from 'public' and 'views' folders
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'views')));

// ✅ Import Models
const Community = require('./models/Community');

// Root route - serve index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

app.get('/api/communities', async (req, res) => {
  const city = req.query.city;
  if (!city) return res.status(400).json({ error: 'City is required' });

  try {
    const communities = await Community.find({ city, approved: true });
    res.json(communities);
  } catch (err) {
    console.error('Error fetching communities:', err);
    res.status(500).json({ error: 'Server error fetching communities' });
  }
});




// MongoDB connection (no deprecated options)
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    // Start server only after DB connects
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
      console.log(`Server started on port ${PORT} http://localhost:3000/`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
  });

// Import and use routes (add your routes accordingly)
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);
const communityRoutes = require('./routes/community');
app.use('/api/community', communityRoutes);

