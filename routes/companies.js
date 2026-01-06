const express = require('express');
const router = express.Router();
const db = require('../db/schema');

// Get all companies
router.get('/', (req, res) => {
  const companies = db.prepare('SELECT * FROM companies ORDER BY name').all();
  res.json(companies);
});

// Get single company
router.get('/:id', (req, res) => {
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  if (!company) {
    return res.status(404).json({ error: 'Company not found' });
  }
  res.json(company);
});

// Add company (admin only)
router.post('/', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const { name, address } = req.body;
  if (!name || !address) {
    return res.status(400).json({ error: 'Name and address required' });
  }
  
  try {
    const result = db.prepare('INSERT INTO companies (name, address) VALUES (?, ?)').run(name, address);
    res.json({ id: result.lastInsertRowid, name, address });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(400).json({ error: 'Company already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Update company (admin only)
router.put('/:id', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const { name, address } = req.body;
  if (!name || !address) {
    return res.status(400).json({ error: 'Name and address required' });
  }
  
  try {
    db.prepare('UPDATE companies SET name = ?, address = ? WHERE id = ?').run(name, address, req.params.id);
    res.json({ id: req.params.id, name, address });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete company (admin only)
router.delete('/:id', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  // Check if company has invoices
  const invoices = db.prepare('SELECT COUNT(*) as count FROM invoices WHERE company_id = ?').get(req.params.id);
  if (invoices.count > 0) {
    return res.status(400).json({ error: 'Cannot delete company with existing invoices' });
  }
  
  db.prepare('DELETE FROM companies WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
