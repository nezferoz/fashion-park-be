const express = require('express');
const router = express.Router();
const { auth } = require('../middlewares/index');

// POST /api/payment/midtrans - Create Midtrans payment
router.post('/midtrans', auth, async (req, res) => {
  try {
    const { 
      order_id, 
      gross_amount, 
      customer, 
      payment_type, 
      items, 
      courier, 
      shipping_cost 
    } = req.body;
    
    // Validate required fields
    if (!order_id || !gross_amount || !customer || !payment_type) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }
    
    // Get Midtrans configuration - try database first, then environment variables
    let serverKey, clientKey;
    let db;
    
    try {
      db = require('../config/db');
      const [apiKeys] = await db.execute('SELECT * FROM api_keys WHERE service_name = ?', ['midtrans']);
      
      if (apiKeys && apiKeys.length > 0) {
        serverKey = apiKeys[0].api_key;
        // Note: database doesn't have client_key column, so we'll use environment variable
        clientKey = process.env.MIDTRANS_CLIENT_KEY;
        console.log('✅ Using Midtrans server key from database, client key from environment');
      }
    } catch (dbError) {
      console.log('⚠️ Database error, falling back to environment variables');
    }
    
    // Fallback to environment variables if database fails or no key found
    if (!serverKey) {
      serverKey = process.env.MIDTRANS_SERVER_KEY;
      clientKey = process.env.MIDTRANS_CLIENT_KEY;
      console.log('✅ Using Midtrans API keys from environment variables');
      console.log('🔑 Server Key:', serverKey ? '***HIDDEN***' : 'NULL');
      console.log('🔑 Client Key:', clientKey ? '***HIDDEN***' : 'NULL');
    }
    
    if (!serverKey) {
      return res.status(500).json({
        success: false,
        message: 'Midtrans API key not configured in database or environment variables'
      });
    }
    
         const midtransConfig = {
       serverKey: serverKey,
       clientKey: clientKey,
       isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true'
     };
     
     console.log('🔧 Midtrans Config:', {
       serverKey: serverKey ? '***HIDDEN***' : 'NULL',
       clientKey: clientKey ? '***HIDDEN***' : 'NULL',
       isProduction: midtransConfig.isProduction
     });
    
    // Create Midtrans Snap transaction
    const midtransClient = require('midtrans-client');
    const snap = new midtransClient.Snap({
      isProduction: midtransConfig.isProduction,
      serverKey: midtransConfig.serverKey,
      clientKey: midtransConfig.clientKey
    });
    
    // Prepare transaction details
    const transactionDetails = {
      transaction_details: {
        order_id: order_id.toString(),
        gross_amount: parseInt(gross_amount)
      },
      customer_details: {
        first_name: customer.first_name,
        email: customer.email,
        phone: customer.phone
      },
      item_details: (items || transaction_details || []).map(item => ({
        id: item.id || item.product_id,
        price: parseInt(item.price || item.unit_price),
        quantity: parseInt(item.quantity || item.qty),
        name: item.name || `Product ${item.id || item.product_id}`
      }))
    };
    
    // Add shipping cost as item
    if (shipping_cost && shipping_cost > 0) {
      transactionDetails.item_details.push({
        id: 'shipping',
        price: parseInt(shipping_cost),
        quantity: 1,
        name: `Shipping Cost (${courier})`
      });
    }
    
    // Configure payment methods based on payment_type
    if (payment_type === 'qris') {
      transactionDetails.enabled_payments = ['gopay', 'shopeepay'];
      transactionDetails.callbacks = {
        finish: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pelanggan/status-pembayaran?order_id=${order_id}`
      };
    } else if (payment_type === 'bank_transfer') {
      transactionDetails.enabled_payments = ['bca_va', 'bni_va', 'bri_va', 'mandiri_va'];
      transactionDetails.callbacks = {
        finish: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pelanggan/status-pembayaran?order_id=${order_id}`
      };
    }
    
    console.log('Midtrans transaction details:', transactionDetails);
    
    // Create Snap token
    const snapToken = await snap.createTransaction(transactionDetails);
    
    // Update order status to 'payment_pending'
    try {
      if (db) {
        await db.execute(
          'UPDATE transactions SET status = ? WHERE id = ?',
          ['payment_pending', order_id]
        );
        console.log('✅ Transaction status updated to payment_pending');
      } else {
        console.log('⚠️ Database connection not available, skipping status update');
      }
    } catch (dbError) {
      console.log('⚠️ Could not update transaction status in database:', dbError.message);
      // Continue anyway - payment token was created successfully
    }
    
    res.json({
      success: true,
      message: 'Payment token created successfully',
      token: snapToken.token,
      redirect_url: snapToken.redirect_url,
      order_id: order_id,
      payment_type: payment_type
    });
    
  } catch (error) {
    console.error('Error creating Midtrans payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create payment',
      error: error.message
    });
  }
});

// POST /api/payment/qris - Create QRIS payment
router.post('/qris', auth, async (req, res) => {
  try {
    const { 
      order_id, 
      gross_amount, 
      customer, 
      payment_type, 
      transaction_details 
    } = req.body;
    
    console.log('QRIS payment request:', req.body);
    
    // Validate required fields
    if (!order_id || !gross_amount || !customer) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields for QRIS payment'
      });
    }
    
    // Get Midtrans configuration
    let serverKey, clientKey;
    let db;
    
    try {
      db = require('../config/db');
      const [apiKeys] = await db.execute('SELECT * FROM api_keys WHERE service_name = ?', ['midtrans']);
      
      if (apiKeys && apiKeys.length > 0) {
        serverKey = apiKeys[0].api_key;
        clientKey = process.env.MIDTRANS_CLIENT_KEY;
        console.log('✅ Using Midtrans server key from database, client key from environment');
      }
    } catch (dbError) {
      console.log('⚠️ Database error, falling back to environment variables');
    }
    
    if (!serverKey) {
      serverKey = process.env.MIDTRANS_SERVER_KEY;
      clientKey = process.env.MIDTRANS_CLIENT_KEY;
      console.log('✅ Using Midtrans API keys from environment variables');
    }
    
    if (!serverKey) {
      return res.status(500).json({
        success: false,
        message: 'Midtrans API key not configured'
      });
    }
    
    const midtransConfig = {
      serverKey: serverKey,
      clientKey: clientKey,
      isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true'
    };
    
    // Create Midtrans Snap transaction
    const midtransClient = require('midtrans-client');
    const snap = new midtransClient.Snap({
      isProduction: midtransConfig.isProduction,
      serverKey: midtransConfig.serverKey,
      clientKey: midtransConfig.clientKey
    });
    
    // Prepare transaction details for QRIS
    const transactionDetails = {
      transaction_details: {
        order_id: order_id.toString(),
        gross_amount: parseInt(gross_amount)
      },
      customer_details: {
        first_name: customer.name || 'Customer',
        email: customer.email || 'customer@example.com',
        phone: customer.phone || '08123456789'
      },
      item_details: transaction_details ? transaction_details.map(item => ({
        id: item.id || item.product_id,
        price: parseInt(item.price || item.unit_price),
        quantity: parseInt(item.quantity || item.qty),
        name: item.name || `Product ${item.id || item.product_id}`
      })) : [{
        id: 'product',
        price: parseInt(gross_amount),
        quantity: 1,
        name: 'Product Purchase'
      }],
      enabled_payments: ['gopay', 'shopeepay'],
      callbacks: {
        finish: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/pelanggan/status-pembayaran?order_id=${order_id}`
      }
    };
    
    console.log('QRIS transaction details:', transactionDetails);
    
    // Create Snap token
    const snapToken = await snap.createTransaction(transactionDetails);
    
    res.json({
      success: true,
      message: 'QRIS payment token created successfully',
      token: snapToken.token,
      redirect_url: snapToken.redirect_url,
      order_id: order_id,
      payment_type: 'qris'
    });
    
  } catch (error) {
    console.error('Error creating QRIS payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create QRIS payment',
      error: error.message
    });
  }
});

// POST /api/payment/qris/success - Handle QRIS payment success
router.post('/qris/success', auth, async (req, res) => {
  try {
    const { order_id, gross_amount, transaction_details } = req.body;
    
    console.log('QRIS success request:', req.body);
    
    if (!order_id || !gross_amount || !transaction_details) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields for QRIS success'
      });
    }
    
    // Get user ID from auth middleware
    const kasirId = req.user.user_id;
    
    // Prepare transaction data - KASIR OTOMATIS SUKSES
    const transactionData = {
      transaction_code: order_id,
      user_id: null, // QRIS payment without user
      cashier_id: kasirId,
      total_amount: gross_amount,
      discount: 0,
      final_amount: gross_amount,
      payment_method: 'qris',
      payment_status: 'paid', // OTOMATIS PAID
      status: 'completed', // OTOMATIS COMPLETED
      payment_reference: `QRIS-${Date.now()}`,
      reduce_stock_now: true
    };
    
    // Save transaction to database
    const db = require('../config/db');
    
    // Insert main transaction dengan transaction_date
    const [transactionResult] = await db.execute(
      'INSERT INTO transactions (transaction_code, user_id, cashier_id, total_amount, discount, final_amount, payment_method, payment_status, status, payment_reference, created_at, transaction_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())',
      [transactionData.transaction_code, transactionData.user_id, transactionData.cashier_id, transactionData.total_amount, transactionData.discount, transactionData.final_amount, transactionData.payment_method, transactionData.payment_status, transactionData.status, transactionData.payment_reference]
    );
    
    const transactionId = transactionResult.insertId;
    
    // Insert transaction details
    for (const detail of transaction_details) {
      await db.execute(
        'INSERT INTO transaction_details (transaction_id, product_id, variant_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [transactionId, detail.product_id, detail.variant_id, detail.quantity, detail.unit_price, detail.subtotal]
      );
      
      // Reduce stock OTOMATIS
      if (detail.variant_id) {
        await db.execute(
          'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE variant_id = ?',
          [detail.quantity, detail.variant_id]
        );
      } else {
        await db.execute(
          'UPDATE products SET total_stock = total_stock - ? WHERE product_id = ?',
          [detail.quantity, detail.product_id]
        );
      }
    }
    
    console.log(`✅ QRIS transaction ${order_id} saved successfully with ID: ${transactionId}`);
    console.log(`✅ Status: ${transactionData.status}, Payment Status: ${transactionData.payment_status}`);
    console.log(`✅ Stock reduced automatically for kasir transaction`);
    
    res.json({
      success: true,
      message: 'QRIS transaction saved successfully',
      transaction_id: transactionId,
      order_id: order_id
    });
    
  } catch (error) {
    console.error('Error saving QRIS transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save QRIS transaction',
      error: error.message
    });
  }
});

// POST /api/payment/midtrans/success - Handle Midtrans payment success
router.post('/midtrans/success', auth, async (req, res) => {
  try {
    const { order_id, gross_amount, transaction_details } = req.body;
    
    console.log('Midtrans success request:', req.body);
    
    if (!order_id || !gross_amount || !transaction_details) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields for Midtrans success'
      });
    }
    
    // Get user ID from auth middleware
    const kasirId = req.user.user_id;
    
    // Prepare transaction data - KASIR OTOMATIS SUKSES
    const transactionData = {
      transaction_code: order_id,
      user_id: null, // Midtrans payment without user
      cashier_id: kasirId,
      total_amount: gross_amount,
      discount: 0,
      final_amount: gross_amount,
      payment_method: 'bank_transfer',
      payment_status: 'paid', // OTOMATIS PAID
      status: 'completed', // OTOMATIS COMPLETED
      payment_reference: `MIDTRANS-${Date.now()}`,
      reduce_stock_now: true
    };
    
    // Save transaction to database
    const db = require('../config/db');
    
    // Insert main transaction dengan transaction_date
    const [transactionResult] = await db.execute(
      'INSERT INTO transactions (transaction_code, user_id, cashier_id, total_amount, discount, final_amount, payment_method, payment_status, status, payment_reference, created_at, transaction_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())',
      [transactionData.transaction_code, transactionData.user_id, transactionData.cashier_id, transactionData.total_amount, transactionData.discount, transactionData.final_amount, transactionData.payment_method, transactionData.payment_status, transactionData.status, transactionData.payment_reference]
    );
    
    const transactionId = transactionResult.insertId;
    
    // Insert transaction details
    for (const detail of transaction_details) {
      await db.execute(
        'INSERT INTO transaction_details (transaction_id, product_id, variant_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [transactionId, detail.product_id, detail.variant_id, detail.quantity, detail.unit_price, detail.subtotal]
      );
      
      // Reduce stock OTOMATIS
      if (detail.variant_id) {
        await db.execute(
          'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE variant_id = ?',
          [detail.quantity, detail.variant_id]
        );
      } else {
        await db.execute(
          'UPDATE products SET total_stock = total_stock - ? WHERE product_id = ?',
          [detail.quantity, detail.product_id]
        );
      }
    }
    
    console.log(`✅ Midtrans transaction ${order_id} saved successfully with ID: ${transactionId}`);
    console.log(`✅ Status: ${transactionData.status}, Payment Status: ${transactionData.payment_status}`);
    console.log(`✅ Stock reduced automatically for kasir transaction`);
    
    res.json({
      success: true,
      message: 'Midtrans transaction saved successfully',
      transaction_id: transactionId,
      order_id: order_id
    });
    
  } catch (error) {
    console.error('Error saving Midtrans transaction:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save Midtrans transaction',
      error: error.message
    });
  }
});

// POST /api/payment/midtrans-callback - Handle Midtrans payment notifications
router.post('/midtrans-callback', async (req, res) => {
  try {
    console.log('Midtrans callback received:', req.body);
    
    const { 
      order_id, 
      transaction_status, 
      payment_type, 
      fraud_status,
      signature_key,
      gross_amount,
      transaction_id
    } = req.body;
    
    // Validate signature (optional but recommended for production)
    // For now, we'll just log the callback
    
    // Update transaction status based on callback
    let status = 'pending';
    let payment_status = 'pending';
    
    switch (transaction_status) {
      case 'capture':
      case 'settlement':
        status = 'paid';
        payment_status = 'paid';
        break;
      case 'pending':
        status = 'payment_pending';
        payment_status = 'pending';
        break;
      case 'deny':
      case 'expire':
      case 'cancel':
        status = 'cancelled';
        payment_status = 'failed';
        break;
      default:
        status = 'pending';
        payment_status = 'pending';
    }
    
    // Update database if we have order_id
    if (order_id) {
      try {
        const db = require('../config/db');
        await db.execute(
          'UPDATE transactions SET status = ?, payment_status = ? WHERE transaction_code = ?',
          [status, payment_status, order_id]
        );
        console.log(`✅ Transaction ${order_id} updated to status: ${status}`);
      } catch (dbError) {
        console.log('⚠️ Could not update transaction status in database:', dbError.message);
      }
    }
    
    res.json({
      success: true,
      message: 'Callback processed successfully',
      order_id,
      status,
      payment_status
    });
    
  } catch (error) {
    console.error('Error processing Midtrans callback:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process callback',
      error: error.message
    });
  }
});

// GET /api/payment/status/:order_id - Get payment status
router.get('/status/:order_id', auth, async (req, res) => {
  try {
    const orderId = req.params.order_id;
    
    // Get transaction status from database
    const db = require('../config/db');
    const [transactions] = await db.execute(
      'SELECT * FROM transactions WHERE id = ? AND user_id = ?',
      [orderId, req.user.user_id]
    );
    
    if (transactions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    const transaction = transactions[0];
    
    res.json({
      success: true,
      data: {
        order_id: transaction.id,
        status: transaction.status,
        total_amount: transaction.total_amount,
        shipping_cost: transaction.shipping_cost,
        courier: transaction.courier,
        payment_method: transaction.payment_method,
        created_at: transaction.created_at
      }
    });
    
  } catch (error) {
    console.error('Error getting payment status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get payment status',
      error: error.message
    });
  }
});

module.exports = router;
