let companies = [];
let signatureType = 'typed';
let signatureData = '';
let isDrawing = false;
let canvas, ctx;

document.addEventListener('DOMContentLoaded', async () => {
  await loadCompanies();
  setupSignature();
  setupEventListeners();
  document.getElementById('invoiceDate').value = new Date().toISOString().split('T')[0];
});

async function loadCompanies() {
  try {
    const res = await fetch('/api/companies');
    companies = await res.json();
    const select = document.getElementById('companySelect');
    companies.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      select.appendChild(opt);
    });
  } catch (err) {
    console.error('Failed to load companies:', err);
  }
}

function setupEventListeners() {
  document.getElementById('companySelect').addEventListener('change', (e) => {
    const company = companies.find(c => c.id == e.target.value);
    document.getElementById('companyAddress').textContent = company ? company.address : 'Company address will appear here...';
  });

  document.querySelectorAll('input[name="periodType"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      document.getElementById('periodRange').classList.toggle('hidden', e.target.value !== 'range');
      document.getElementById('periodSingle').classList.toggle('hidden', e.target.value !== 'single');
    });
  });

  document.getElementById('amount').addEventListener('input', (e) => {
    const amount = parseFloat(e.target.value) || 0;
    document.getElementById('amountWords').textContent = amount > 0 
      ? 'Rupees ' + numberToWords(amount) + ' Only'
      : 'Enter amount to see in words...';
  });

  document.getElementById('consultantName').addEventListener('input', (e) => {
    document.getElementById('signatureName').textContent = e.target.value || 'Signature';
  });

  document.querySelectorAll('.signature-tab').forEach(tab => {
    tab.addEventListener('click', () => switchSignatureType(tab.dataset.type));
  });

  document.getElementById('clearSignature').addEventListener('click', clearSignature);
  document.getElementById('signatureUpload').addEventListener('change', handleSignatureUpload);
  document.getElementById('submitBtn').addEventListener('click', submitInvoice);
}

function setupSignature() {
  canvas = document.getElementById('signatureCanvas');
  ctx = canvas.getContext('2d');
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  canvas.addEventListener('mousedown', startDrawing);
  canvas.addEventListener('mousemove', draw);
  canvas.addEventListener('mouseup', stopDrawing);
  canvas.addEventListener('mouseout', stopDrawing);

  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); startDrawing(e.touches[0]); });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); draw(e.touches[0]); });
  canvas.addEventListener('touchend', stopDrawing);
}

function startDrawing(e) {
  isDrawing = true;
  const rect = canvas.getBoundingClientRect();
  ctx.beginPath();
  ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
}

function draw(e) {
  if (!isDrawing) return;
  const rect = canvas.getBoundingClientRect();
  ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
  ctx.stroke();
}

function stopDrawing() { isDrawing = false; }

function switchSignatureType(type) {
  signatureType = type;
  document.querySelectorAll('.signature-tab').forEach(t => t.classList.toggle('active', t.dataset.type === type));

  const typed = document.getElementById('signatureTyped');
  const canvasEl = document.getElementById('signatureCanvas');
  const preview = document.getElementById('signaturePreview');

  typed.style.display = type === 'typed' ? 'block' : 'none';
  canvasEl.style.display = type === 'draw' ? 'block' : 'none';
  preview.style.display = type === 'upload' ? 'block' : 'none';

  if (type === 'upload') document.getElementById('signatureUpload').click();
}

function clearSignature() {
  if (signatureType === 'typed') document.getElementById('signatureTyped').value = '';
  else if (signatureType === 'draw') ctx.clearRect(0, 0, canvas.width, canvas.height);
  else { document.getElementById('signaturePreview').src = ''; signatureData = ''; }
}

function handleSignatureUpload(e) {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById('signaturePreview').src = ev.target.result;
      signatureData = ev.target.result;
    };
    reader.readAsDataURL(file);
  }
}

function getSignatureData() {
  if (signatureType === 'typed') return document.getElementById('signatureTyped').value.trim();
  else if (signatureType === 'draw') return canvas.toDataURL('image/png');
  else return signatureData;
}

function isSignatureValid() {
  if (signatureType === 'typed') return document.getElementById('signatureTyped').value.trim().length > 0;
  else if (signatureType === 'draw') {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return imageData.data.some((channel, i) => i % 4 === 3 && channel > 0);
  }
  else return signatureData.length > 0;
}

function validateForm() {
  let isValid = true;
  const fields = [
    { id: 'consultantName', msg: 'Please enter your name' },
    { id: 'consultantAddress', msg: 'Please enter your address' },
    { id: 'panNumber', msg: 'Please enter a valid PAN', validate: v => /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(v) },
    { id: 'invoiceDate', msg: 'Please select a date' },
    { id: 'companySelect', msg: 'Please select a company' },
    { id: 'serviceType', msg: 'Please enter the service type' },
    { id: 'serviceDescription', msg: 'Please describe the services' },
    { id: 'amount', msg: 'Please enter the amount', validate: v => parseFloat(v) > 0 },
    { id: 'bankName', msg: 'Account name is required' },
    { id: 'bankBranch', msg: 'Bank name is required' },
    { id: 'ifscCode', msg: 'IFSC code is required' },
    { id: 'accountNumber', msg: 'Account number is required' },
  ];

  document.querySelectorAll('.editable').forEach(el => el.classList.remove('error'));
  document.querySelectorAll('.error-msg').forEach(el => el.classList.remove('show'));

  fields.forEach(field => {
    const el = document.getElementById(field.id);
    const value = el.value.trim();
    const valid = field.validate ? field.validate(value) : value.length > 0;
    if (!valid) {
      isValid = false;
      el.classList.add('error');
      document.getElementById(field.id + 'Error').classList.add('show');
    }
  });

  const periodType = document.querySelector('input[name="periodType"]:checked').value;
  if (periodType === 'range') {
    if (!document.getElementById('periodFrom').value || !document.getElementById('periodTo').value) {
      isValid = false;
      document.getElementById('periodError').classList.add('show');
    }
  } else {
    if (!document.getElementById('periodSingleDate').value) {
      isValid = false;
      document.getElementById('periodError').classList.add('show');
    }
  }

  if (!isSignatureValid()) {
    isValid = false;
    document.getElementById('signatureError').classList.add('show');
  }

  return isValid;
}

async function submitInvoice() {
  if (!validateForm()) return;

  const btn = document.getElementById('submitBtn');
  const loading = document.getElementById('loading');
  btn.disabled = true;
  loading.classList.add('show');

  const periodType = document.querySelector('input[name="periodType"]:checked').value;
  const amount = parseFloat(document.getElementById('amount').value);

  const data = {
    consultant_name: document.getElementById('consultantName').value.trim(),
    consultant_address: document.getElementById('consultantAddress').value.trim(),
    pan_number: document.getElementById('panNumber').value.trim().toUpperCase(),
    invoice_date: document.getElementById('invoiceDate').value,
    company_id: document.getElementById('companySelect').value,
    service_type: document.getElementById('serviceType').value.trim(),
    service_description: document.getElementById('serviceDescription').value.trim(),
    period_type: periodType,
    period_from: periodType === 'range' ? document.getElementById('periodFrom').value : null,
    period_to: periodType === 'range' ? document.getElementById('periodTo').value : null,
    period_single: periodType === 'single' ? document.getElementById('periodSingleDate').value : null,
    amount: amount,
    amount_words: 'Rupees ' + numberToWords(amount) + ' Only',
    bank_name: document.getElementById('bankName').value.trim(),
    bank_branch: document.getElementById('bankBranch').value.trim(),
    ifsc_code: document.getElementById('ifscCode').value.trim().toUpperCase(),
    account_number: document.getElementById('accountNumber').value.trim(),
    signature_type: signatureType,
    signature_data: getSignatureData()
  };

  try {
    const res = await fetch('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (res.ok) window.location.href = `/confirmation/${result.id}`;
    else alert('Error: ' + (result.error || 'Failed to submit invoice'));
  } catch (err) {
    alert('Error submitting invoice: ' + err.message);
  } finally {
    btn.disabled = false;
    loading.classList.remove('show');
  }
}

function numberToWords(num) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
                'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  if (num === 0) return 'Zero';

  function convertLessThanThousand(n) {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertLessThanThousand(n % 100) : '');
  }

  function convert(n) {
    if (n === 0) return '';
    let result = '';
    if (n >= 10000000) { result += convertLessThanThousand(Math.floor(n / 10000000)) + ' Crore '; n %= 10000000; }
    if (n >= 100000) { result += convertLessThanThousand(Math.floor(n / 100000)) + ' Lakh '; n %= 100000; }
    if (n >= 1000) { result += convertLessThanThousand(Math.floor(n / 1000)) + ' Thousand '; n %= 1000; }
    result += convertLessThanThousand(n);
    return result.trim();
  }

  const intPart = Math.floor(num);
  const decPart = Math.round((num - intPart) * 100);
  let words = convert(intPart);
  if (decPart > 0) words += ' and ' + convert(decPart) + ' Paise';
  return words;
}
