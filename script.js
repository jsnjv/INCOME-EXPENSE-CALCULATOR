const form = document.getElementById('entry-form');
const descriptionInput = document.getElementById('description');
const categoryInput = document.getElementById('category');
const amountInput = document.getElementById('amount');
const dateInput = document.getElementById('date');
const entriesList = document.getElementById('entries-list');

const totalIncomeEl = document.getElementById('total-income');
const totalExpenseEl = document.getElementById('total-expense');
const netBalanceEl = document.getElementById('net-balance');

const searchInput = document.getElementById('search');
const filterRadios = document.getElementsByName('filter');

const addBtn = document.getElementById('add-btn');
const resetBtn = document.getElementById('reset-btn');
const exportBtn = document.getElementById('export-btn');
const clearBtn = document.getElementById('clear-btn');

// Chart canvases
const barCtx = document.getElementById('barChart')?.getContext?.('2d');
const pieCtx = document.getElementById('pieChart')?.getContext?.('2d');

const STORAGE_KEY = 'ie_calculator_v1';

//  State 
let entries = []; // { id, description, amount, type, category, date }
let editingId = null;
let deferredRenderTimeout = null;

// Utilities 
function formatCurrency(n) {
  const num = Number(n) || 0;
  return '₹' + num.toFixed(2);
}

function uid() {
  return Date.now() + Math.floor(Math.random() * 999);
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to parse storage', e);
    return [];
  }
}

// Calculations 
function calcTotals(list) {
  const income = list.filter(i => i.type === 'income').reduce((s, i) => s + Number(i.amount), 0);
  const expense = list.filter(i => i.type === 'expense').reduce((s, i) => s + Number(i.amount), 0);
  const net = income - expense;

  totalIncomeEl.textContent = formatCurrency(income);
  totalExpenseEl.textContent = formatCurrency(expense);
  netBalanceEl.textContent = formatCurrency(net);
}

// Rendering 
function renderList() {
  const filter = [...filterRadios].find(r => r.checked).value;
  const q = searchInput.value.trim().toLowerCase();

  let list = entries.slice();

  // Apply filter
  if (filter !== 'all') list = list.filter(e => e.type === filter);

  // Apply search
  if (q) {
    list = list.filter(e =>
      (e.description || '').toLowerCase().includes(q) ||
      (e.category || '').toLowerCase().includes(q)
    );
  }

  entriesList.innerHTML = '';
  if (list.length === 0) {
    entriesList.innerHTML = '<li class="entry-item" style="opacity:.7">No entries yet</li>';
    calcTotals(entries);
    updateCharts();
    return;
  }

  list.forEach(item => {
    const li = document.createElement('li');
    li.className = 'entry-item';

    const left = document.createElement('div');
    left.style.minWidth = '180px';
    left.innerHTML = `
      <div class="entry-desc">${escapeHtml(item.description)} <span style="font-weight:400">- ${escapeHtml(item.category || '')}</span></div>
      <div class="entry-meta">${item.date}</div>
    `;

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '10px';

    const amt = document.createElement('div');
    amt.className = 'entry-amt ' + (item.type === 'income' ? 'income' : 'expense');
    amt.textContent = (item.type === 'income' ? '+' : '-') + formatCurrency(item.amount);

    const actions = document.createElement('div');
    actions.className = 'entry-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'icon-btn';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => startEdit(item.id));

    const delBtn = document.createElement('button');
    delBtn.className = 'icon-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => deleteEntry(item.id));

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    right.appendChild(amt);
    right.appendChild(actions);

    li.appendChild(left);
    li.appendChild(right);
    entriesList.appendChild(li);
  });

  calcTotals(entries);
  updateCharts();
}

function escapeHtml(text) {
  return String(text || '').replace(/[&<>"']/g, function (m) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m];
  });
}

// CRUD 
function addEntry(description, amount, type, category, date) {
  const entry = {
    id: uid(),
    description: description.trim(),
    amount: Number(amount).toFixed(2),
    type,
    category: category ? category.trim() : '',
    date: date || new Date().toISOString().slice(0, 10)
  };
  entries.unshift(entry);
  saveToStorage();
  renderList();
}

function startEdit(id) {
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  editingId = id;
  descriptionInput.value = entry.description;
  categoryInput.value = entry.category;
  amountInput.value = entry.amount;
  dateInput.value = entry.date;
  document.querySelectorAll('input[name="type"]').forEach(r => r.checked = r.value === entry.type);
  addBtn.textContent = 'Update Entry';
}

function updateEntry(id, description, amount, type, category, date) {
  const idx = entries.findIndex(e => e.id === id);
  if (idx === -1) return;
  entries[idx] = {
    ...entries[idx],
    description: description.trim(),
    amount: Number(amount).toFixed(2),
    type,
    category: category ? category.trim() : '',
    date: date || entries[idx].date
  };
  editingId = null;
  addBtn.textContent = 'Add Entry';
  saveToStorage();
  renderList();
}

function deleteEntry(id) {
  if (!confirm('Delete this entry?')) return;
  entries = entries.filter(e => e.id !== id);
  saveToStorage();
  renderList();
}

// Import / Export (CSV export)
function exportCSV() {
  if (entries.length === 0) {
    alert('No entries to export.');
    return;
  }

  const header = ['id', 'description', 'amount', 'type', 'category', 'date'];
  const rows = entries.map(e => [
    e.id,
    `"${(e.description || '').replace(/"/g, '""')}"`,
    e.amount,
    e.type,
    `"${(e.category || '').replace(/"/g, '""')}"`,
    e.date
  ].join(','));

  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'income-expense.csv';
  a.click();
  URL.revokeObjectURL(url);
}
// Clear all entries (with confirmation)
function clearAll() {
  if (!confirm('Clear all entries? This cannot be undone.')) return;
  entries = [];
  saveToStorage();
  renderList();
}

// Charts 
let barChart = null;
let pieChart = null;

function updateCharts() {
  if (!barCtx || !pieCtx) return;

  // Summaries
  const incomeTotal = entries.filter(e => e.type === 'income').reduce((s, e) => s + Number(e.amount), 0);
  const expenseTotal = entries.filter(e => e.type === 'expense').reduce((s, e) => s + Number(e.amount), 0);

  // Bar chart: income vs expense
  if (barChart) barChart.destroy();
  barChart = new Chart(barCtx, {
    type: 'bar',
    data: {
      labels: ['Income', 'Expense'],
      datasets: [{
        label: 'Amount',
        data: [incomeTotal, expenseTotal],
        backgroundColor: ['rgba(0,246,163,0.7)', 'rgba(255,76,76,0.7)'],
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } }
    }
  });

  // Pie chart: expense by category
  const catMap = {};
  entries.filter(e => e.type === 'expense').forEach(e => {
    const c = e.category || 'Other';
    catMap[c] = (catMap[c] || 0) + Number(e.amount);
  });

  const labels = Object.keys(catMap);
  const data = Object.values(catMap);

  if (pieChart) pieChart.destroy();
  pieChart = new Chart(pieCtx, {
    type: 'pie',
    data: { labels, datasets: [{ data, backgroundColor: labels.map((_, i) => getColor(i)) }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });
}

// small deterministic color palette
function getColor(i) {
  const palette = [
    '#00f6a3', '#ff6b6b', '#ffd166', '#6bc0ff', '#c084fc',
    '#ff9f80', '#9ae6b4', '#fda4af', '#a3e635', '#60a5fa'
  ];
  return palette[i % palette.length];
}

// Events 
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const desc = descriptionInput.value.trim();
  const cat = categoryInput.value.trim();
  const amt = amountInput.value;
  const date = dateInput.value || new Date().toISOString().slice(0, 10);
  const type = document.querySelector('input[name="type"]:checked').value;

  if (!desc || !amt || Number(amt) === 0) {
    alert('Please provide a description and a non-zero amount.');
    return;
  }

  if (editingId) {
    updateEntry(editingId, desc, amt, type, cat, date);
    form.reset();
  } else {
    addEntry(desc, amt, type, cat, date);
    form.reset();
  } // The renderList() function is already called within addEntry and updateEntry, so no explicit call is needed here.
});

resetBtn.addEventListener('click', () => form.reset());
exportBtn.addEventListener('click', exportCSV);
clearBtn?.addEventListener('click', clearAll); 

// Search and filter
searchInput.addEventListener('input', renderList);
[...filterRadios].forEach(r => r.addEventListener('change', renderList));

(function init() {
  entries = loadFromStorage();
  if (entries.length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    entries = [
      { id: uid(), description: 'Demo Salary', amount: 45000.00, type: 'income', category: 'Salary', date: today },
      { id: uid(), description: 'Groceries', amount: 2400.00, type: 'expense', category: 'Food', date: today },
      { id: uid(), description: 'Internet Bill', amount: 899.00, type: 'expense', category: 'Utilities', date: today }
    ];
    saveToStorage();
  }
  renderList();

  setTimeout(() => {
    document.querySelectorAll('.chart-card canvas').forEach(c => {
      c.style.width = '100%';
      c.style.height = '320px';
    });
    updateCharts();
  }, 150);
})();