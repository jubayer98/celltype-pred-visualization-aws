const express = require('express');
const { ListObjectsV2Command } = require('@aws-sdk/client-s3');

module.exports = (s3, bucketName) => {
  const router = express.Router();
  const bucketRegion = process.env.AWS_BUCKET_REGION;

  // Helper to generate the public S3 URL base
  const s3BaseUrl = `https://${bucketName}.s3.${bucketRegion}.amazonaws.com`;

  // 1. GET ALL IMAGE SETS (Folders in S3)
  router.get('/image-sets', async (req, res) => {
    try {
      const command = new ListObjectsV2Command({
        Bucket: bucketName,
        Delimiter: '/', // Forces S3 to return top-level virtual folders
      });

      const response = await s3.send(command);
      
      // Map and clean up trailing slashes safely (e.g., "set1/" -> "set1")
      const imageSets = (response.CommonPrefixes || [])
        .map(prefix => prefix.Prefix.replace(/\/$/, '')) 
        .filter(Boolean); // Prevents empty strings from making it to the list

      res.json(imageSets);
    } catch (err) {
      console.error('Error fetching image sets from S3:', err);
      res.status(500).json({ error: 'Could not retrieve image sets.' });
    }
  });

  // 2. GET ALL IMAGES INSIDE A SPECIFIC SET
  router.get('/images/:imageSet', async (req, res) => {
    const { imageSet } = req.params;
    const prefixPath = `${imageSet}/images/`; 

    try {
      const command = new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefixPath,
      });

      const response = await s3.send(command);

      // Guard check: handling an empty response or missing directory gracefully
      if (!response.Contents || response.Contents.length === 0) {
        return res.status(404).json({ error: 'Image set not found or empty.' });
      }

      const validExtensions = ['.png', '.jpg', '.jpeg', '.gif'];
      const imageUrls = response.Contents
        .map(file => file.Key)
        .filter(key => {
          // Robust extension checking that safely ignores folder paths
          const lastDot = key.lastIndexOf('.');
          if (lastDot === -1) return false;
          const ext = key.substring(lastDot).toLowerCase();
          return validExtensions.includes(ext);
        })
        .map(key => `${s3BaseUrl}/${key}`); 

      res.json(imageUrls);
    } catch (err) {
      console.error('Error reading directory from S3:', err);
      res.status(500).json({ error: 'Error fetching images.' });
    }
  });

  // 3. GET CSV URL (Bypasses tricky browser redirect CORS blocks)
// 3. GET CSV (Backend Proxy Route - Keeps Frontend Code Intact)
  // Instead of redirecting, the backend downloads the text from S3 and delivers it directly.
  router.get('/images/:imageSet/csv', async (req, res) => {
    const { imageSet } = req.params;
    const { prefix } = req.query;

    const filename = prefix
      ? `${prefix}${imageSet}_celltype_info.csv`
      : 'celltype_info.csv';

    const csvS3Key = `${imageSet}/images/${filename}`;

    try {
      // Import the dynamic command if you haven't at the top of the file
      const { GetObjectCommand } = require('@aws-sdk/client-s3');

      const command = new GetObjectCommand({
        Bucket: bucketName,
        Key: csvS3Key,
      });

      const s3Response = await s3.send(command);
      
      // Convert the incoming S3 data stream into a readable text string
      const csvText = await s3Response.Body.transformToString();

      // Set explicit text content type headers so your frontend fetch reads it perfectly
      res.setHeader('Content-Type', 'text/csv');
      res.status(200).send(csvText);

    } catch (err) {
      console.error('Error proxying CSV file from S3:', err);
      res.status(500).json({ error: 'Could not retrieve csv file from cloud storage.' });
    }
  });

  return router;
};