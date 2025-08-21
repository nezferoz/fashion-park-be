// Load environment variables from config.env
require('dotenv').config({ path: './config.env' });

const express = require('express');
const cors = require('cors');

const app = express();

// CORS configuration with logging
const corsOptions = {
  origin: function (origin, callback) {
    console.log('CORS request from origin:', origin);
    
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Allow ngrok domains
    if (origin.match(/\.ngrok-free\.app$/)) {
      console.log('CORS: Allowing ngrok domain:', origin);
      return callback(null, true);
    }
    
    // Allow localhost
    if (origin === 'http://localhost:3000' || origin === 'https://localhost:3000') {
      console.log('CORS: Allowing localhost:', origin);
      return callback(null, true);
    }
    
    console.log('CORS: Blocking origin:', origin);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET','HEAD','PUT','PATCH','POST','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','ngrok-skip-browser-warning','X-Requested-With']
};

app.use(cors(corsOptions));
// Note: In Express 5, '*' in route paths is invalid for path-to-regexp.
// Preflight requests are already handled by the CORS middleware above.
app.use(express.json());

// Global request logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Global error:', err);
  res.status(500).json({ message: 'Internal Server Error', error: err.message });
});

// Import routes dengan error handling
const loadRoute = (routePath, routeName) => {
  try {
    return require(routePath);
  } catch (error) {
    console.warn(`Warning: Route ${routeName} not found at ${routePath}`);
    return null;
  }
};

// Import routes
const authRoutes = loadRoute('./routes/authRoutesSimple', 'authRoutesSimple');
const userRoutes = loadRoute('./routes/userRoutes', 'userRoutes');
const productRoutes = loadRoute('./routes/productRoutes', 'productRoutes');
const cartRoutes = loadRoute('./routes/cartRoutes', 'cartRoutes');
const transactionRoutes = loadRoute('./routes/transactionRoutes', 'transactionRoutes');
const categoryRoutes = loadRoute('./routes/categoryRoutes', 'categoryRoutes');
const thecloudalertRoutes = loadRoute('./routes/thecloudalertRoutes', 'thecloudalertRoutes');
const rajaongkirRoutes = loadRoute('./routes/rajaongkirRoutes', 'rajaongkirRoutes');
const binderbyteRoutes = loadRoute('./routes/binderbyteRoutes', 'binderbyteRoutes');
const reportRoutes = loadRoute('./routes/reportRoutes', 'reportRoutes');
const stockMovementRoutes = loadRoute('./routes/stockMovementRoutes', 'stockMovementRoutes');
const notificationRoutes = loadRoute('./routes/notificationRoutes', 'notificationRoutes');
const paymentLogRoutes = loadRoute('./routes/paymentLogRoutes', 'paymentLogRoutes');
const apiKeyRoutes = loadRoute('./routes/apiKeyRoutes', 'apiKeyRoutes');
const orderRoutes = loadRoute('./routes/orderRoutes', 'orderRoutes');

// Routes dengan pengecekan keberadaan
if (authRoutes) app.use('/api/auth', authRoutes);
if (userRoutes) app.use('/api/users', userRoutes);
if (categoryRoutes) app.use('/api/categories', categoryRoutes);
if (productRoutes) app.use('/api/products', productRoutes);
if (transactionRoutes) app.use('/api/transactions', transactionRoutes);
if (orderRoutes) app.use('/api/orders', orderRoutes);

// Routes yang mungkin tidak ada
const transactionDetailRoutes = loadRoute('./routes/transactionDetailRoutes', 'transactionDetailRoutes');
if (transactionDetailRoutes) app.use('/api/transaction-details', transactionDetailRoutes);

if (reportRoutes) app.use('/api/reports', reportRoutes);
if (cartRoutes) app.use('/api/cart', cartRoutes);
if (paymentLogRoutes) app.use('/api/payment-logs', paymentLogRoutes);
if (notificationRoutes) app.use('/api/notifications', notificationRoutes);
if (stockMovementRoutes) app.use('/api/stock-movements', stockMovementRoutes);

const paymentRoutes = loadRoute('./routes/paymentRoutes', 'paymentRoutes');
if (paymentRoutes) app.use('/api/payment', paymentRoutes);

const shippingRoutes = loadRoute('./routes/shippingRoutes', 'shippingRoutes');
if (shippingRoutes) app.use('/api/shipping', shippingRoutes);

if (rajaongkirRoutes) app.use('/api/rajaongkir', rajaongkirRoutes);
if (binderbyteRoutes) app.use('/api/binderbyte', binderbyteRoutes);
if (apiKeyRoutes) app.use('/api/api-keys', apiKeyRoutes);
if (thecloudalertRoutes) app.use('/api/thecloudalert', thecloudalertRoutes);

// Health check endpoint for Railway
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    service: 'Fashion Park API',
    version: '1.0.0'
  });
});

// Routing dasar
app.get('/', (req, res) => {
  res.json({ message: 'API Distro Fashion Park ready!' });
});

// Global 404 handler untuk routes yang tidak ditemukan
app.use('*', (req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Route not found',
    code: 404,
    path: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString()
  });
});

module.exports = app; 