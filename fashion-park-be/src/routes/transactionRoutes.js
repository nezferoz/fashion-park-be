const express = require('express');
const router = express.Router();
const transactionController = require('../controllers/transactionController');
const auth = require('../middlewares/auth');
const authorizeRoles = require('../middlewares/role');
const db = require('../config/db');
const transactionModel = require('../models/transactionModel'); // Added missing import

router.get('/', auth, authorizeRoles('owner', 'admin', 'pelanggan', 'kasir'), transactionController.getAll);
router.get('/success', auth, authorizeRoles('owner', 'admin', 'pelanggan', 'kasir'), transactionController.getSuccessTransactions);
// Get transactions by kasir ID
router.get('/kasir/:id', auth, authorizeRoles('kasir', 'admin'), transactionController.getByKasirId);

// Get transactions for current kasir (using JWT token)
router.get('/kasir', auth, authorizeRoles('kasir', 'admin'), async (req, res) => {
  try {
    const kasirId = req.user.user_id || req.user.userId;
    if (!kasirId) {
      return res.status(400).json({ message: 'Kasir ID tidak ditemukan' });
    }
    
    const transactions = await transactionController.getByKasirId(req, res);
    return transactions;
  } catch (err) {
    console.error('Error getting current kasir transactions:', err);
    res.status(500).json({ 
      message: 'Gagal mengambil data transaksi kasir', 
      error: err.message 
    });
  }
});
// Get transactions by kasir ID for today
router.get('/kasir/:id/today', auth, authorizeRoles('kasir', 'admin'), async (req, res) => {
  try {
    const kasirId = req.params.id;
    const today = new Date().toISOString().split('T')[0]; // Format: YYYY-MM-DD
    
    const [rows] = await db.query(
      `SELECT t.*, 
              td.product_id, td.variant_id, td.quantity, td.unit_price, td.subtotal,
              p.product_name, p.image_url,
              pv.size as variant_name, pv.stock_quantity as variant_stock
       FROM transactions t
       LEFT JOIN transaction_details td ON t.transaction_id = td.transaction_id
       LEFT JOIN products p ON td.product_id = p.product_id
       LEFT JOIN product_variants pv ON td.variant_id = pv.variant_id
       WHERE t.cashier_id = ? 
         AND DATE(t.transaction_date) = ?
         AND t.payment_status = 'paid'
       ORDER BY t.transaction_date DESC`,
      [kasirId, today]
    );
    
    // Group by transaction
    const transactions = [];
    const transactionMap = new Map();
    
    rows.forEach(row => {
      if (!transactionMap.has(row.transaction_id)) {
        const transaction = {
          transaction_id: row.transaction_id,
          transaction_code: row.transaction_code,
          transaction_date: row.transaction_date,
          total_amount: row.total_amount,
          payment_method: row.payment_method,
          payment_status: row.payment_status,
          transaction_details: []
        };
        transactionMap.set(row.transaction_id, transaction);
        transactions.push(transaction);
      }
      
      if (row.product_id) {
        transactionMap.get(row.transaction_id).transaction_details.push({
          product_id: row.product_id,
          variant_id: row.variant_id,
          quantity: row.quantity,
          unit_price: row.unit_price,
          subtotal: row.subtotal,
          product_name: row.product_name,
          image_url: row.image_url,
          variant_name: row.variant_name,
          variant_stock: row.variant_stock
        });
      }
    });
    
    res.json(transactions);
  } catch (err) {
    console.error('Error getting kasir transactions for today:', err);
    res.status(500).json({ 
      message: 'Gagal mengambil data transaksi kasir hari ini', 
      error: err.message 
    });
  }
});
router.get('/admin/online', auth, authorizeRoles('admin'), transactionController.getOnlineTransactionsForAdmin);
router.get('/web-only', auth, authorizeRoles('admin', 'owner'), transactionController.getWebOnlyTransactions);
router.get('/dashboard-stats', auth, authorizeRoles('admin', 'owner'), transactionController.getDashboardStats);
router.get('/kpi', auth, authorizeRoles('admin', 'owner'), transactionController.getKPIData);
router.get('/user/:userId', transactionController.getByUserId);
router.get('/status/:order_id', transactionController.getStatusByOrderId);
router.get('/:id/details', auth, authorizeRoles('owner', 'admin', 'kasir'), transactionController.getTransactionDetails);
router.get('/:id/details/user', auth, transactionController.getTransactionDetailsForUser);
router.get('/:id', auth, authorizeRoles('owner', 'admin', 'kasir'), transactionController.getById);
router.post('/', auth, authorizeRoles('owner', 'admin', 'kasir'), transactionController.create);

// POST khusus untuk transaksi kasir - OTOMATIS SUCCESS
router.post('/kasir', auth, authorizeRoles('kasir'), async (req, res) => {
  try {
    console.log('Creating kasir transaction:', req.body);
    
    // Pastikan transaksi kasir OTOMATIS SUCCESS
    const transactionData = {
      ...req.body,
      payment_status: 'paid', // OTOMATIS PAID
      status: 'completed',    // OTOMATIS COMPLETED
      reduce_stock_now: true  // Stok langsung berkurang
    };
    
    console.log('Modified transaction data for kasir:', transactionData);
    
    const id = await transactionModel.createTransaction(transactionData);
    
    console.log(`✅ Kasir transaction created successfully with ID: ${id}`);
    console.log(`✅ Status: ${transactionData.status}, Payment Status: ${transactionData.payment_status}`);
    
    res.status(201).json({ 
      message: 'Transaksi kasir berhasil dibuat', 
      transaction_id: id,
      status: transactionData.status,
      payment_status: transactionData.payment_status
    });
  } catch (err) {
    console.error('❌ Error creating kasir transaction:', err);
    res.status(500).json({ 
      message: 'Gagal membuat transaksi kasir', 
      error: err.message 
    });
  }
});

// Update order status and resi
router.put('/:transaction_id', auth, authorizeRoles('admin', 'owner'), transactionController.updateOrder);

module.exports = router; 