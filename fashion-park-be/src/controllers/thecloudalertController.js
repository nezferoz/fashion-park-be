const db = require('../config/db');
const axios = require('axios');

const BASE_URL = 'https://alamat.thecloudalert.com/api';

// 1. Provinsi - Menggunakan API alamat.thecloudalert.com
const getProvinces = async (req, res) => {
  try {
    console.log('Fetching provinces from TheCloudAlert API...');
    const response = await axios.get(`${BASE_URL}/provinsi/get/`);
    const provinces = (response.data.result || []).map(p => ({
      province_id: p.id,
      province: p.text
    }));
    console.log(`Successfully fetched ${provinces.length} provinces from TheCloudAlert API`);
    res.json(provinces);
  } catch (err) {
    console.error('TheCloudAlert API error for provinces:', err.message);
    // Fallback ke data statis jika API gagal
    const FALLBACK_PROVINCES = [
      { province_id: '10', province: 'Kalimantan Barat' },
      { province_id: '12', province: 'Kalimantan Tengah' },
      { province_id: '5', province: 'DKI Jakarta' },
      { province_id: '9', province: 'Jawa Timur' },
      { province_id: '8', province: 'Jawa Tengah' },
      { province_id: '7', province: 'Jawa Barat' },
      { province_id: '33', province: 'DI Yogyakarta' },
      { province_id: '1', province: 'Bali' },
      { province_id: '2', province: 'Bangka Belitung' },
      { province_id: '3', province: 'Banten' },
      { province_id: '4', province: 'Gorontalo' },
      { province_id: '6', province: 'Jambi' },
      { province_id: '11', province: 'Kalimantan Selatan' },
      { province_id: '13', province: 'Kalimantan Timur' },
      { province_id: '14', province: 'Kalimantan Utara' },
      { province_id: '15', province: 'Kepulauan Riau' },
      { province_id: '16', province: 'Lampung' },
      { province_id: '17', province: 'Maluku' },
      { province_id: '18', province: 'Maluku Utara' },
      { province_id: '19', province: 'Nusa Tenggara Barat' },
      { province_id: '20', province: 'Nusa Tenggara Timur' },
      { province_id: '21', province: 'Papua' },
      { province_id: '22', province: 'Papua Barat' },
      { province_id: '23', province: 'Riau' },
      { province_id: '24', province: 'Sulawesi Barat' },
      { province_id: '25', province: 'Sulawesi Selatan' },
      { province_id: '26', province: 'Sulawesi Tengah' },
      { province_id: '27', province: 'Sulawesi Tenggara' },
      { province_id: '28', province: 'Sulawesi Utara' },
      { province_id: '29', province: 'Sumatera Barat' },
      { province_id: '30', province: 'Sumatera Selatan' },
      { province_id: '31', province: 'Sumatera Utara' },
      { province_id: '34', province: 'Aceh' }
    ];
    console.log('Using fallback provinces data');
    console.log('Available provinces:', FALLBACK_PROVINCES.map(p => `${p.province_id}: ${p.province}`).join(', '));
    res.json(FALLBACK_PROVINCES);
  }
};

// 2. Kota - Menggunakan API alamat.thecloudalert.com
const getCities = async (req, res) => {
  try {
    const { province_id } = req.query;
    
    if (!province_id) {
      return res.status(400).json({ message: 'province_id diperlukan' });
    }
    
    console.log(`Fetching cities for province_id: ${province_id} from TheCloudAlert API...`);
    console.log(`Request query:`, req.query);
    
    // Gunakan TheCloudAlert API untuk data kota - sesuai dokumentasi resmi
    const response = await axios.get(`${BASE_URL}/kabkota/get/?d_provinsi_id=${province_id}`);
    
    if (!response.data || !response.data.result) {
      return res.status(404).json({ 
        message: 'Data kota/kabupaten tidak ditemukan',
        province_id: province_id
      });
    }
    
    const cities = response.data.result.map(c => ({
      city_id: c.id,
      city: c.text,
      province_id: province_id
    }));
    
    console.log(`Successfully fetched ${cities.length} cities from TheCloudAlert API`);
    res.json(cities);
  } catch (err) {
    console.error('TheCloudAlert API error for cities:', err.message);
    
    // Return proper error response instead of fallback
    if (err.response && err.response.status === 404) {
      res.status(404).json({ 
        message: 'Data kota/kabupaten tidak ditemukan untuk provinsi ini',
        province_id: req.query.province_id,
        error: 'No data available'
      });
    } else {
      res.status(500).json({ 
        message: 'Gagal mengambil data kota/kabupaten dari TheCloudAlert API', 
        error: err.message,
        province_id: req.query.province_id
      });
    }
  }
};

// 3. Kecamatan - Menggunakan API alamat.thecloudalert.com
const getDistricts = async (req, res) => {
  try {
    const { city_id } = req.query;
    if (!city_id) return res.status(400).json({ message: 'city_id diperlukan' });
    
    console.log(`Fetching districts for city_id: ${city_id} from TheCloudAlert API...`);
    
    // Gunakan TheCloudAlert API untuk data kecamatan - sesuai dokumentasi resmi
    const response = await axios.get(`${BASE_URL}/kecamatan/get/?d_kabkota_id=${city_id}`);
    
    if (!response.data || !response.data.result) {
      return res.status(404).json({ 
        message: 'Data kecamatan tidak ditemukan',
        city_id: city_id
      });
    }
    
    const districts = response.data.result.map(d => ({
      district_id: d.id,
      district: d.text,
      city_id: city_id
    }));
    
    console.log(`Successfully fetched ${districts.length} districts from TheCloudAlert API`);
    res.json(districts);
  } catch (err) {
    console.error('TheCloudAlert API error for districts:', err.message);
    
    // Return proper error response instead of fallback
    if (err.response && err.response.status === 404) {
      res.status(404).json({ 
        message: 'Data kecamatan tidak ditemukan untuk kota ini',
        city_id: req.query.city_id,
        error: 'No data available'
      });
    } else {
      res.status(500).json({ 
        message: 'Gagal mengambil data kecamatan dari TheCloudAlert API', 
        error: err.message,
        city_id: req.query.city_id
      });
    }
  }
};

// 4. Desa/Kelurahan - Menggunakan API alamat.thecloudalert.com
const getVillages = async (req, res) => {
  try {
    const { district_id } = req.query;
    if (!district_id) return res.status(400).json({ message: 'district_id diperlukan' });
    
    console.log(`Fetching villages for district_id: ${district_id} from TheCloudAlert API...`);
    
    // Gunakan TheCloudAlert API untuk data desa/kelurahan - sesuai dokumentasi resmi
    const response = await axios.get(`${BASE_URL}/kelurahan/get/?d_kecamatan_id=${district_id}`);
    
    if (!response.data || !response.data.result) {
      return res.status(404).json({ 
        message: 'Data desa/kelurahan tidak ditemukan',
        district_id: district_id
      });
    }
    
    const villages = response.data.result.map(v => ({
      village_id: v.id,
      village: v.text,
      district_id: district_id
    }));
    
    console.log(`Successfully fetched ${villages.length} villages from TheCloudAlert API`);
    res.json(villages);
  } catch (err) {
    console.error('TheCloudAlert API error for villages:', err.message);
    
    // Return proper error response instead of fallback
    if (err.response && err.response.status === 404) {
      res.status(404).json({ 
        message: 'Data desa/kelurahan tidak ditemukan untuk kecamatan ini',
        district_id: req.query.district_id,
        error: 'No data available'
      });
    } else {
      res.status(500).json({ 
        message: 'Gagal mengambil data desa/kelurahan dari TheCloudAlert API', 
        error: err.message,
        district_id: req.query.district_id
      });
    }
  }
};

// 5. Kode Pos - Menggunakan API alamat.thecloudalert.com
const getPostalcodes = async (req, res) => {
  try {
    const { city_id, district_id } = req.query;
    if (!city_id || !district_id) {
      return res.status(400).json({ 
        message: 'city_id dan district_id diperlukan untuk kode pos' 
      });
    }
    
    console.log(`Fetching postal codes for city_id: ${city_id}, district_id: ${district_id} from TheCloudAlert API...`);
    
    // Gunakan TheCloudAlert API untuk data kode pos - sesuai dokumentasi resmi
    const response = await axios.get(`${BASE_URL}/kodepos/get/?d_kabkota_id=${city_id}&d_kecamatan_id=${district_id}`);
    
    if (!response.data || !response.data.result) {
      return res.status(404).json({ 
        message: 'Data kode pos tidak ditemukan',
        city_id: city_id,
        district_id: district_id
      });
    }
    
    const postalcodes = response.data.result.map(p => ({
      postal_id: p.id,
      postal_code: p.text,
      city_id: city_id,
      district_id: district_id
    }));
    
    console.log(`Successfully fetched ${postalcodes.length} postal codes from TheCloudAlert API`);
    res.json(postalcodes);
  } catch (err) {
    console.error('TheCloudAlert API error for postal codes:', err.message);
    
    // Return proper error response instead of fallback
    if (err.response && err.response.status === 404) {
      res.status(404).json({ 
        message: 'Data kode pos tidak ditemukan untuk kota dan kecamatan ini',
        city_id: req.query.city_id,
        district_id: req.query.district_id,
        error: 'No data available'
      });
    } else {
      res.status(500).json({ 
        message: 'Gagal mengambil data kode pos dari TheCloudAlert API', 
        error: err.message,
        city_id: req.query.city_id,
        district_id: req.query.district_id
      });
    }
  }
};

// 6. Search Location - Menggunakan API alamat.thecloudalert.com
const searchLocation = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ message: 'query diperlukan' });
    
    console.log(`Searching location for query: "${query}" from TheCloudAlert API...`);
    
    // Gunakan TheCloudAlert API untuk search location - sesuai dokumentasi resmi
    const response = await axios.get(`${BASE_URL}/cari/index/?keyword=${encodeURIComponent(query)}`);
    
    if (!response.data || !response.data.result) {
      return res.status(404).json({ 
        message: 'Tidak ada hasil pencarian ditemukan',
        query: query
      });
    }
    
    const results = response.data.result.map(r => ({
      negara: r.negara || 'Indonesia',
      provinsi: r.provinsi || '',
      kabkota: r.kabkota || '',
      kecamatan: r.kecamatan || '',
      desakel: r.desakel || ''
    }));
    
    console.log(`Successfully found ${results.length} locations from TheCloudAlert API`);
    res.json(results);
  } catch (err) {
    console.error('TheCloudAlert API error for search:', err.message);
    
    // Return proper error response instead of fallback
    if (err.response && err.response.status === 404) {
      res.status(404).json({ 
        message: 'Tidak ada hasil pencarian ditemukan',
        query: req.query.query,
        error: 'No results found'
      });
    } else {
      res.status(500).json({ 
        message: 'Gagal melakukan pencarian dari TheCloudAlert API', 
        error: err.message,
        query: req.query.query
      });
    }
  }
};

// 7. Get Complete Address - Menggunakan API alamat.thecloudalert.com
const getCompleteAddress = async (req, res) => {
  try {
    const { province_id, city_id, district_id, village_id } = req.query;
    
    if (!province_id || !city_id || !district_id || !village_id) {
      return res.status(400).json({ 
        message: 'province_id, city_id, district_id, dan village_id diperlukan' 
      });
    }
    
    console.log(`Fetching complete address from TheCloudAlert API...`);
    
    // Ambil data lengkap dari semua level
    const [provinceRes, cityRes, districtRes, villageRes] = await Promise.all([
      axios.get(`${BASE_URL}/provinsi/get/?id=${province_id}`),
      axios.get(`${BASE_URL}/kabupaten/get/?id=${city_id}`),
      axios.get(`${BASE_URL}/kecamatan/get/?id=${district_id}`),
      axios.get(`${BASE_URL}/desa/get/?id=${village_id}`)
    ]);
    
    const completeAddress = {
      province: provinceRes.data.result?.[0]?.text || '',
      city: cityRes.data.result?.[0]?.text || '',
      district: districtRes.data.result?.[0]?.text || '',
      village: villageRes.data.result?.[0]?.text || '',
      full_address: `${villageRes.data.result?.[0]?.text || ''}, ${districtRes.data.result?.[0]?.text || ''}, ${cityRes.data.result?.[0]?.text || ''}, ${provinceRes.data.result?.[0]?.text || ''}`
    };
    
    console.log('Successfully fetched complete address from TheCloudAlert API');
    res.json(completeAddress);
  } catch (err) {
    console.error('TheCloudAlert API error for complete address:', err.message);
    res.status(500).json({ message: 'Gagal mengambil alamat lengkap dari TheCloudAlert API', error: err.message });
  }
};

module.exports = {
  getProvinces,
  getCities,
  getDistricts,
  getVillages,
  getPostalcodes,
  searchLocation,
  getCompleteAddress
};
