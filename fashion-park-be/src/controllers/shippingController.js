const db = require('../config/db');
const axios = require('axios');

const RAJAONGKIR_URL = 'https://rajaongkir.komerce.id/api/v1';

// Ambil API Key RajaOngkir dari DB
const getRajaOngkirApiKey = async () => {
  try {
    const apiKeyData = await db.query('SELECT api_key FROM api_keys WHERE service_name = "rajaongkir"');
    if (!apiKeyData || apiKeyData.length === 0) {
      console.log('API key RajaOngkir tidak ditemukan di database');
      return null;
    }
    return apiKeyData[0].api_key;
  } catch (error) {
    console.error('Error getting RajaOngkir API key:', error);
    return null;
  }
};

// Get Shipping Cost menggunakan RajaOngkir
const getShippingCost = async (req, res) => {
  try {
    const { origin, destination, weight, courier } = req.body;
    
    if (!origin || !destination || !weight || !courier) {
      return res.status(400).json({ 
        message: 'origin, destination, weight, dan courier diperlukan' 
      });
    }
    
    console.log('Getting shipping cost from RajaOngkir API...');
    
    const rajaOngkirApiKey = await getRajaOngkirApiKey();
    if (!rajaOngkirApiKey) {
      return res.status(500).json({ 
        message: 'RajaOngkir API key tidak ditemukan. Silakan hubungi administrator.' 
      });
    }
    
    // Gunakan endpoint RajaOngkir untuk shipping cost
    const response = await axios.post(`${RAJAONGKIR_URL}/cost`, {
      origin: origin,
      destination: destination,
      weight: weight,
      courier: courier
    }, {
      headers: {
        'key': rajaOngkirApiKey,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('RajaOngkir shipping cost response:', response.data);
    
    // Transform response ke format yang diharapkan
    const shippingCosts = (response.data.rajaongkir?.results?.[0]?.costs || []).map(cost => ({
      service: cost.service,
      description: cost.description,
      cost: cost.cost?.[0]?.value || 0,
      etd: cost.cost?.[0]?.etd || '',
      note: cost.cost?.[0]?.note || ''
    }));
    
    res.json({
      success: true,
      message: 'Shipping cost berhasil diambil dari RajaOngkir API',
      data: {
        origin: response.data.rajaongkir?.origin_details || {},
        destination: response.data.rajaongkir?.destination_details || {},
        costs: shippingCosts,
        note: 'RajaOngkir API V2 (Komerce)'
      }
    });
    
  } catch (err) {
    console.error('RajaOngkir shipping cost error:', err.message);
    
    if (err.response?.data) {
      console.error('RajaOngkir API error response:', err.response.data);
      return res.status(err.response.status || 500).json({
        success: false,
        message: 'Gagal mengambil shipping cost dari RajaOngkir API',
        error: err.response.data?.message || err.message
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil shipping cost dari RajaOngkir API',
      error: err.message
    });
  }
};

// Get Available Couriers
const getAvailableCouriers = async (req, res) => {
  try {
    const couriers = [
      { code: 'jne', name: 'JNE Express' },
      { code: 'pos', name: 'POS Indonesia' },
      { code: 'tiki', name: 'TIKI' },
      { code: 'sicepat', name: 'SiCepat Express' },
      { code: 'jnt', name: 'J&T Express' },
      { code: 'anteraja', name: 'AnterAja' },
      { code: 'wahana', name: 'Wahana Express' },
      { code: 'ninja', name: 'Ninja Express' },
      { code: 'lion', name: 'Lion Express' },
      { code: 'pcp', name: 'PCP Express' },
      { code: 'jet', name: 'JET Express' },
      { code: 'rex', name: 'REX Express' },
      { code: 'first', name: 'First Logistics' },
      { code: 'ide', name: 'ID Express' },
      { code: 'spx', name: 'Shopee Express' },
      { code: 'kgx', name: 'KGXpress' },
      { code: 'sap', name: 'SAP Express' },
      { code: 'dse', name: 'DSE Express' },
      { code: 'slis', name: 'SLIS Express' },
      { code: 'ncs', name: 'NCS Express' },
      { code: 'star', name: 'Star Cargo' },
      { code: 'nss', name: 'NSS Express' },
      { code: 'lion', name: 'Lion Parcel' },
      { code: 'rex', name: 'REX Parcel' },
      { code: 'ide', name: 'ID Parcel' },
      { code: 'sap', name: 'SAP Parcel' },
      { code: 'kgx', name: 'KGX Parcel' },
      { code: 'sicepat', name: 'SiCepat Parcel' },
      { code: 'jnt', name: 'J&T Parcel' },
      { code: 'anteraja', name: 'AnterAja Parcel' },
      { code: 'ninja', name: 'Ninja Parcel' },
      { code: 'lion', name: 'Lion Parcel' },
      { code: 'pcp', name: 'PCP Parcel' },
      { code: 'jet', name: 'JET Parcel' },
      { code: 'rex', name: 'REX Parcel' },
      { code: 'first', name: 'First Parcel' },
      { code: 'ide', name: 'ID Parcel' },
      { code: 'spx', name: 'Shopee Parcel' },
      { code: 'kgx', name: 'KGX Parcel' },
      { code: 'sap', name: 'SAP Parcel' },
      { code: 'dse', name: 'DSE Parcel' },
      { code: 'slis', name: 'SLIS Parcel' },
      { code: 'ncs', name: 'NCS Parcel' },
      { code: 'star', name: 'Star Parcel' },
      { code: 'nss', name: 'NSS Parcel' }
    ];
    
    res.json({
      success: true,
      message: 'Available couriers berhasil diambil',
      data: couriers
    });
    
  } catch (err) {
    console.error('Get available couriers error:', err.message);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil available couriers',
      error: err.message
    });
  }
};

// Get Sender Address
const getSenderAddress = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM system_settings WHERE id = 1');
    
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sender address not found'
      });
    }
    
    const senderAddress = {
      sender_name: rows[0].sender_name || '',
      sender_phone: rows[0].sender_phone || '',
      sender_address: rows[0].sender_address || '',
      sender_city_id: rows[0].sender_city_id || '',
      sender_province_id: rows[0].sender_province_id || '',
      sender_postal_code: rows[0].sender_postal_code || ''
    };
    
    res.json({
      success: true,
      message: 'Sender address retrieved successfully',
      data: senderAddress
    });
    
  } catch (error) {
    console.error('Error getting sender address:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get sender address',
      error: error.message
    });
  }
};

// Update Sender Address
const updateSenderAddress = async (req, res) => {
  try {
    const {
      sender_name,
      sender_phone,
      sender_address,
      sender_city_id,
      sender_province_id,
      sender_postal_code
    } = req.body;
    
    await db.query(`
      UPDATE system_settings 
      SET sender_name = ?, sender_phone = ?, sender_address = ?, 
          sender_city_id = ?, sender_province_id = ?, sender_postal_code = ?
      WHERE id = 1
    `, [sender_name, sender_phone, sender_address, sender_city_id, sender_province_id, sender_postal_code]);
    
    res.json({
      success: true,
      message: 'Sender address updated successfully'
    });
    
  } catch (error) {
    console.error('Error updating sender address:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update sender address',
      error: error.message
    });
  }
};

module.exports = {
  getShippingCost,
  getAvailableCouriers,
  getSenderAddress,
  updateSenderAddress
}; 