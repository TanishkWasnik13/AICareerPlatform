const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { getSettings, updateSettings, changePassword, deleteAccount } = require('../controllers/settingsController');

router.use(protect);

router.get('/', getSettings);
router.put('/', updateSettings);
router.put('/password', changePassword);
router.delete('/account', deleteAccount);

module.exports = router;
