const express = require('express');
const router = express.Router();
const db = require('../config/database');
const auth = require('../middlewares/index').auth;

// Add item to cart (requires authentication)
router.post('/add', auth, async (req, res) => {
  try {
    const { productId, quantity } = req.body;
    const userId = req.user.id;

    // Validate input
    if (!productId || !quantity || quantity <= 0) {
      return res.status(400).json({ 
        message: 'Product ID dan quantity harus diisi dengan benar' 
      });
    }

    // Check if product exists and has sufficient stock
    const [product] = await db.execute(
      'SELECT id, name, price, stock_quantity FROM products WHERE id = ?',
      [productId]
    );

    if (product.length === 0) {
      return res.status(404).json({ message: 'Produk tidak ditemukan' });
    }

    if (product[0].stock_quantity < quantity) {
      return res.status(400).json({ 
        message: `Stok tidak mencukupi. Tersedia: ${product[0].stock_quantity}` 
      });
    }

    // Check if item already exists in cart
    const [existingCartItem] = await db.execute(
      'SELECT id, quantity FROM cart WHERE user_id = ? AND product_id = ?',
      [userId, productId]
    );

    if (existingCartItem.length > 0) {
      // Update existing cart item quantity
      const newQuantity = existingCartItem[0].quantity + quantity;
      await db.execute(
        'UPDATE cart SET quantity = ?, updated_at = NOW() WHERE id = ?',
        [newQuantity, existingCartItem[0].id]
      );
    } else {
      // Add new item to cart
      await db.execute(
        'INSERT INTO cart (user_id, product_id, quantity, created_at, updated_at) VALUES (?, ?, ?, NOW(), NOW())',
        [userId, productId, quantity]
      );
    }

    res.status(200).json({ 
      message: 'Produk berhasil ditambahkan ke keranjang',
      productName: product[0].name
    });

  } catch (error) {
    console.error('Error adding to cart:', error);
    res.status(500).json({ 
      message: 'Terjadi kesalahan saat menambahkan ke keranjang' 
    });
  }
});

// Get user's cart items
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    const [cartItems] = await db.execute(`
      SELECT 
        c.id,
        c.quantity,
        c.created_at,
        p.id as product_id,
        p.name,
        p.price,
        p.main_image_id,
        p.stock_quantity
      FROM cart c
      JOIN products p ON c.product_id = p.id
      WHERE c.user_id = ?
      ORDER BY c.created_at DESC
    `, [userId]);

    res.status(200).json(cartItems);

  } catch (error) {
    console.error('Error fetching cart:', error);
    res.status(500).json({ 
      message: 'Terjadi kesalahan saat mengambil data keranjang' 
    });
  }
});

// Update cart item quantity
router.put('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity } = req.body;
    const userId = req.user.id;

    if (!quantity || quantity <= 0) {
      return res.status(400).json({ 
        message: 'Quantity harus lebih dari 0' 
      });
    }

    // Verify cart item belongs to user
    const [cartItem] = await db.execute(
      'SELECT id FROM cart WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    if (cartItem.length === 0) {
      return res.status(404).json({ message: 'Item keranjang tidak ditemukan' });
    }

    // Update quantity
    await db.execute(
      'UPDATE cart SET quantity = ?, updated_at = NOW() WHERE id = ?',
      [quantity, id]
    );

    res.status(200).json({ message: 'Quantity berhasil diupdate' });

  } catch (error) {
    console.error('Error updating cart:', error);
    res.status(500).json({ 
      message: 'Terjadi kesalahan saat update quantity' 
    });
  }
});

// Remove item from cart
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Verify cart item belongs to user
    const [cartItem] = await db.execute(
      'SELECT id FROM cart WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    if (cartItem.length === 0) {
      return res.status(404).json({ message: 'Item keranjang tidak ditemukan' });
    }

    // Remove item
    await db.execute('DELETE FROM cart WHERE id = ?', [id]);

    res.status(200).json({ message: 'Item berhasil dihapus dari keranjang' });

  } catch (error) {
    console.error('Error removing from cart:', error);
    res.status(500).json({ 
      message: 'Terjadi kesalahan saat menghapus item' 
    });
  }
});

// Clear entire cart (useful after successful checkout)
router.delete('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;

    await db.execute('DELETE FROM cart WHERE user_id = ?', [userId]);

    res.status(200).json({ message: 'Keranjang berhasil dikosongkan' });

  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).json({ 
      message: 'Terjadi kesalahan saat mengosongkan keranjang' 
    });
  }
});

module.exports = router; 