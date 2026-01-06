const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'invoices.db'));

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    address TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consultant_name TEXT NOT NULL,
    consultant_address TEXT NOT NULL,
    pan_number TEXT NOT NULL,
    invoice_date TEXT NOT NULL,
    company_id INTEGER NOT NULL,
    service_type TEXT NOT NULL,
    service_description TEXT NOT NULL,
    period_type TEXT NOT NULL,
    period_from TEXT,
    period_to TEXT,
    period_single TEXT,
    amount REAL NOT NULL,
    amount_words TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    bank_branch TEXT NOT NULL,
    ifsc_code TEXT NOT NULL,
    account_number TEXT NOT NULL,
    signature_type TEXT NOT NULL,
    signature_data TEXT NOT NULL,
    pdf_path TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(id)
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL
  );
`);

// Insert default company if not exists
const existingCompany = db.prepare('SELECT id FROM companies WHERE name = ?').get('Fintrig Technologies Private Limited');
if (!existingCompany) {
  db.prepare('INSERT INTO companies (name, address) VALUES (?, ?)').run(
    'Fintrig Technologies Private Limited',
    '123 Business Park, Sector 5\nGurugram, Haryana 122001\nIndia'
  );
}

// Insert default admin if not exists
const existingAdmin = db.prepare('SELECT id FROM admin_users WHERE username = ?').get('admin');
if (!existingAdmin) {
  db.prepare('INSERT INTO admin_users (username, password) VALUES (?, ?)').run('admin', 'admin123');
}

module.exports = db;
