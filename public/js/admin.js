let companies = [];

document.addEventListener('DOMContentLoaded', () => {
  loadStats();
  loadCompanies();
  loadInvoices();
  
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('invoicesPanel').classList.toggle('hidden', tab.dataset.tab !== 'invoices');
      document.getElementById('companiesPanel').classList.toggle('hidden', tab.dataset.tab !== 'companies');
    });
  });
  
  document.getElementById('companyForm').addEventListener('submit', saveCompany);
});

async function loadStats() {
  try {
    const res = await fetch('/api/admin/stats');
    const data = await res.json();
    document.getElementById('totalInvoices').textContent = data.totalInvoices;
    document.getElementById('totalAmount').textContent = '₹' + Number(data.totalAmount).toLocaleString('en-IN');
    document.getElementById('pendingCount').textContent = data.pendingCount;
    document.getElementById('approvedCount').textContent = data.approvedCount;
  } catch (err) { console.error(err); }
}

async function loadCompanies() {
  try {
    const res = await fetch('/api/companies');
    companies = await res.json();
    
    const select = document.getElementById('filterCompany');
    select.innerHTML = '<option value="">All Companies</option>';
    companies.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      select.appendChild(opt);
    });
    
    renderCompanyList();
  } catch (err) { console.error(err); }
}

function renderCompanyList() {
  const list = document.getElementById('companyList');
  list.innerHTML = companies.map(c => `
    <div class="company-item">
      <div class="company-info">
        <h4>${escapeHtml(c.name)}</h4>
        <p>${escapeHtml(c.address)}</p>
      </div>
      <div class="actions">
        <button class="btn btn-secondary btn-sm" onclick="editCompany(${c.id})">Edit</button>
        <button class="btn btn-danger btn-sm" onclick="deleteCompany(${c.id})">Delete</button>
      </div>
    </div>
  `).join('');
}

async function loadInvoices() {
  const params = new URLSearchParams();
  const name = document.getElementById('filterName').value;
  const company = document.getElementById('filterCompany').value;
  const fromDate = document.getElementById('filterFromDate').value;
  const toDate = document.getElementById('filterToDate').value;
  const status = document.getElementById('filterStatus').value;
  
  if (name) params.append('name', name);
  if (company) params.append('company_id', company);
  if (fromDate) params.append('from_date', fromDate);
  if (toDate) params.append('to_date', toDate);
  if (status) params.append('status', status);
  
  try {
    const res = await fetch('/api/invoices?' + params.toString());
    const invoices = await res.json();
    
    const tbody = document.getElementById('invoicesTable');
    const empty = document.getElementById('emptyInvoices');
    
    if (invoices.length === 0) {
      tbody.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    
    empty.style.display = 'none';
    tbody.innerHTML = invoices.map(inv => `
      <tr>
        <td>${escapeHtml(inv.consultant_name)}</td>
        <td>${formatDate(inv.invoice_date)}</td>
        <td>${escapeHtml(inv.company_name || '-')}</td>
        <td>${escapeHtml(inv.service_type)}</td>
        <td>₹${Number(inv.amount).toLocaleString('en-IN')}</td>
        <td><span class="status-badge status-${inv.status}">${inv.status}</span></td>
        <td class="actions">
          <a href="${inv.pdf_path}" target="_blank" class="btn btn-secondary btn-sm">PDF</a>
          <select class="btn btn-sm" onchange="updateStatus(${inv.id}, this.value)" style="padding:5px;">
            <option value="pending" ${inv.status==='pending'?'selected':''}>Pending</option>
            <option value="approved" ${inv.status==='approved'?'selected':''}>Approved</option>
            <option value="rejected" ${inv.status==='rejected'?'selected':''}>Rejected</option>
          </select>
        </td>
      </tr>
    `).join('');
  } catch (err) { console.error(err); }
}

function resetFilters() {
  document.getElementById('filterName').value = '';
  document.getElementById('filterCompany').value = '';
  document.getElementById('filterFromDate').value = '';
  document.getElementById('filterToDate').value = '';
  document.getElementById('filterStatus').value = '';
  loadInvoices();
}

async function updateStatus(id, status) {
  try {
    await fetch(`/api/admin/invoices/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    loadStats();
  } catch (err) { alert('Failed to update status'); }
}

function showCompanyModal(id = null) {
  document.getElementById('companyModalTitle').textContent = id ? 'Edit Company' : 'Add Company';
  document.getElementById('companyId').value = id || '';
  if (id) {
    const company = companies.find(c => c.id === id);
    document.getElementById('companyName').value = company.name;
    document.getElementById('companyAddressInput').value = company.address;
  } else {
    document.getElementById('companyName').value = '';
    document.getElementById('companyAddressInput').value = '';
  }
  document.getElementById('companyModal').classList.add('show');
}

function closeCompanyModal() {
  document.getElementById('companyModal').classList.remove('show');
}

function editCompany(id) { showCompanyModal(id); }

async function saveCompany(e) {
  e.preventDefault();
  const id = document.getElementById('companyId').value;
  const data = {
    name: document.getElementById('companyName').value,
    address: document.getElementById('companyAddressInput').value
  };
  
  try {
    const res = await fetch(id ? `/api/companies/${id}` : '/api/companies', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) {
      closeCompanyModal();
      loadCompanies();
    } else {
      const err = await res.json();
      alert(err.error || 'Failed to save');
    }
  } catch (err) { alert('Failed to save company'); }
}

async function deleteCompany(id) {
  if (!confirm('Delete this company?')) return;
  try {
    const res = await fetch(`/api/companies/${id}`, { method: 'DELETE' });
    if (res.ok) loadCompanies();
    else {
      const err = await res.json();
      alert(err.error || 'Failed to delete');
    }
  } catch (err) { alert('Failed to delete'); }
}

async function logout() {
  await fetch('/api/admin/logout', { method: 'POST' });
  window.location.href = '/admin';
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
