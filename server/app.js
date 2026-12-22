const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/authRoutes');
const readingsRoutes = require('./routes/readingsRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, '');

const defaultAllowedOrigins = [
  'https://sweetyglucosetracker-lilac.vercel.app',
  'http://localhost:5174',
];

const envAllowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set([
  ...defaultAllowedOrigins.map(normalizeOrigin),
  ...envAllowedOrigins,
]);

if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.add('http://localhost:5173');
}

const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = normalizeOrigin(origin);
    const isAllowed = allowedOrigins.has(normalizedOrigin);

    if (process.env.NODE_ENV !== 'test') {
      console.log(
        `[CORS] Origin: ${normalizedOrigin} -> ${isAllowed ? 'ALLOWED' : 'BLOCKED'}`
      );
    }

    if (isAllowed) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json());
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'sweety-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/readings', readingsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/doctor', doctorRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

app.use(errorHandler);

module.exports = app;
