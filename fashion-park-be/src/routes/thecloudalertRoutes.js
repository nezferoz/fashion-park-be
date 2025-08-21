const express = require('express');
const router = express.Router();
const thecloudalertController = require('../controllers/thecloudalertController');

// TheCloudAlert API routes untuk alamat lengkap
router.get('/provinces', thecloudalertController.getProvinces);
router.get('/cities', thecloudalertController.getCities);
router.get('/districts', thecloudalertController.getDistricts);
router.get('/villages', thecloudalertController.getVillages);
router.get('/postalcodes', thecloudalertController.getPostalcodes);
router.get('/search', thecloudalertController.searchLocation);
router.get('/complete-address', thecloudalertController.getCompleteAddress);

module.exports = router;
