require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { S3Client } = require('@aws-sdk/client-s3'); // Import S3 Client

const app = express();

const corsOptions = {
  // Good practice: Fallback to your production frontend URL if the env variable isn't loaded yet
  origin: process.env.FRONT_END_URL || 'https://ctsprodviz.vercel.app'
};
app.use(cors(corsOptions));

// Initialize AWS S3 Client
const s3 = new S3Client({
  region: process.env.AWS_BUCKET_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const bucketName = process.env.AWS_BUCKET_NAME;

// Pass s3 and bucketName to your routes
const imageRoutes = require('../routes/images')(s3, bucketName);

app.use('/api', imageRoutes);

app.get('/', (req, res) => {
  res.status(200).json({ message: 'API server is running successfully on Vercel.' });
});

// REMOVED app.listen() because Vercel manages the server life cycle!
// EXPORT the app so Vercel's serverless launcher can hook into it:
module.exports = app;