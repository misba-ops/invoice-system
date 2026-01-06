const express = require('express');
const router = express.Router();
const db = require('../db/schema');

// Login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  
  const admin = db.prepare('SELECT * FROM admin_users WHERE username = ? AND password = ?').get(username, password);
  
  if (admin) {
    req.session.admin = { id: admin.id, username: admin.username };
    res.json({ success: true });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

// Logout
router.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Check auth status
router.get('/status', (req, res) => {
  res.json({ authenticated: !!req.session.admin });
});

// Get dashboard stats
router.get('/stats', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const totalInvoices = db.prepare('SELECT COUNT(*) as count FROM invoices').get().count;
  const totalAmount = db.prepare('SELECT COALESCE(SUM(amount), 0) as total FROM invoices').get().total;
  const pendingCount = db.prepare("SELECT COUNT(*) as count FROM invoices WHERE status = 'pending'").get().count;
  const approvedCount = db.prepare("SELECT COUNT(*) as count FROM invoices WHERE status = 'approved'").get().count;
  
  res.json({
    totalInvoices,
    totalAmount,
    pendingCount,
    approvedCount
  });
});

// Update invoice status
router.put('/invoices/:id/status', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const { status } = req.body;
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  
  db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

module.exports = router;
