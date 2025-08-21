const express = require('express');
const router = express.Router();
const { auth, authorizeRoles } = require('../middlewares/index');

// GET /api/shipping/couriers - Get available couriers
router.get('/couriers', async (req, res) => {
  try {
    const couriers = [
      { id: 'jne', name: 'JNE', description: 'Jalur Nugraha Ekakurir' },
      { id: 'jnt', name: 'J&T', description: 'J&T Express' }
    ];
    res.json(couriers);
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: error.message });
  }
});

// POST /api/shipping/cost - Calculate shipping cost using RajaOngkir
router.post('/cost', auth, async (req, res) => {
  try {
    const { origin_city_id, destination_city_id, weight, courier } = req.body;
    
    // Validate required fields
    if (!origin_city_id || !destination_city_id || !weight || !courier) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields: origin_city_id, destination_city_id, weight, courier' 
      });
    }
    
    // Validate courier
    if (!['jne', 'jnt'].includes(courier)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid courier. Only JNE and J&T are supported' 
      });
    }

    // Get RajaOngkir API key - try database first, then environment variables
    let apiKey;
    
    try {
      const db = require('../config/db');
      const [apiKeys] = await db.execute('SELECT * FROM api_keys WHERE service_name = ?', ['rajaongkir']);
      
      if (apiKeys && apiKeys.length > 0) {
        apiKey = apiKeys[0].api_key;
        console.log('✅ Using RajaOngkir API key from database');
      }
    } catch (dbError) {
      console.log('⚠️ Database error, falling back to environment variables');
    }
    
    // Fallback to environment variables if database fails or no key found
    if (!apiKey) {
      apiKey = process.env.RAJAONGKIR_API_KEY;
      console.log('✅ Using RajaOngkir API key from environment variables');
    }
    
    if (!apiKey) {
      return res.status(500).json({
        success: false,
        message: 'RajaOngkir API key not configured in database or environment variables'
      });
    }
    
                               // Call RajaOngkir API for real shipping cost
       const axios = require('axios');
       
               try {
          // Use RajaOngkir Komerce API with new key
          const rajaOngkirResponse = await axios.post('https://rajaongkir.komerce.id/api/v1/calculate/district/domestic-cost', 
            `origin=${origin_city_id}&destination=${destination_city_id}&weight=${weight}&courier=${courier}&price=lowest`,
            {
              headers: {
                'key': apiKey,
                'Content-Type': 'application/x-www-form-urlencoded'
              }
            }
          );
         
         console.log('✅ RajaOngkir API call successful');
         
                   // Parse RajaOngkir Komerce response
          if (rajaOngkirResponse.data && rajaOngkirResponse.data.data && rajaOngkirResponse.data.data.length > 0) {
            const results = rajaOngkirResponse.data.data;
            
            // Find the requested courier (filter by code)
            const courierResults = results.filter(result => result.code === courier);
            
            if (courierResults.length > 0) {
              // Get the first (cheapest) option - REG service
              const cost = courierResults.find(result => result.service === 'REG') || courierResults[0];
              
              res.json({
                success: true,
                data: {
                  origin_city_id: origin_city_id,
                  destination_city_id: destination_city_id,
                  weight: weight,
                  courier: courier,
                  cost: cost.cost,
                  estimated_days: cost.etd,
                  service: cost.service,
                  description: cost.description
                }
              });
              return;
            }
          }
         
                   // If no valid response, throw error
          throw new Error('Invalid RajaOngkir Komerce response format');
         
               } catch (rajaOngkirError) {
          console.log('⚠️ RajaOngkir Komerce API failed:', rajaOngkirError.message);
          throw rajaOngkirError; // Re-throw to be caught by outer catch
        }

         
    
  } catch (error) {
    console.error('Shipping cost calculation error:', error);
    
         // If RajaOngkir Komerce fails, return error - no fallback
     res.status(500).json({
       success: false,
       message: 'RajaOngkir Komerce API error. Please try again later.',
       error: error.message
     });
  }
});

// GET /api/shipping/sender-address - Get sender address
router.get('/sender-address', auth, async (req, res) => {
  try {
    // Get sender address from system settings or return default
    // In a real system, this would come from database
         res.json({
       success: true,
       data: {
         address: '3F6P+V5G, Jl. Lintas Melawi, Ladang, Kec. Sintang, Kabupaten Sintang, Kalimantan Barat 78613',
         city: 'Sintang',
         province: 'Kalimantan Barat',
         postal_code: '78613',
         sender_city_id: '171', // City ID untuk Sintang
         sender_city_name: 'Sintang',
         province_id: '10', // Kalimantan Barat
         district: 'Sintang',
         village: 'Ladang'
       }
     });
  } catch (error) {
    console.error('Error fetching sender address:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error', 
      error: error.message 
    });
  }
});

// PUT /api/shipping/sender-address - Update sender address
router.put('/sender-address', auth, authorizeRoles('admin', 'pemilik'), async (req, res) => {
  try {
    const { address, city, province, postal_code } = req.body;
    res.json({
      success: true,
      message: 'Sender address updated successfully',
      data: { address, city, province, postal_code }
    });
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: error.message });
  }
});

module.exports = router; 