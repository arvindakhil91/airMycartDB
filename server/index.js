const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { MongoClient } = require('mongodb');
const crypto = require('crypto');

dotenv.config();

const PORT = process.env.PORT || 5000;
const mongoUri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB;
const collectionName = process.env.MONGODB_COLLECTION;
const dateFieldName = process.env.MONGODB_DATE_FIELD || 'reportDate';
const countryFieldName = process.env.MONGODB_COUNTRY_FIELD || 'countryCode';

if (!mongoUri || !dbName || !collectionName) {
  console.error('Missing MongoDB configuration. Please set MONGODB_URI, MONGODB_DB, and MONGODB_COLLECTION.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

const client = new MongoClient(mongoUri, { maxPoolSize: 10 });
let cachedCollection = null;

async function connectToDatabase() {
  if (cachedCollection) {
    return cachedCollection;
  }

  await client.connect();
  const db = client.db(dbName);
  cachedCollection = db.collection(collectionName);
  console.log(`Connected to MongoDB collection ${collectionName} in database ${dbName}`);
  return cachedCollection;
}

function normalizeRecord(document) {
  const rawDate = document[dateFieldName] || document.reportDate || document.createdAt || document.date || null;
  let formattedDate = '';
  if (rawDate instanceof Date) {
    formattedDate = rawDate.toISOString();
  } else if (typeof rawDate === 'string') {
    formattedDate = rawDate;
  }

  const fallbackId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 10);

  return {
    id: document._id ? document._id.toString() : document.id || fallbackId,
    reportDate: formattedDate,
    countryCode: document[countryFieldName] || document.country || '',
    metricOne: document.metricOne ?? document.metricA ?? document.metric ?? document.total ?? document.count ?? null,
    metricTwo: document.metricTwo ?? document.metricB ?? document.amount ?? document.value ?? null,
    notes: document.notes ?? document.status ?? document.description ?? document.comment ?? '',
  };
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/results', async (req, res) => {
  try {
    const collection = await connectToDatabase();
    const {
      fromDate,
      toDate,
      countryCode,
      page = '1',
      pageSize = '10',
    } = req.query;

    if (!fromDate || !toDate || !countryCode) {
      return res.status(400).json({ message: 'fromDate, toDate, and countryCode are required query parameters.' });
    }

    const from = new Date(fromDate);
    const to = new Date(toDate);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ message: 'fromDate and toDate must be valid ISO date strings (YYYY-MM-DD).' });
    }

    if (from > to) {
      return res.status(400).json({ message: 'fromDate must be before toDate.' });
    }

    const parsedPage = Math.max(parseInt(page, 10) || 1, 1);
    const parsedPageSize = Math.min(Math.max(parseInt(pageSize, 10) || 10, 1), 100);
    const skip = (parsedPage - 1) * parsedPageSize;

    const dateFilter = {};
    if (!Number.isNaN(from.getTime())) {
      dateFilter.$gte = from;
    }
    if (!Number.isNaN(to.getTime())) {
      dateFilter.$lte = to;
    }

    const query = {
      [countryFieldName]: countryCode,
      ...(Object.keys(dateFilter).length ? { [dateFieldName]: dateFilter } : {}),
    };

    const [records, totalCount] = await Promise.all([
      collection
        .find(query)
        .sort({ [dateFieldName]: -1 })
        .skip(skip)
        .limit(parsedPageSize)
        .toArray(),
      collection.countDocuments(query),
    ]);

    res.json({
      data: records.map(normalizeRecord),
      totalCount,
      page: parsedPage,
      pageSize: parsedPageSize,
    });
  } catch (error) {
    console.error('Error fetching results', error);
    res.status(500).json({ message: 'Unexpected error while querying MongoDB.' });
  }
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error', err);
  res.status(500).json({ message: 'Internal server error.' });
});

process.on('SIGINT', async () => {
  await client.close();
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
});
