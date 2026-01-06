const express = require('express');
const router = express.Router();
const db = require('../db/schema');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

// Get all invoices (admin only)
router.get('/', (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  let query = `
    SELECT i.*, c.name as company_name 
    FROM invoices i 
    LEFT JOIN companies c ON i.company_id = c.id
    WHERE 1=1
  `;
  const params = [];
  
  // Filter by name
  if (req.query.name) {
    query += ' AND i.consultant_name LIKE ?';
    params.push(`%${req.query.name}%`);
  }
  
  // Filter by company
  if (req.query.company_id) {
    query += ' AND i.company_id = ?';
    params.push(req.query.company_id);
  }
  
  // Filter by date range
  if (req.query.from_date) {
    query += ' AND i.invoice_date >= ?';
    params.push(req.query.from_date);
  }
  if (req.query.to_date) {
    query += ' AND i.invoice_date <= ?';
    params.push(req.query.to_date);
  }
  
  // Filter by status
  if (req.query.status) {
    query += ' AND i.status = ?';
    params.push(req.query.status);
  }
  
  query += ' ORDER BY i.created_at DESC';
  
  const invoices = db.prepare(query).all(...params);
  res.json(invoices);
});

// Get single invoice
router.get('/:id', (req, res) => {
  const invoice = db.prepare(`
    SELECT i.*, c.name as company_name, c.address as company_address
    FROM invoices i 
    LEFT JOIN companies c ON i.company_id = c.id
    WHERE i.id = ?
  `).get(req.params.id);
  
  if (!invoice) {
    return res.status(404).json({ error: 'Invoice not found' });
  }
  res.json(invoice);
});

// Submit invoice
router.post('/', async (req, res) => {
  const data = req.body;
  
  // Validation
  const required = [
    'consultant_name', 'consultant_address', 'pan_number', 'invoice_date',
    'company_id', 'service_type', 'service_description', 'period_type',
    'amount', 'amount_words', 'bank_name', 'bank_branch', 'ifsc_code',
    'account_number', 'signature_type', 'signature_data'
  ];
  
  const missing = required.filter(f => !data[f]);
  if (missing.length > 0) {
    return res.status(400).json({ error: 'Missing fields', fields: missing });
  }
  
  // Period validation
  if (data.period_type === 'range' && (!data.period_from || !data.period_to)) {
    return res.status(400).json({ error: 'Period range requires from and to dates' });
  }
  if (data.period_type === 'single' && !data.period_single) {
    return res.status(400).json({ error: 'Single period requires a date' });
  }
  
  try {
    // Get company details
    const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(data.company_id);
    if (!company) {
      return res.status(400).json({ error: 'Invalid company' });
    }
    
    // Insert invoice
    const result = db.prepare(`
      INSERT INTO invoices (
        consultant_name, consultant_address, pan_number, invoice_date,
        company_id, service_type, service_description, period_type,
        period_from, period_to, period_single, amount, amount_words,
        bank_name, bank_branch, ifsc_code, account_number,
        signature_type, signature_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.consultant_name, data.consultant_address, data.pan_number, data.invoice_date,
      data.company_id, data.service_type, data.service_description, data.period_type,
      data.period_from || null, data.period_to || null, data.period_single || null,
      data.amount, data.amount_words, data.bank_name, data.bank_branch,
      data.ifsc_code, data.account_number, data.signature_type, data.signature_data
    );
    
    const invoiceId = result.lastInsertRowid;
    
    // Generate PDF
    const pdfPath = await generatePDF(invoiceId, { ...data, company_name: company.name, company_address: company.address });
    
    // Update with PDF path
    db.prepare('UPDATE invoices SET pdf_path = ? WHERE id = ?').run(pdfPath, invoiceId);
    
    res.json({ success: true, id: invoiceId, pdf_path: pdfPath });
  } catch (err) {
    console.error('Invoice submission error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Generate PDF
async function generatePDF(invoiceId, data) {
  const html = generateInvoiceHTML(data);
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  
  const pdfFilename = `invoice-${invoiceId}-${Date.now()}.pdf`;
  const pdfPath = path.join(__dirname, '..', 'pdfs', pdfFilename);
  
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' },
    printBackground: true
  });
  
  await browser.close();
  
  return `/pdfs/${pdfFilename}`;
}

// Generate invoice HTML for PDF
function generateInvoiceHTML(data) {
  const periodText = data.period_type === 'range' 
    ? `${formatDate(data.period_from)} to ${formatDate(data.period_to)}`
    : formatDate(data.period_single);
  
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Georgia', serif;
      font-size: 12pt;
      line-height: 1.5;
      color: #1a1a1a;
      padding: 0;
    }
    .invoice {
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      text-align: center;
      border-bottom: 3px double #333;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      font-size: 28pt;
      font-weight: bold;
      letter-spacing: 4px;
      margin-bottom: 5px;
    }
    .consultant-info {
      margin-bottom: 25px;
    }
    .consultant-name {
      font-size: 16pt;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .info-row {
      display: flex;
      margin-bottom: 8px;
    }
    .info-label {
      font-weight: bold;
      width: 120px;
      flex-shrink: 0;
    }
    .info-value {
      flex: 1;
    }
    .section {
      margin-bottom: 25px;
    }
    .section-title {
      font-weight: bold;
      font-size: 13pt;
      border-bottom: 1px solid #999;
      padding-bottom: 5px;
      margin-bottom: 12px;
    }
    .recipient-box {
      background: #f9f9f9;
      padding: 15px;
      border: 1px solid #ddd;
      margin-bottom: 25px;
    }
    .recipient-label {
      font-size: 10pt;
      color: #666;
      margin-bottom: 5px;
    }
    .recipient-name {
      font-weight: bold;
      font-size: 14pt;
    }
    .description-box {
      background: #fafafa;
      border: 1px solid #ddd;
      padding: 15px;
      margin-bottom: 20px;
    }
    .amount-section {
      background: #f0f0f0;
      padding: 20px;
      border: 2px solid #333;
      margin-bottom: 25px;
    }
    .amount-value {
      font-size: 24pt;
      font-weight: bold;
      text-align: right;
    }
    .amount-words {
      text-align: right;
      font-style: italic;
      margin-top: 5px;
      color: #444;
    }
    .bank-details {
      background: #fafafa;
      padding: 15px;
      border: 1px solid #ddd;
    }
    .bank-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .signature-section {
      margin-top: 50px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .signature-box {
      text-align: center;
    }
    .signature-line {
      border-top: 1px solid #333;
      width: 250px;
      padding-top: 5px;
      margin-top: 10px;
    }
    .signature-image {
      max-height: 80px;
      max-width: 200px;
    }
    .signature-typed {
      font-family: 'Brush Script MT', cursive;
      font-size: 24pt;
    }
    .date-box {
      text-align: right;
      margin-bottom: 20px;
    }
    .invoice-date {
      font-size: 14pt;
    }
    pre {
      white-space: pre-wrap;
      font-family: inherit;
    }
  </style>
</head>
<body>
  <div class="invoice">
    <div class="header">
      <h1>INVOICE</h1>
    </div>
    
    <div class="date-box">
      <span class="info-label">Date:</span>
      <span class="invoice-date">${formatDate(data.invoice_date)}</span>
    </div>
    
    <div class="consultant-info">
      <div class="consultant-name">${escapeHtml(data.consultant_name)}</div>
      <div class="info-row">
        <span class="info-label">Address:</span>
        <span class="info-value"><pre>${escapeHtml(data.consultant_address)}</pre></span>
      </div>
      <div class="info-row">
        <span class="info-label">PAN:</span>
        <span class="info-value">${escapeHtml(data.pan_number)}</span>
      </div>
    </div>
    
    <div class="recipient-box">
      <div class="recipient-label">BILL TO:</div>
      <div class="recipient-name">${escapeHtml(data.company_name)}</div>
      <pre>${escapeHtml(data.company_address)}</pre>
    </div>
    
    <div class="section">
      <div class="section-title">Services Rendered</div>
      <div class="description-box">
        <div class="info-row">
          <span class="info-label">Service Type:</span>
          <span class="info-value">${escapeHtml(data.service_type)}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Description:</span>
          <span class="info-value"><pre>${escapeHtml(data.service_description)}</pre></span>
        </div>
        <div class="info-row">
          <span class="info-label">Period:</span>
          <span class="info-value">${periodText}</span>
        </div>
      </div>
    </div>
    
    <div class="amount-section">
      <div class="amount-value">₹${formatAmount(data.amount)}</div>
      <div class="amount-words">${escapeHtml(data.amount_words)}</div>
    </div>
    
    <div class="section">
      <div class="section-title">Bank Details</div>
      <div class="bank-details">
        <div class="bank-grid">
          <div class="info-row">
            <span class="info-label">Account Name:</span>
            <span class="info-value">${escapeHtml(data.bank_name)}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Bank:</span>
            <span class="info-value">${escapeHtml(data.bank_branch)}</span>
          </div>
          <div class="info-row">
            <span class="info-label">IFSC:</span>
            <span class="info-value">${escapeHtml(data.ifsc_code)}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Account No:</span>
            <span class="info-value">${escapeHtml(data.account_number)}</span>
          </div>
        </div>
      </div>
    </div>
    
    <div class="signature-section">
      <div></div>
      <div class="signature-box">
        ${data.signature_type === 'typed' 
          ? `<div class="signature-typed">${escapeHtml(data.signature_data)}</div>`
          : `<img src="${data.signature_data}" class="signature-image" />`
        }
        <div class="signature-line">${escapeHtml(data.consultant_name)}</div>
      </div>
    </div>
  </div>
</body>
</html>
  `;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatAmount(amount) {
  return Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(text) {
  if (!text) return '';
  return text.toString()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

module.exports = router;
