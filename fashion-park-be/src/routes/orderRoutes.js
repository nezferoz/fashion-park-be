const express = require('express');
const router = express.Router();
const { auth, authorizeRoles } = require('../middlewares/index');

// GET /api/orders - Get online orders only (admin/pemilik only)
router.get('/', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const db = require('../config/db');
    
    // Get only online orders (exclude kasir orders)
    const [orders] = await db.execute(`
      SELECT 
        t.transaction_id,
        t.transaction_code,
        t.user_id,
        t.total_amount,
        t.shipping_cost,
        t.courier,
        t.status,
        t.payment_method,
        t.created_at,
        t.transaction_date,
        u.name as customer_name,
        u.email as customer_email,
        u.phone as customer_phone,
        u.address as customer_address,
        u.role as customer_role,
        'Online' as transaction_type
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.userId
      WHERE u.role != 'kasir' AND t.user_id IS NOT NULL
      ORDER BY t.created_at DESC
    `);
    
    // Get transaction details for each order
    const ordersWithDetails = await Promise.all(orders.map(async (order) => {
      const [details] = await db.execute(`
        SELECT 
          td.detail_id,
          td.product_id,
          td.variant_id,
          td.quantity,
          td.unit_price,
          td.subtotal,
          p.product_name,
          p.image_url,
          pv.size,
          pv.variant_id
        FROM transaction_details td
        LEFT JOIN products p ON td.product_id = p.product_id
        LEFT JOIN product_variants pv ON td.variant_id = pv.variant_id
        WHERE td.transaction_id = ?
      `, [order.transaction_id]);
      
      return {
        ...order,
        items: details,
        total_items: details.reduce((sum, item) => sum + item.quantity, 0)
      };
    }));
    
    res.json({
      success: true,
      data: ordersWithDetails,
      total: ordersWithDetails.length,
      note: 'Admin hanya melihat orders online (customer orders)'
    });
    
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// GET /api/orders/:id - Get order by ID
router.get('/:id', auth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.userId;
    const userRole = req.user.role;
    
    const db = require('../config/db');
    
    // Get order details
    const [orders] = await db.execute(`
      SELECT 
        t.transaction_id,
        t.transaction_code,
        t.user_id,
        t.total_amount,
        t.shipping_cost,
        t.courier,
        t.status,
        t.payment_method,
        t.created_at,
        t.transaction_date,
        u.name as customer_name,
        u.email as customer_email,
        u.phone as customer_phone,
        u.address as customer_address,
        u.role as customer_role
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.userId
      WHERE t.transaction_id = ?
    `, [orderId]);
    
    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order tidak ditemukan'
      });
    }
    
    const order = orders[0];
    
    // Check if user can access this order
    if (userRole !== 'admin' && userRole !== 'pemilik' && order.user_id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Tidak memiliki akses ke order ini'
      });
    }
    
    // Get order items
    const [items] = await db.execute(`
      SELECT 
        td.detail_id,
        td.product_id,
        td.variant_id,
        td.quantity,
        td.unit_price,
        td.subtotal,
        p.product_name,
        p.image_url,
        pv.size,
        pv.variant_id
      FROM transaction_details td
      LEFT JOIN products p ON td.product_id = p.product_id
      LEFT JOIN product_variants pv ON td.variant_id = pv.variant_id
      WHERE td.transaction_id = ?
    `, [orderId]);
    
    const orderWithItems = {
      ...order,
      items: items,
      total_items: items.reduce((sum, item) => sum + item.quantity, 0)
    };
    
    res.json({
      success: true,
      data: orderWithItems
    });
    
  } catch (error) {
    console.error('Error fetching order details:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// POST /api/orders - Create new order
router.post('/', auth, async (req, res) => {
  try {
    const { items, total_amount, shipping_cost, courier, shipping_address } = req.body;
    const userId = req.user.userId;
    
    // Validate required fields
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Items are required and must be an array'
      });
    }
    
    if (!total_amount || total_amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Total amount must be greater than 0'
      });
    }
    
    if (!shipping_cost || shipping_cost < 0) {
      return res.status(400).json({
        success: false,
        message: 'Shipping cost must be 0 or greater'
      });
    }
    
    if (!courier) {
      return res.status(400).json({
        success: false,
        message: 'Courier is required'
      });
    }
    
    // Create order in database
    const db = require('../config/db');
    
    // Generate transaction code for online orders
    const transactionCode = `ORDER-${Date.now()}`;
    
    // Insert into transactions table
    const [transactionResult] = await db.execute(
      'INSERT INTO transactions (transaction_code, user_id, total_amount, shipping_cost, courier, status, payment_method, payment_status, final_amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())',
      [transactionCode, userId, total_amount, shipping_cost, courier, 'pending', 'midtrans', 'PENDING', total_amount + shipping_cost]
    );
    
    const transactionId = transactionResult.insertId;
    
    // Insert transaction details and reduce stock
    for (const item of items) {
      // Insert transaction details
      await db.execute(
        'INSERT INTO transaction_details (transaction_id, product_id, variant_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [transactionId, item.product_id, item.variant_id || null, item.quantity, item.unit_price, item.quantity * item.unit_price]
      );
      
      // Reduce product stock
      if (item.variant_id) {
        // Reduce variant stock
        await db.execute(
          'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE variant_id = ? AND stock_quantity >= ?',
          [item.quantity, item.variant_id, item.quantity]
        );
        
        // Check if stock update was successful
        const [stockCheck] = await db.execute(
          'SELECT stock_quantity FROM product_variants WHERE variant_id = ?',
          [item.variant_id]
        );
        
        if (stockCheck.length === 0 || stockCheck[0].stock_quantity < 0) {
          throw new Error(`Insufficient stock for variant ID ${item.variant_id}`);
        }
      } else {
        // Reduce main product stock
        await db.execute(
          'UPDATE products SET stock = stock - ? WHERE product_id = ? AND stock >= ?',
          [item.quantity, item.product_id, item.quantity]
        );
        
        // Check if stock update was successful
        const [stockCheck] = await db.execute(
          'SELECT stock FROM products WHERE product_id = ?',
          [item.product_id]
        );
        
        if (stockCheck.length === 0 || stockCheck[0].stock < 0) {
          throw new Error(`Insufficient stock for product ID ${item.product_id}`);
        }
      }
    }
    
    res.json({
      success: true,
      message: 'Order created successfully',
      order_id: transactionId,
      data: {
        transaction_id: transactionId,
        user_id: userId,
        total_amount: total_amount,
        shipping_cost: shipping_cost,
        courier: courier,
        shipping_address: shipping_address,
        status: 'pending',
        payment_method: 'midtrans',
        items: items
      }
    });
    
  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create order',
      error: error.message
    });
  }
});

// POST /api/orders/:id/clear-cart - Clear cart items after successful order
router.post('/:id/clear-cart', auth, async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user.userId;
    
    // Verify order belongs to user
    const db = require('../config/db');
    const [orderCheck] = await db.execute(
      'SELECT transaction_id FROM transactions WHERE transaction_id = ? AND user_id = ?',
      [orderId, userId]
    );
    
    if (orderCheck.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found or access denied'
      });
    }
    
    // Get order items to remove from cart
    const [orderItems] = await db.execute(
      'SELECT product_id, variant_id, quantity FROM transaction_details WHERE transaction_id = ?',
      [orderId]
    );
    
    // Remove items from cart
    for (const item of orderItems) {
      if (item.variant_id) {
        // Remove variant from cart
        await db.execute(
          'DELETE FROM cart WHERE user_id = ? AND product_id = ? AND variant_id = ?',
          [userId, item.product_id, item.variant_id]
        );
      } else {
        // Remove main product from cart
        await db.execute(
          'DELETE FROM cart WHERE user_id = ? AND product_id = ? AND variant_id IS NULL',
          [userId, item.product_id]
        );
      }
    }
    
    res.json({
      success: true,
      message: 'Cart cleared successfully',
      items_removed: orderItems.length
    });
    
  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cart',
      error: error.message
    });
  }
});

// PUT /api/orders/:id/status - Update order status
router.put('/:id/status', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const orderId = req.params.id;
    const { status } = req.body;
    
    // Map status bahasa Indonesia ke bahasa Inggris
    const statusMapping = {
      'menunggu pembayaran': 'pending',
      'diproses': 'processing',
      'dikirim': 'shipped',
      'selesai': 'delivered',
      'dibatalkan': 'cancelled',
      'pending': 'pending',
      'processing': 'processing',
      'shipped': 'shipped',
      'delivered': 'delivered',
      'cancelled': 'cancelled'
    };
    
    const englishStatus = statusMapping[status];
    if (!englishStatus) {
      const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'menunggu pembayaran', 'diproses', 'dikirim', 'selesai', 'dibatalkan'];
      return res.status(400).json({
        success: false,
        message: 'Status tidak valid. Status yang diizinkan: ' + validStatuses.join(', ')
      });
    }
    
    const db = require('../config/db');
    
    // Update order status
    await db.execute(
      'UPDATE transactions SET status = ?, updated_at = NOW() WHERE transaction_id = ?',
      [englishStatus, orderId]
    );
    
    // Get updated order
    const [updatedOrder] = await db.execute(
      'SELECT * FROM transactions WHERE transaction_id = ?',
      [orderId]
    );
    
    if (updatedOrder.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order tidak ditemukan'
      });
    }
    
    res.json({
      success: true,
      message: `Order ${orderId} status berhasil diupdate ke ${englishStatus}`,
      data: {
        order_id: orderId,
        status: englishStatus,
        updated_at: new Date()
      }
    });
    
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// GET /api/orders/filter/type - Filter orders by order status
router.get('/filter/type/:type', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const { type } = req.params;
    const db = require('../config/db');
    
    // Admin only sees online orders, so filter accordingly
    let query = `
      SELECT 
        t.transaction_id,
        t.transaction_code,
        t.user_id,
        t.total_amount,
        t.shipping_cost,
        t.courier,
        t.status,
        t.payment_method,
        t.created_at,
        t.transaction_date,
        u.name as customer_name,
        u.email as customer_email,
        u.phone as customer_phone,
        u.address as customer_address,
        u.role as customer_role,
        'Online' as transaction_type
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.userId
      WHERE u.role != 'kasir' AND t.user_id IS NOT NULL
    `;
    
    // Additional filtering if needed
    if (type === 'pending') {
      query += ` AND t.status = 'pending'`;
    } else if (type === 'confirmed') {
      query += ` AND t.status = 'confirmed'`;
    } else if (type === 'processing') {
      query += ` AND t.status = 'processing'`;
    } else if (type === 'shipped') {
      query += ` AND t.status = 'shipped'`;
    } else if (type === 'delivered') {
      query += ` AND t.status = 'delivered'`;
    } else if (type === 'completed') {
      query += ` AND t.status = 'completed'`;
    } else if (type === 'cancelled') {
      query += ` AND t.status = 'cancelled'`;
    }
    
    query += ` ORDER BY t.created_at DESC`;
    
    const [orders] = await db.execute(query);
    
    // Get transaction details for each order
    const ordersWithDetails = await Promise.all(orders.map(async (order) => {
      const [details] = await db.execute(`
        SELECT 
          td.detail_id,
          td.product_id,
          td.variant_id,
          td.quantity,
          td.unit_price,
          td.subtotal,
          p.product_name,
          p.image_url,
          pv.size,
          pv.variant_id
        FROM transaction_details td
        LEFT JOIN products p ON td.product_id = p.product_id
        LEFT JOIN product_variants pv ON td.variant_id = pv.variant_id
        WHERE td.transaction_id = ?
      `, [order.transaction_id]);
      
      return {
        ...order,
        items: details,
        total_items: details.reduce((sum, item) => sum + item.quantity, 0)
      };
    }));
    
    res.json({
      success: true,
      data: ordersWithDetails,
      total: ordersWithDetails.length,
      filter_type: type,
      note: 'Admin hanya melihat orders online (customer orders)'
    });
    
  } catch (error) {
    console.error('Error filtering orders:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// GET /api/orders/kasir - Get kasir orders only (for internal use)
router.get('/kasir', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const db = require('../config/db');
    
    // Get only kasir orders (offline transactions)
    const [orders] = await db.execute(`
      SELECT 
        t.transaction_id,
        t.transaction_code,
        t.user_id,
        t.total_amount,
        t.shipping_cost,
        t.courier,
        t.status,
        t.payment_method,
        t.created_at,
        t.transaction_date,
        u.name as kasir_name,
        u.email as kasir_email,
        u.role as user_role,
        'Offline' as transaction_type
      FROM transactions t
      LEFT JOIN users u ON t.user_id = u.userId
      WHERE u.role = 'kasir'
      ORDER BY t.created_at DESC
    `);
    
    // Get transaction details for each order
    const ordersWithDetails = await Promise.all(orders.map(async (order) => {
      const [details] = await db.execute(`
        SELECT 
          td.detail_id,
          td.product_id,
          td.variant_id,
          td.quantity,
          td.unit_price,
          td.subtotal,
          p.product_name,
          p.image_url,
          pv.size,
          pv.variant_id
        FROM transaction_details td
        LEFT JOIN products p ON td.product_id = p.product_id
        LEFT JOIN product_variants pv ON td.variant_id = pv.variant_id
        WHERE td.transaction_id = ?
      `, [order.transaction_id]);
      
      return {
        ...order,
        items: details,
        total_items: details.reduce((sum, item) => sum + item.quantity, 0)
      };
    }));
    
    res.json({
      success: true,
      data: ordersWithDetails,
      total: ordersWithDetails.length,
      note: 'Kasir orders (offline transactions) - untuk keperluan internal'
    });
    
  } catch (error) {
    console.error('Error fetching kasir orders:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// DELETE /api/orders/:id - Delete order
router.delete('/:id', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const orderId = req.params.id;
    
    const db = require('../config/db');
    
    // Check if order exists
    const [orderCheck] = await db.execute(
      'SELECT transaction_id FROM transactions WHERE transaction_id = ?',
      [orderId]
    );
    
    if (orderCheck.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order tidak ditemukan'
      });
    }
    
    // Delete transaction details first
    await db.execute(
      'DELETE FROM transaction_details WHERE transaction_id = ?',
      [orderId]
    );
    
    // Delete transaction
    await db.execute(
      'DELETE FROM transactions WHERE transaction_id = ?',
      [orderId]
    );
    
    res.json({
      success: true,
      message: `Order ${orderId} berhasil dihapus`
    });
    
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ 
      success: false,
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

module.exports = router;
