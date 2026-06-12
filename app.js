// ==================== MUGHIS BANK - CORE APP ====================

const BUSINESS_NAME = 'Mughis Group';
const APP_NAME = 'MUGHIS BANK';
const BUSINESS_ADDRESS = 'Samalanga, Bireuen, Aceh';
const BUSINESS_WA = '085217706587';

const USER_ID = (() => {
    let uid = localStorage.getItem('mughis_uid');
    if (!uid) {
        uid = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('mughis_uid', uid);
    }
    return uid;
})();

const JSONBIN_API = 'https://api.jsonbin.io/v3/b';
const JSONBIN_KEY = '$2a$10$mughisgroup2024secretkey';

const DB = {
    wallets: 'mughis_wallets',
    transactions: 'mughis_transactions',
    customers: 'mughis_customers',
    products: 'mughis_products',
    debts: 'mughis_debts',
    receivables: 'mughis_receivables',
    invoices: 'mughis_invoices',
    settings: 'mughis_settings',
    activities: 'mughis_activities'
};

const defaultWallets = [
    { id: 'wb1', name: 'SeaBank', icon: '🏦', balance: 0, createdAt: Date.now() },
    { id: 'wb2', name: 'BSI', icon: '🏦', balance: 0, createdAt: Date.now() },
    { id: 'wb3', name: 'DANA', icon: '📱', balance: 0, createdAt: Date.now() },
    { id: 'wb4', name: 'ShopeePay', icon: '📱', balance: 0, createdAt: Date.now() },
    { id: 'wb5', name: 'Kas Tunai', icon: '💵', balance: 0, createdAt: Date.now() }
];

const defaultSettings = {
    businessName: BUSINESS_NAME,
    whatsapp: BUSINESS_WA,
    address: BUSINESS_ADDRESS,
    logo: '',
    signature: '',
    theme: 'light',
    cloudBinId: ''
};

// Kategori pemasukan dan pengeluaran reguler (bukan modal)
const incomeCategories = ['Penjualan', 'Jasa', 'DP Invoice', 'Pelunasan Invoice', 'Pendapatan Lain', 'Transfer Masuk', 'Pembayaran Piutang'];
const expenseCategories = ['Pembelian', 'Operasional', 'Gaji', 'Bayar Hutang', 'Pengeluaran Lain', 'Transfer Keluar'];
// Kategori khusus modal
const modalCategories = ['Modal Usaha', 'Investasi', 'Penyertaan Modal', 'Modal Awal', 'Tambahan Modal'];

let currentTransactionType = 'income';
let currentInvoiceId = null;
let invoiceItems = [];

// ==================== DATA FUNCTIONS ====================

function init() {
    if (!localStorage.getItem(DB.wallets)) {
        localStorage.setItem(DB.wallets, JSON.stringify(defaultWallets));
    }
    if (!localStorage.getItem(DB.settings)) {
        localStorage.setItem(DB.settings, JSON.stringify(defaultSettings));
    }

    const settings = loadData(DB.settings);
    settings.businessName = BUSINESS_NAME;
    settings.address = BUSINESS_ADDRESS;
    saveData(DB.settings, settings);

    const today = new Date().toISOString().split('T')[0];
    document.getElementById('transactionDate').value = today;
    document.getElementById('debtDate').value = today;
    document.getElementById('debtDue').value = today;
    document.getElementById('receivableDate').value = today;
    document.getElementById('receivableDue').value = today;

    document.documentElement.setAttribute('data-theme', settings.theme || 'light');
    if (settings.theme === 'dark') {
        document.getElementById('darkModeToggle').classList.add('active');
    }

    document.getElementById('settingWhatsApp').value = settings.whatsapp || BUSINESS_WA;

    recalculateAll();
    renderAll();

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    updateSyncStatus();
}

function saveData(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
    scheduleAutoSync();
}

function loadData(key) {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
}

function generateId() {
    return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

function generateInvoiceNumber() {
    const date = new Date();
    const dateStr = date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
    const invoices = loadData(DB.invoices);
    const todayInvoices = invoices.filter(i => i.number && i.number.includes(dateStr));
    const seq = String(todayInvoices.length + 1).padStart(3, '0');
    return `MG-${dateStr}-${seq}`;
}

function formatRupiah(num) {
    return 'Rp ' + (num || 0).toLocaleString('id-ID');
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Tambah aktivitas dengan data detail untuk bisa ditampilkan saat diklik
function addActivity(desc, type = 'general', refId = null, extra = {}) {
    const activities = loadData(DB.activities);
    activities.unshift({
        id: generateId(),
        description: desc,
        type: type,        // 'invoice', 'transaction', 'debt', 'receivable', 'wallet', 'general'
        refId: refId,      // ID referensi (misal invoice ID, transaction ID)
        extra: extra,      // data tambahan
        timestamp: Date.now()
    });
    if (activities.length > 100) activities.pop();
    saveData(DB.activities, activities);
}

// ==================== CLOUD SYNC ====================

let syncTimeout = null;

function scheduleAutoSync() {
    clearTimeout(syncTimeout);
    syncTimeout = setTimeout(() => {
        const settings = loadData(DB.settings);
        if (settings.cloudBinId) {
            syncToCloud(true);
        }
    }, 5000);
}

function updateSyncStatus() {
    const el = document.getElementById('syncStatus');
    if (!el) return;
    const lastSync = localStorage.getItem('mughis_last_sync');
    const settings = loadData(DB.settings);
    if (lastSync) {
        el.innerHTML = `☁️ Terakhir sync: ${new Date(parseInt(lastSync)).toLocaleString('id-ID')}${settings.cloudBinId ? '' : ' (belum ada Bin ID)'}`;
    } else {
        el.innerHTML = `📱 Belum pernah sync ke cloud.
            <div style="margin-top:8px">
                <input type="text" class="form-input" id="cloudBinId" placeholder="JSONBin Bin ID (kosongkan untuk buat baru)" value="${settings.cloudBinId || ''}" style="font-size:12px">
            </div>`;
    }
}

async function syncToCloud(silent = false) {
    const settings = loadData(DB.settings);
    const binIdInput = document.getElementById('cloudBinId');
    if (binIdInput) settings.cloudBinId = binIdInput.value.trim();

    const allData = {};
    Object.values(DB).forEach(key => { allData[key] = loadData(key); });
    allData._userId = USER_ID;
    allData._syncAt = Date.now();

    try {
        let response;
        if (settings.cloudBinId) {
            response = await fetch(`${JSONBIN_API}/${settings.cloudBinId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'X-Master-Key': JSONBIN_KEY },
                body: JSON.stringify(allData)
            });
        } else {
            response = await fetch(JSONBIN_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Master-Key': JSONBIN_KEY, 'X-Bin-Name': `mughis-${USER_ID}`, 'X-Bin-Private': 'true' },
                body: JSON.stringify(allData)
            });
        }

        if (response.ok) {
            const result = await response.json();
            if (!settings.cloudBinId && result.metadata?.id) {
                settings.cloudBinId = result.metadata.id;
                saveData(DB.settings, settings);
            }
            localStorage.setItem('mughis_last_sync', Date.now().toString());
            if (!silent) alert(`✅ Data berhasil disinkronkan ke cloud!\nBin ID: ${settings.cloudBinId}`);
        } else {
            throw new Error('Sync gagal: ' + response.status);
        }
    } catch (err) {
        if (!silent) alert('⚠️ Sync cloud gagal. Data tetap tersimpan lokal.\n\nError: ' + err.message);
    }
    updateSyncStatus();
}

async function loadFromCloud() {
    const settings = loadData(DB.settings);
    const binId = settings.cloudBinId || prompt('Masukkan JSONBin Bin ID:');
    if (!binId) return;

    try {
        const response = await fetch(`${JSONBIN_API}/${binId}/latest`, {
            headers: { 'X-Master-Key': JSONBIN_KEY }
        });
        if (!response.ok) throw new Error('Gagal mengambil data: ' + response.status);

        const result = await response.json();
        const data = result.record;

        if (!data || !data[DB.invoices]) throw new Error('Format data tidak valid');
        if (!confirm('Ini akan menimpa data lokal dengan data cloud. Lanjutkan?')) return;

        Object.entries(data).forEach(([key, value]) => {
            if (key !== '_userId' && key !== '_syncAt') {
                localStorage.setItem(key, JSON.stringify(value));
            }
        });
        settings.cloudBinId = binId;
        saveData(DB.settings, settings);
        localStorage.setItem('mughis_last_sync', Date.now().toString());
        alert('✅ Data berhasil dimuat dari cloud!');
        location.reload();
    } catch (err) {
        alert('❌ Gagal memuat data dari cloud:\n' + err.message);
    }
}

// ==================== RECALCULATION ====================

function recalculateWalletBalance() {
    const wallets = loadData(DB.wallets);
    const transactions = loadData(DB.transactions);

    wallets.forEach(w => {
        let balance = 0;
        transactions.forEach(t => {
            if (t.walletId === w.id) {
                if (t.type === 'income' || t.type === 'transfer_in' || t.type === 'modal') balance += parseFloat(t.amount);
                else if (t.type === 'expense' || t.type === 'transfer_out') balance -= parseFloat(t.amount);
            }
        });
        w.balance = balance;
    });
    saveData(DB.wallets, wallets);
    return wallets;
}

function recalculateDashboard() {
    const transactions = loadData(DB.transactions);
    const debts = loadData(DB.debts);
    const receivables = loadData(DB.receivables);
    const invoices = loadData(DB.invoices);
    const wallets = recalculateWalletBalance();

    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();

    let totalIncome = 0, totalExpense = 0, totalModal = 0, totalInvoiceIncome = 0;
    let monthIncome = 0, monthExpense = 0, monthModal = 0;
    let totalDebt = 0, totalReceivable = 0;

    transactions.forEach(t => {
        const tDate = new Date(t.date);
        const amt = parseFloat(t.amount);
        const isThisMonth = tDate.getMonth() === thisMonth && tDate.getFullYear() === thisYear;

        if (t.type === 'income') {
            // Pisahkan pemasukan invoice vs keuangan biasa
            if (t.category === 'DP Invoice' || t.category === 'Pelunasan Invoice') {
                totalInvoiceIncome += amt;
            } else {
                totalIncome += amt;
            }
            if (isThisMonth) monthIncome += amt;
        } else if (t.type === 'expense') {
            totalExpense += amt;
            if (isThisMonth) monthExpense += amt;
        } else if (t.type === 'modal') {
            totalModal += amt;
            if (isThisMonth) monthModal += amt;
        }
    });

    debts.forEach(d => { if (d.status !== 'Lunas') totalDebt += parseFloat(d.amount); });
    receivables.forEach(r => { if (r.status !== 'Lunas') totalReceivable += parseFloat(r.amount); });

    // Invoice stats
    const invoiceTotalValue = invoices.reduce((s, i) => s + parseFloat(i.total || 0), 0);
    const invoiceDPTotal = invoices.reduce((s, i) => s + parseFloat(i.dp || 0), 0);
    const invoiceRemainingTotal = invoices
        .filter(i => i.status !== 'Lunas')
        .reduce((s, i) => s + parseFloat(i.remaining || 0), 0);
    const paidInvoices = invoices.filter(i => i.status === 'Lunas').length;
    const unpaidInvoices = invoices.filter(i => i.status !== 'Lunas').length;

    return {
        totalBalance: wallets.reduce((sum, w) => sum + w.balance, 0),
        totalIncome, totalExpense, totalModal, totalInvoiceIncome,
        totalDebt, totalReceivable,
        monthIncome, monthExpense, monthModal,
        monthProfit: monthIncome - monthExpense,
        invoiceTotalValue, invoiceDPTotal, invoiceRemainingTotal,
        paidInvoices, unpaidInvoices
    };
}

function recalculateAll() {
    recalculateWalletBalance();
    recalculateDashboard();
}

// ==================== RENDER FUNCTIONS ====================

function renderAll() {
    const stats = recalculateDashboard();

    document.getElementById('totalBalance').textContent = formatRupiah(stats.totalBalance);
    document.getElementById('dashIncome').textContent = formatRupiah(stats.totalIncome);
    document.getElementById('dashExpense').textContent = formatRupiah(stats.totalExpense);
    document.getElementById('dashModal').textContent = formatRupiah(stats.totalModal);
    document.getElementById('dashInvoiceIncome').textContent = formatRupiah(stats.totalInvoiceIncome);
    document.getElementById('dashDebt').textContent = formatRupiah(stats.totalDebt);
    document.getElementById('dashReceivable').textContent = formatRupiah(stats.totalReceivable);

    document.getElementById('monthIncome').textContent = formatRupiah(stats.monthIncome);
    document.getElementById('monthExpense').textContent = formatRupiah(stats.monthExpense);
    document.getElementById('monthModal').textContent = formatRupiah(stats.monthModal);
    document.getElementById('monthProfit').textContent = formatRupiah(stats.monthProfit);

    document.getElementById('invoiceTotalValue').textContent = formatRupiah(stats.invoiceTotalValue);
    document.getElementById('invoicePaid').textContent = stats.paidInvoices + ' invoice';
    document.getElementById('invoiceUnpaid').textContent = stats.unpaidInvoices + ' invoice';
    document.getElementById('invoiceDPTotal').textContent = formatRupiah(stats.invoiceDPTotal);
    document.getElementById('invoiceRemainingTotal').textContent = formatRupiah(stats.invoiceRemainingTotal);

    const profit = document.getElementById('monthProfit');
    profit.style.color = stats.monthProfit >= 0 ? 'var(--success)' : 'var(--danger)';

    renderChart();
    renderActivities();
    renderWallets();
    renderTransactions();
    renderCustomers();
    renderProducts();
    renderDebts();
    renderReceivables();
    renderInvoices();
    renderReports();
    updateWalletSelects();
}

function renderChart() {
    const transactions = loadData(DB.transactions);
    const days = [], incomeData = [], expenseData = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        days.push(d.toLocaleDateString('id-ID', { weekday: 'short' }));
        let inc = 0, exp = 0;
        transactions.forEach(t => {
            if (t.date === dateStr) {
                if (t.type === 'income') inc += parseFloat(t.amount);
                else if (t.type === 'expense') exp += parseFloat(t.amount);
            }
        });
        incomeData.push(inc);
        expenseData.push(exp);
    }
    const maxVal = Math.max(...incomeData, ...expenseData, 1);
    document.getElementById('financeChart').innerHTML = days.map((day, i) => {
        const h1 = Math.max((incomeData[i] / maxVal * 110), 5);
        const h2 = Math.max((expenseData[i] / maxVal * 110), 5);
        return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px">
            <div style="display:flex;gap:2px;align-items:flex-end;height:120px">
                <div style="height:${h1}px;width:8px;background:linear-gradient(to top,var(--success),#34d399);border-radius:4px 4px 0 0"></div>
                <div style="height:${h2}px;width:8px;background:linear-gradient(to top,var(--danger),#f87171);border-radius:4px 4px 0 0"></div>
            </div>
            <span style="font-size:10px;color:var(--text-secondary);margin-top:2px">${day}</span>
        </div>`;
    }).join('');
}

function renderActivities() {
    const activities = loadData(DB.activities).slice(0, 15);
    const container = document.getElementById('recentActivity');
    if (activities.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>Belum ada aktivitas</p></div>';
        return;
    }
    const typeIcon = {
        invoice: '📄', transaction: '💵', modal: '💼',
        debt: '💳', receivable: '💰', wallet: '🏦', general: '📝'
    };
    container.innerHTML = activities.map(a => `
        <div class="activity-item" onclick="showActivityDetail('${a.id}')">
            <div class="list-icon" style="background:var(--surface-2);flex-shrink:0">${typeIcon[a.type] || '📝'}</div>
            <div class="list-content">
                <div class="list-title">${a.description}</div>
                <div class="list-subtitle">${new Date(a.timestamp).toLocaleString('id-ID')}</div>
            </div>
            <span class="activity-chevron">›</span>
        </div>`).join('');
}

function showActivityDetail(activityId) {
    const activities = loadData(DB.activities);
    const a = activities.find(x => x.id === activityId);
    if (!a) return;

    const typeIcon = {
        invoice: '📄', transaction: '💵', modal: '💼',
        debt: '💳', receivable: '💰', wallet: '🏦', general: '📝'
    };

    let detailHtml = `
        <div style="text-align:center;margin-bottom:18px">
            <div style="font-size:40px;margin-bottom:8px">${typeIcon[a.type] || '📝'}</div>
            <div style="font-size:16px;font-weight:700;color:var(--text)">${a.description}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px">${new Date(a.timestamp).toLocaleString('id-ID')}</div>
        </div>`;

    // Tampilkan detail berdasarkan tipe
    if ((a.type === 'transaction' || a.type === 'modal') && a.refId) {
        const transactions = loadData(DB.transactions);
        const t = transactions.find(x => x.id === a.refId);
        if (t) {
            const wallets = loadData(DB.wallets);
            const wallet = wallets.find(w => w.id === t.walletId);
            detailHtml += `
                <div style="background:var(--surface-2);border-radius:10px;padding:14px;border:1px solid var(--border)">
                    <div class="report-item"><span class="report-label">Jenis</span><span class="report-value">${t.type === 'income' ? '📥 Pemasukan' : t.type === 'modal' ? '💼 Modal' : '📤 Pengeluaran'}</span></div>
                    <div class="report-item"><span class="report-label">Tanggal</span><span class="report-value">${formatDate(t.date)}</span></div>
                    <div class="report-item"><span class="report-label">Kategori</span><span class="report-value">${t.category || '-'}</span></div>
                    <div class="report-item"><span class="report-label">Keterangan</span><span class="report-value">${t.description}</span></div>
                    <div class="report-item"><span class="report-label">Nominal</span><span class="report-value" style="color:${t.type === 'income' || t.type === 'modal' ? 'var(--success)' : 'var(--danger)'}">${formatRupiah(t.amount)}</span></div>
                    <div class="report-item" style="border:none"><span class="report-label">Dompet</span><span class="report-value">${wallet ? wallet.icon + ' ' + wallet.name : '-'}</span></div>
                </div>`;
        }
    } else if (a.type === 'invoice' && a.refId) {
        const invoices = loadData(DB.invoices);
        const inv = invoices.find(x => x.id === a.refId);
        if (inv) {
            detailHtml += `
                <div style="background:var(--surface-2);border-radius:10px;padding:14px;border:1px solid var(--border)">
                    <div class="report-item"><span class="report-label">Nomor</span><span class="report-value">${inv.number}</span></div>
                    <div class="report-item"><span class="report-label">Pelanggan</span><span class="report-value">${inv.customerName}</span></div>
                    <div class="report-item"><span class="report-label">Total</span><span class="report-value positive">${formatRupiah(inv.total)}</span></div>
                    <div class="report-item"><span class="report-label">DP</span><span class="report-value">${formatRupiah(inv.dp)}</span></div>
                    <div class="report-item"><span class="report-label">Sisa</span><span class="report-value negative">${formatRupiah(inv.remaining)}</span></div>
                    <div class="report-item" style="border:none"><span class="report-label">Status</span><span class="badge ${inv.status === 'Lunas' ? 'badge-success' : inv.status === 'DP' ? 'badge-warning' : 'badge-danger'}">${inv.status}</span></div>
                </div>
                <button class="btn btn-primary" style="margin-top:14px" onclick="closeModal('activityDetailModal');showInvoiceDetail('${inv.id}')">📄 Lihat Detail Invoice</button>`;
        }
    } else if (a.type === 'debt' && a.refId) {
        const debts = loadData(DB.debts);
        const d = debts.find(x => x.id === a.refId);
        if (d) {
            detailHtml += `
                <div style="background:var(--surface-2);border-radius:10px;padding:14px;border:1px solid var(--border)">
                    <div class="report-item"><span class="report-label">Nama</span><span class="report-value">${d.name}</span></div>
                    <div class="report-item"><span class="report-label">Nominal</span><span class="report-value negative">${formatRupiah(d.amount)}</span></div>
                    <div class="report-item"><span class="report-label">Tanggal</span><span class="report-value">${formatDate(d.date)}</span></div>
                    <div class="report-item"><span class="report-label">Jatuh Tempo</span><span class="report-value">${formatDate(d.dueDate)}</span></div>
                    <div class="report-item" style="border:none"><span class="report-label">Status</span><span class="badge ${d.status === 'Lunas' ? 'badge-success' : 'badge-danger'}">${d.status}</span></div>
                </div>`;
        }
    } else if (a.type === 'receivable' && a.refId) {
        const receivables = loadData(DB.receivables);
        const r = receivables.find(x => x.id === a.refId);
        if (r) {
            detailHtml += `
                <div style="background:var(--surface-2);border-radius:10px;padding:14px;border:1px solid var(--border)">
                    <div class="report-item"><span class="report-label">Nama</span><span class="report-value">${r.name}</span></div>
                    <div class="report-item"><span class="report-label">Nominal</span><span class="report-value positive">${formatRupiah(r.amount)}</span></div>
                    <div class="report-item"><span class="report-label">Tanggal</span><span class="report-value">${formatDate(r.date)}</span></div>
                    <div class="report-item"><span class="report-label">Jatuh Tempo</span><span class="report-value">${formatDate(r.dueDate)}</span></div>
                    <div class="report-item" style="border:none"><span class="report-label">Status</span><span class="badge ${r.status === 'Lunas' ? 'badge-success' : 'badge-warning'}">${r.status}</span></div>
                </div>`;
        }
    } else if (a.extra && Object.keys(a.extra).length > 0) {
        detailHtml += `
            <div style="background:var(--surface-2);border-radius:10px;padding:14px;border:1px solid var(--border)">`;
        Object.entries(a.extra).forEach(([key, val]) => {
            detailHtml += `<div class="report-item"><span class="report-label">${key}</span><span class="report-value">${val}</span></div>`;
        });
        detailHtml += `</div>`;
    } else {
        detailHtml += `<div style="text-align:center;padding:16px;color:var(--text-secondary);font-size:13px">Tidak ada detail tambahan untuk aktivitas ini.</div>`;
    }

    document.getElementById('activityDetailContent').innerHTML = detailHtml;
    openModal('activityDetailModal');
}

function renderWallets() {
    const wallets = loadData(DB.wallets);
    document.getElementById('walletList').innerHTML = wallets.map(w => `
        <div class="wallet-card">
            <div class="wallet-name">${w.icon} ${w.name}</div>
            <div class="wallet-balance">${formatRupiah(w.balance)}</div>
            <div class="wallet-actions">
                <button class="wallet-btn" onclick="openTransferModal('${w.id}')">↔️ Transfer</button>
                <button class="wallet-btn" onclick="editWallet('${w.id}')">✏️ Edit</button>
                <button class="wallet-btn" onclick="deleteWallet('${w.id}')">🗑️ Hapus</button>
            </div>
        </div>`).join('');
}

function renderTransactions() {
    const transactions = loadData(DB.transactions).sort((a, b) => new Date(b.date) - new Date(a.date));
    const wallets = loadData(DB.wallets);
    const walletMap = Object.fromEntries(wallets.map(w => [w.id, w]));

    const incomeList = transactions.filter(t => t.type === 'income' && t.category !== 'DP Invoice' && t.category !== 'Pelunasan Invoice');
    const invoiceIncomeList = transactions.filter(t => t.type === 'income' && (t.category === 'DP Invoice' || t.category === 'Pelunasan Invoice'));
    const expenseList = transactions.filter(t => t.type === 'expense');
    const modalList = transactions.filter(t => t.type === 'modal');

    // Hitung total tiap kategori
    const totalIncome = incomeList.reduce((s, t) => s + parseFloat(t.amount), 0);
    const totalExpense = expenseList.reduce((s, t) => s + parseFloat(t.amount), 0);
    const totalModal = modalList.reduce((s, t) => s + parseFloat(t.amount), 0);

    const el = document.getElementById('financeTotalIncome');
    if (el) el.textContent = formatRupiah(totalIncome);
    const el2 = document.getElementById('financeTotalExpense');
    if (el2) el2.textContent = formatRupiah(totalExpense);
    const el3 = document.getElementById('financeTotalModal');
    if (el3) el3.textContent = formatRupiah(totalModal);

    const renderList = (list, containerId, typeColor) => {
        const container = document.getElementById(containerId);
        if (!container) return;
        if (list.length === 0) {
            container.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>Belum ada transaksi</p></div>';
            return;
        }
        container.innerHTML = list.map(t => {
            const wallet = walletMap[t.walletId];
            const isIncome = t.type === 'income' || t.type === 'modal';
            const prefix = isIncome ? '+' : '-';
            const amountColor = isIncome ? 'var(--success)' : 'var(--danger)';
            if (t.type === 'modal') amountColor === 'var(--modal-color)';
            const bgColor = isIncome ? '#d1fae5' : '#fee2e2';
            const icon = t.type === 'income' ? '📥' : t.type === 'modal' ? '💼' : '📤';
            return `
            <div class="transaction-card">
                <div class="list-item">
                    <div class="list-icon" style="background:${bgColor}">${icon}</div>
                    <div class="list-content">
                        <div class="list-title">${t.description}</div>
                        <div class="list-subtitle">${formatDate(t.date)} · ${t.category || '-'} · ${wallet ? wallet.name : '-'}</div>
                    </div>
                    <div style="text-align:right;flex-shrink:0">
                        <div style="font-size:14px;font-weight:700;color:${isIncome ? 'var(--success)' : 'var(--danger)'}">${prefix} ${formatRupiah(t.amount)}</div>
                    </div>
                </div>
                <div class="tx-actions">
                    <button class="tx-edit-btn" onclick="editTransaction('${t.id}')">✏️ Edit</button>
                    <button class="tx-delete-btn" onclick="deleteTransaction('${t.id}')">🗑️ Hapus</button>
                </div>
            </div>`;
        }).join('');
    };

    // Gabungkan income biasa + invoice income untuk tampilan tab Pemasukan
    const allIncomeList = [...incomeList, ...invoiceIncomeList].sort((a, b) => new Date(b.date) - new Date(a.date));
    renderList(allIncomeList, 'incomeList', 'income');
    renderList(expenseList, 'expenseList', 'expense');
    renderList(modalList, 'modalList', 'modal');
}

function renderCustomers() {
    const search = document.getElementById('customerSearch')?.value.toLowerCase() || '';
    const customers = loadData(DB.customers)
        .filter(c => !search || c.name.toLowerCase().includes(search) || (c.phone || '').includes(search))
        .sort((a, b) => a.name.localeCompare(b.name));
    const container = document.getElementById('customerList');
    if (customers.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">👥</div><p>Belum ada pelanggan</p></div>';
        return;
    }
    container.innerHTML = customers.map(c => `
        <div class="card">
            <div class="list-item" style="padding-top:0;padding-bottom:0;border:none">
                <div class="list-icon" style="background:#dbeafe">👤</div>
                <div class="list-content">
                    <div class="list-title">${c.name}</div>
                    <div class="list-subtitle">${c.phone || '-'} · ${c.address || '-'}</div>
                </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px">
                <button class="btn btn-outline" style="padding:7px;font-size:12px;flex:1" onclick="editCustomer('${c.id}')">✏️ Edit</button>
                <button class="btn btn-danger" style="padding:7px;font-size:12px;flex:1" onclick="deleteCustomer('${c.id}')">🗑️ Hapus</button>
            </div>
        </div>`).join('');
}

function renderProducts() {
    const type = document.getElementById('productType')?.value || 'service';
    const products = loadData(DB.products).filter(p => p.type === type || !p.type);
    const container = document.getElementById('productList');
    if (products.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">📦</div><p>Belum ada data</p></div>';
        return;
    }
    container.innerHTML = products.map(p => `
        <div class="card">
            <div class="list-item" style="padding-top:0;padding-bottom:0;border:none">
                <div class="list-icon" style="background:#f3e8ff">📦</div>
                <div class="list-content">
                    <div class="list-title">${p.name}</div>
                    <div class="list-subtitle">${p.category} · ${formatRupiah(p.price)}</div>
                </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px">
                <button class="btn btn-outline" style="padding:7px;font-size:12px;flex:1" onclick="editProduct('${p.id}')">✏️ Edit</button>
                <button class="btn btn-danger" style="padding:7px;font-size:12px;flex:1" onclick="deleteProduct('${p.id}')">🗑️ Hapus</button>
            </div>
        </div>`).join('');
}

function renderDebts() {
    const debts = loadData(DB.debts).sort((a, b) => new Date(b.date) - new Date(a.date));
    const container = document.getElementById('debtList');
    if (debts.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">💳</div><p>Belum ada hutang</p></div>';
        return;
    }

    const wallets = loadData(DB.wallets);
    const walletMap = Object.fromEntries(wallets.map(w => [w.id, w]));

    container.innerHTML = debts.map(d => {
        const paidWallet = d.paidWalletId ? walletMap[d.paidWalletId] : null;
        const receivedWallet = d.receivedWalletId ? walletMap[d.receivedWalletId] : null;
        return `
        <div class="card">
            <div class="list-item" style="padding-top:0;padding-bottom:10px">
                <div class="list-icon" style="background:#fef3c7">💳</div>
                <div class="list-content">
                    <div class="list-title">${d.name}</div>
                    <div class="list-subtitle">${formatDate(d.date)} · Jatuh tempo: ${formatDate(d.dueDate)}</div>
                    ${receivedWallet ? `<div class="list-subtitle" style="margin-top:2px">Diterima di: ${receivedWallet.icon} ${receivedWallet.name}</div>` : ''}
                    ${d.description ? `<div class="list-subtitle" style="margin-top:2px">${d.description}</div>` : ''}
                </div>
                <div class="list-amount expense">${formatRupiah(d.amount)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                <span class="badge ${d.status === 'Lunas' ? 'badge-success' : 'badge-danger'}">${d.status}</span>
                ${paidWallet ? `<span style="font-size:11px;color:var(--text-secondary)">Dibayar via ${paidWallet.icon} ${paidWallet.name}</span>` : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${d.status !== 'Lunas' ? `<button class="btn btn-success" style="padding:7px;font-size:12px;flex:1" onclick="payDebt('${d.id}')">💰 Bayar</button>` : ''}
                ${d.phone ? `<button class="btn btn-outline" style="padding:7px;font-size:12px;background:#25D366;color:white;border-color:#25D366;flex:1" onclick="sendWADebt('${d.id}')">📱 WA</button>` : ''}
                <button class="btn btn-outline" style="padding:7px;font-size:12px;flex:1" onclick="editDebt('${d.id}')">✏️ Edit</button>
                <button class="btn btn-danger" style="padding:7px;font-size:12px;flex:1" onclick="deleteDebt('${d.id}')">🗑️ Hapus</button>
            </div>
        </div>`;
    }).join('');
}

function renderReceivables() {
    const receivables = loadData(DB.receivables).sort((a, b) => new Date(b.date) - new Date(a.date));
    const container = document.getElementById('receivableList');
    if (receivables.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">💰</div><p>Belum ada piutang</p></div>';
        return;
    }

    const wallets = loadData(DB.wallets);
    const walletMap = Object.fromEntries(wallets.map(w => [w.id, w]));

    container.innerHTML = receivables.map(r => {
        const fromWallet = r.walletId ? walletMap[r.walletId] : null;
        const receivedWallet = r.receivedWalletId ? walletMap[r.receivedWalletId] : null;
        return `
        <div class="card">
            <div class="list-item" style="padding-top:0;padding-bottom:10px">
                <div class="list-icon" style="background:#dbeafe">💰</div>
                <div class="list-content">
                    <div class="list-title">${r.name}</div>
                    <div class="list-subtitle">${formatDate(r.date)} · Jatuh tempo: ${formatDate(r.dueDate)}</div>
                    ${fromWallet ? `<div class="list-subtitle" style="margin-top:2px">Diambil dari: ${fromWallet.icon} ${fromWallet.name}</div>` : ''}
                    ${r.description ? `<div class="list-subtitle" style="margin-top:2px">${r.description}</div>` : ''}
                </div>
                <div class="list-amount income">${formatRupiah(r.amount)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                <span class="badge ${r.status === 'Lunas' ? 'badge-success' : 'badge-warning'}">${r.status}</span>
                ${receivedWallet ? `<span style="font-size:11px;color:var(--text-secondary)">Diterima di ${receivedWallet.icon} ${receivedWallet.name}</span>` : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${r.status !== 'Lunas' ? `<button class="btn btn-success" style="padding:7px;font-size:12px;flex:1" onclick="payReceivable('${r.id}')">✅ Terima</button>` : ''}
                ${r.phone ? `<button class="btn btn-outline" style="padding:7px;font-size:12px;background:#25D366;color:white;border-color:#25D366;flex:1" onclick="sendWAReceivable('${r.id}')">📱 WA</button>` : ''}
                <button class="btn btn-outline" style="padding:7px;font-size:12px;flex:1" onclick="editReceivable('${r.id}')">✏️ Edit</button>
                <button class="btn btn-danger" style="padding:7px;font-size:12px;flex:1" onclick="deleteReceivable('${r.id}')">🗑️ Hapus</button>
            </div>
        </div>`;
    }).join('');
}

function renderInvoices() {
    const tab = window.invoiceTab || 'all';
    let invoices = loadData(DB.invoices).sort((a, b) => new Date(b.date) - new Date(a.date));
    if (tab === 'paid') invoices = invoices.filter(i => i.status === 'Lunas');
    else if (tab === 'unpaid') invoices = invoices.filter(i => i.status !== 'Lunas');
    const container = document.getElementById('invoiceList');
    if (invoices.length === 0) {
        container.innerHTML = '<div class="empty-state"><div class="empty-icon">📄</div><p>Belum ada invoice</p></div>';
        return;
    }

    const wallets = loadData(DB.wallets);
    const walletMap = Object.fromEntries(wallets.map(w => [w.id, w]));
    const typeIcon = { print: '📚', laptop: '💻', umum: '🛒' };
    const typeLabel = { print: 'Percetakan', laptop: 'Laptop', umum: 'Umum' };

    container.innerHTML = invoices.map(inv => {
        const wallet = inv.walletId ? walletMap[inv.walletId] : null;
        return `
        <div class="card" onclick="showInvoiceDetail('${inv.id}')" style="cursor:pointer;transition:transform 0.15s" onmousedown="this.style.transform='scale(0.98)'" onmouseup="this.style.transform=''" ontouchstart="this.style.transform='scale(0.98)'" ontouchend="this.style.transform=''">
            <div class="list-item" style="padding-top:0;padding-bottom:0;border:none">
                <div class="list-icon" style="background:#e0e7ff">${typeIcon[inv.type] || '📄'}</div>
                <div class="list-content">
                    <div class="list-title">${inv.number}</div>
                    <div class="list-subtitle">${inv.customerName} · ${formatDate(inv.date)} · ${typeLabel[inv.type] || inv.type}</div>
                    ${wallet ? `<div class="list-subtitle" style="margin-top:1px">Dompet: ${wallet.icon} ${wallet.name}</div>` : ''}
                </div>
                <div style="text-align:right;flex-shrink:0">
                    <div style="font-size:14px;font-weight:700;color:var(--success)">${formatRupiah(inv.total)}</div>
                    <span class="badge ${inv.status === 'Lunas' ? 'badge-success' : inv.status === 'DP' ? 'badge-warning' : 'badge-danger'}">${inv.status}</span>
                    ${inv.dp > 0 ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:2px">DP: ${formatRupiah(inv.dp)}</div>` : ''}
                </div>
            </div>
        </div>`;
    }).join('');
}

function renderReports() {
    const tab = window.reportTab || 'daily';
    const transactions = loadData(DB.transactions);
    const now = new Date();
    let filtered = [];

    if (tab === 'daily') {
        const today = now.toISOString().split('T')[0];
        filtered = transactions.filter(t => t.date === today);
    } else if (tab === 'weekly') {
        const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
        filtered = transactions.filter(t => new Date(t.date) >= weekAgo);
    } else if (tab === 'monthly') {
        filtered = transactions.filter(t => {
            const d = new Date(t.date);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
    } else {
        filtered = transactions.filter(t => {
            const d = new Date(t.date);
            return d.getFullYear() === now.getFullYear();
        });
    }

    let income = 0, expense = 0, modal = 0;
    filtered.forEach(t => {
        if (t.type === 'income') income += parseFloat(t.amount);
        else if (t.type === 'expense') expense += parseFloat(t.amount);
        else if (t.type === 'modal') modal += parseFloat(t.amount);
    });

    const debts = loadData(DB.debts).filter(d => d.status !== 'Lunas').reduce((s, d) => s + parseFloat(d.amount), 0);
    const receivables = loadData(DB.receivables).filter(r => r.status !== 'Lunas').reduce((s, r) => s + parseFloat(r.amount), 0);
    const invoices = loadData(DB.invoices);
    const totalSales = invoices.reduce((s, i) => s + parseFloat(i.total || 0), 0);
    const totalDP = invoices.reduce((s, i) => s + parseFloat(i.dp || 0), 0);
    const totalRemaining = invoices.filter(i => i.status !== 'Lunas').reduce((s, i) => s + parseFloat(i.remaining || 0), 0);

    document.getElementById('reportContent').innerHTML = `
        <div class="report-card">
            <div class="card-title">Keuangan Umum</div>
            <div class="report-item"><span class="report-label">Total Pemasukan</span><span class="report-value positive">${formatRupiah(income)}</span></div>
            <div class="report-item"><span class="report-label">Total Pengeluaran</span><span class="report-value negative">${formatRupiah(expense)}</span></div>
            <div class="report-item"><span class="report-label">Total Modal</span><span class="report-value" style="color:var(--modal-color)">${formatRupiah(modal)}</span></div>
            <div class="report-item"><span class="report-label">Laba Bersih</span><span class="report-value ${income - expense >= 0 ? 'positive' : 'negative'}">${formatRupiah(income - expense)}</span></div>
        </div>
        <div class="report-card">
            <div class="card-title">Hutang & Piutang</div>
            <div class="report-item"><span class="report-label">Total Hutang Aktif</span><span class="report-value negative">${formatRupiah(debts)}</span></div>
            <div class="report-item"><span class="report-label">Total Piutang Aktif</span><span class="report-value positive">${formatRupiah(receivables)}</span></div>
        </div>
        <div class="report-card">
            <div class="card-title">Invoice</div>
            <div class="report-item"><span class="report-label">Total Nilai Invoice</span><span class="report-value positive">${formatRupiah(totalSales)}</span></div>
            <div class="report-item"><span class="report-label">Total DP Diterima</span><span class="report-value" style="color:var(--warning)">${formatRupiah(totalDP)}</span></div>
            <div class="report-item"><span class="report-label">Sisa Tagihan Aktif</span><span class="report-value negative">${formatRupiah(totalRemaining)}</span></div>
            <div class="report-item"><span class="report-label">Invoice Lunas</span><span class="report-value positive">${invoices.filter(i => i.status === 'Lunas').length} invoice</span></div>
            <div class="report-item" style="border:none"><span class="report-label">Invoice Belum Lunas</span><span class="report-value negative">${invoices.filter(i => i.status !== 'Lunas').length} invoice</span></div>
        </div>`;
}

function updateWalletSelects() {
    const wallets = loadData(DB.wallets);
    const options = wallets.map(w => `<option value="${w.id}">${w.icon} ${w.name}</option>`).join('');
    const optionsWithEmpty = `<option value="">-- Pilih Dompet --</option>${options}`;

    ['transactionWallet', 'invoiceWallet'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const current = el.value;
            el.innerHTML = options;
            if (current) el.value = current;
        }
    });
    ['transferFrom', 'transferTo', 'debtWallet', 'receivableWallet'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            const current = el.value;
            el.innerHTML = optionsWithEmpty;
            if (current) el.value = current;
        }
    });
}

// ==================== NAVIGATION ====================

function showPage(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const page = document.getElementById('page-' + pageName);
    if (page) page.classList.add('active');
    const navMap = {
        'dashboard': 0, 'wallet': 1, 'invoice': 2, 'finance': 3, 'reports': 4,
        'customer': 3, 'products': 3, 'debt': 3, 'receivable': 3, 'settings': 4
    };
    const navItems = document.querySelectorAll('.nav-item');
    if (navMap[pageName] !== undefined && navItems[navMap[pageName]]) {
        navItems[navMap[pageName]].classList.add('active');
    }
    document.getElementById('mainHeader').style.display = pageName === 'settings' ? 'none' : 'block';
    renderAll();
    window.scrollTo(0, 0);
    if (pageName === 'settings') updateSyncStatus();
}

function switchFinanceTab(type) {
    currentTransactionType = type;
    document.querySelectorAll('#page-finance .tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    document.getElementById('finance-income').style.display = type === 'income' ? 'block' : 'none';
    document.getElementById('finance-expense').style.display = type === 'expense' ? 'block' : 'none';
    document.getElementById('finance-modal').style.display = type === 'modal' ? 'block' : 'none';
}

function switchInvoiceTab(tab) {
    window.invoiceTab = tab;
    document.querySelectorAll('#page-invoice .tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    renderInvoices();
}

function switchProductTab(type) {
    document.getElementById('productType').value = type;
    document.querySelectorAll('#page-products .tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    renderProducts();
}

function switchReportTab(tab) {
    window.reportTab = tab;
    document.querySelectorAll('#page-reports .tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    renderReports();
}

function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

// ==================== THEME & SETTINGS ====================

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    document.getElementById('darkModeToggle').classList.toggle('active');
    const settings = loadData(DB.settings);
    settings.theme = next;
    saveData(DB.settings, settings);
}

function saveSettings() {
    const settings = loadData(DB.settings);
    settings.businessName = BUSINESS_NAME;
    settings.address = BUSINESS_ADDRESS;
    settings.whatsapp = document.getElementById('settingWhatsApp').value;
    settings.theme = document.documentElement.getAttribute('data-theme');
    saveData(DB.settings, settings);
    alert('Pengaturan disimpan!');
    addActivity('Mengupdate pengaturan usaha', 'general');
}

function exportData() {
    const data = {};
    Object.values(DB).forEach(key => { data[key] = loadData(key); });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mughis-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    addActivity('Export data', 'general');
}

function importData(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            Object.entries(data).forEach(([key, value]) => { localStorage.setItem(key, JSON.stringify(value)); });
            alert('Data berhasil diimport!');
            addActivity('Import data', 'general');
            recalculateAll();
            renderAll();
        } catch (err) {
            alert('File tidak valid!');
        }
    };
    reader.readAsText(file);
    input.value = '';
}

function resetData() {
    if (!confirm('Yakin reset SEMUA data? Ini tidak bisa dibatalkan!')) return;
    Object.values(DB).forEach(key => localStorage.removeItem(key));
    localStorage.setItem(DB.wallets, JSON.stringify(defaultWallets));
    localStorage.setItem(DB.settings, JSON.stringify(defaultSettings));
    recalculateAll();
    renderAll();
    alert('Data direset!');
}

// ==================== SEND WA HUTANG PIUTANG ====================

function sendWADebt(id) {
    const debt = loadData(DB.debts).find(d => d.id === id);
    if (!debt || !debt.phone) return;

    let text = `*${BUSINESS_NAME}*\n${BUSINESS_ADDRESS}\n\n`;
    text += `Halo *${debt.name}*,\n\nKami mengingatkan bahwa Anda memiliki hutang kepada kami:\n\n`;
    text += `📅 Tanggal: ${formatDate(debt.date)}\n`;
    text += `⏰ Jatuh Tempo: ${formatDate(debt.dueDate)}\n`;
    text += `💰 Nominal: *${formatRupiah(debt.amount)}*\n`;
    if (debt.description) text += `📝 Keterangan: ${debt.description}\n`;
    text += `\nStatus: *${debt.status}*\n\nMohon untuk segera melakukan pembayaran.\nTerima kasih! 🙏`;

    const phone = debt.phone.replace(/\D/g, '').replace(/^0/, '62');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
}

function sendWAReceivable(id) {
    const rec = loadData(DB.receivables).find(r => r.id === id);
    if (!rec || !rec.phone) return;

    let text = `*${BUSINESS_NAME}*\n${BUSINESS_ADDRESS}\n\n`;
    text += `Halo *${rec.name}*,\n\nKami mengingatkan mengenai piutang yang belum diselesaikan:\n\n`;
    text += `📅 Tanggal: ${formatDate(rec.date)}\n`;
    text += `⏰ Jatuh Tempo: ${formatDate(rec.dueDate)}\n`;
    text += `💰 Nominal: *${formatRupiah(rec.amount)}*\n`;
    if (rec.description) text += `📝 Keterangan: ${rec.description}\n`;
    text += `\nStatus: *${rec.status}*\n\nMohon segera melakukan pembayaran. Terima kasih! 🙏`;

    const phone = rec.phone.replace(/\D/g, '').replace(/^0/, '62');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
}

// ==================== INVOICE DETAIL & SLIP ====================

function showInvoiceDetail(id) {
    currentInvoiceId = id;
    const inv = loadData(DB.invoices).find(i => i.id === id);
    if (!inv) return;

    const wallets = loadData(DB.wallets);
    const wallet = wallets.find(w => w.id === inv.walletId);

    let specsHtml = '';
    if (inv.type === 'print' && inv.specs) {
        specsHtml = `
        <div class="slip-section">
            <div class="slip-section-title">Spesifikasi Buku</div>
            <div class="slip-specs-grid">
                <div class="slip-specs-item"><div class="label">Ukuran Buku</div><div class="value">${inv.specs.bookSize || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Jenis Jilid</div><div class="value">${inv.specs.binding || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Ukuran Jadi</div><div class="value">${inv.specs.finalSize || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Kertas Isi</div><div class="value">${inv.specs.paperType || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Kertas Cover</div><div class="value">${inv.specs.coverType || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Laminating</div><div class="value">${inv.specs.laminating || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Wrapping</div><div class="value">${inv.specs.wrapping || '-'}</div></div>
            </div>
        </div>`;
    } else if (inv.type === 'laptop' && inv.specs) {
        specsHtml = `
        <div class="slip-section">
            <div class="slip-section-title">Spesifikasi Laptop</div>
            <div class="slip-specs-grid">
                <div class="slip-specs-item"><div class="label">Nama Laptop</div><div class="value">${inv.specs.laptopName || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Processor</div><div class="value">${inv.specs.processor || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">RAM</div><div class="value">${inv.specs.ram || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Storage</div><div class="value">${inv.specs.storage || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Layar</div><div class="value">${inv.specs.screen || '-'}</div></div>
                <div class="slip-specs-item"><div class="label">Kondisi</div><div class="value">${inv.specs.condition || '-'}</div></div>
                ${inv.specs.warranty ? `<div class="slip-specs-item"><div class="label">Garansi</div><div class="value">${inv.specs.warranty}</div></div>` : ''}
            </div>
        </div>`;
    } else if (inv.type === 'umum' && inv.specs) {
        specsHtml = `
        <div class="slip-section">
            <div class="slip-section-title">Keterangan Transaksi</div>
            <div class="slip-info-row"><span class="slip-info-label">Jenis</span><span class="slip-info-value">${inv.specs.umumType || '-'}</span></div>
            ${inv.specs.umumDesc ? `<div class="slip-info-row"><span class="slip-info-label">Detail</span><span class="slip-info-value">${inv.specs.umumDesc}</span></div>` : ''}
        </div>`;
    }

    const itemsHtml = (inv.items || []).map((item, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${item.name}</td>
            <td style="text-align:center">${item.qty}</td>
            <td class="amount">${formatRupiah(item.price)}</td>
            <td class="amount">${formatRupiah(item.qty * item.price)}</td>
        </tr>`).join('');

    const statusClass = inv.status === 'Lunas' ? 'lunas' : inv.status === 'DP' ? 'dp' : 'belum';
    const typeLabel = { print: 'Percetakan Buku', laptop: 'Laptop Bekas', umum: 'Umum' };

    const invoiceHtml = `
    <div class="slip-wrapper" id="printArea">
        <div class="slip-header">
            <div class="slip-logo-box">MG</div>
            <div class="slip-company-name">${BUSINESS_NAME}</div>
            <div class="slip-company-address">${BUSINESS_ADDRESS}<br>WA: ${BUSINESS_WA}</div>
            <div class="slip-invoice-badge">INVOICE</div>
        </div>

        <div class="slip-section">
            <div class="slip-section-title">Info Invoice</div>
            <div class="slip-info-row">
                <span class="slip-info-label">Nomor</span>
                <span class="slip-info-value" style="font-weight:800;color:#0ea5e9">${inv.number}</span>
            </div>
            <div class="slip-info-row">
                <span class="slip-info-label">Tanggal</span>
                <span class="slip-info-value">${formatDate(inv.date)}</span>
            </div>
            <div class="slip-info-row">
                <span class="slip-info-label">Jenis</span>
                <span class="slip-info-value">${typeLabel[inv.type] || inv.type}</span>
            </div>
            ${wallet ? `<div class="slip-info-row"><span class="slip-info-label">Dompet</span><span class="slip-info-value">${wallet.icon} ${wallet.name}</span></div>` : ''}
        </div>

        <div class="slip-section">
            <div class="slip-section-title">Data Pelanggan</div>
            <div class="slip-info-row">
                <span class="slip-info-label">Nama</span>
                <span class="slip-info-value">${inv.customerName}</span>
            </div>
            ${inv.customerPhone ? `<div class="slip-info-row"><span class="slip-info-label">Nomor HP</span><span class="slip-info-value">${inv.customerPhone}</span></div>` : ''}
            ${inv.customerAddress ? `<div class="slip-info-row"><span class="slip-info-label">Alamat</span><span class="slip-info-value">${inv.customerAddress}</span></div>` : ''}
        </div>

        ${specsHtml}

        <div class="slip-section">
            <div class="slip-section-title">Daftar Item</div>
            <table class="slip-table">
                <thead>
                    <tr>
                        <th style="width:24px">No</th>
                        <th>Item</th>
                        <th style="width:30px;text-align:center">Qty</th>
                        <th class="amount">Harga</th>
                        <th class="amount">Jumlah</th>
                    </tr>
                </thead>
                <tbody>${itemsHtml}</tbody>
            </table>
        </div>

        <div class="slip-total-box">
            <div class="slip-total-row"><span>Subtotal</span><span>${formatRupiah(inv.total)}</span></div>
            <div class="slip-total-row"><span>DP (Uang Muka)</span><span>${formatRupiah(inv.dp)}</span></div>
            <div class="slip-total-row final"><span>Sisa Tagihan</span><span>${formatRupiah(inv.remaining)}</span></div>
        </div>

        <div class="slip-status-row">
            <span class="slip-status-badge ${statusClass}">${inv.status === 'Lunas' ? '✅ LUNAS' : inv.status === 'DP' ? '⚠️ DP / BELUM LUNAS' : '❌ BELUM LUNAS'}</span>
        </div>

        ${inv.note ? `<div class="slip-note-box">📝 <strong>Catatan:</strong> ${inv.note}</div>` : ''}

        <div class="slip-payment-info">
            <div class="pay-title">💳 Metode Pembayaran</div>
            <div class="pay-row"><span class="pay-bank">🏦 SeaBank</span><span class="pay-number">901007430064 · a/n Muhammad Aghisna</span></div>
            <div class="pay-row"><span class="pay-bank">🏦 BSI</span><span class="pay-number">7197202798 · a/n Muhammad Aghisna</span></div>
            <div class="pay-row"><span class="pay-bank">📱 DANA</span><span class="pay-number">085217706587</span></div>
            <div class="pay-note">Kirim bukti transfer via WhatsApp setelah melakukan pembayaran</div>
        </div>

        <div class="slip-footer">Terima kasih telah mempercayai ${BUSINESS_NAME} 🙏</div>
    </div>`;

    document.getElementById('invoiceDetailContent').innerHTML = invoiceHtml;
    openModal('invoiceDetailModal');
}

// Bagikan sebagai foto
async function shareInvoiceAsImage() {
    const printArea = document.getElementById('printArea');
    if (!printArea) return;

    const btn = event.target;
    const orig = btn.textContent;
    btn.textContent = '⏳ Membuat gambar...';
    btn.disabled = true;

    try {
        const canvas = await html2canvas(printArea, {
            scale: 2.5,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false,
            windowWidth: 400,
            width: printArea.scrollWidth,
            height: printArea.scrollHeight
        });

        btn.textContent = orig;
        btn.disabled = false;

        canvas.toBlob(async (blob) => {
            const inv = loadData(DB.invoices).find(i => i.id === currentInvoiceId);
            const fileName = `${inv?.number || 'invoice'}-slip.png`;
            const file = new File([blob], fileName, { type: 'image/png' });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                try {
                    await navigator.share({ files: [file], title: `Invoice ${inv?.number}`, text: `Slip Invoice ${BUSINESS_NAME}` });
                    return;
                } catch (shareErr) {
                    if (shareErr.name === 'AbortError') return;
                }
            }

            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            alert('📸 Slip berhasil diunduh!\nBuka galeri dan bagikan via WhatsApp atau media sosial.');
        }, 'image/png');
    } catch (err) {
        btn.textContent = orig;
        btn.disabled = false;
        alert('Gagal membuat gambar: ' + err.message);
    }
}

function sendWhatsAppInvoice() {
    const inv = loadData(DB.invoices).find(i => i.id === currentInvoiceId);
    if (!inv) return;

    const typeLabel = { print: 'Percetakan Buku', laptop: 'Laptop Bekas', umum: 'Umum' };

    let text = `*${BUSINESS_NAME}*\n${BUSINESS_ADDRESS}\n\n`;
    text += `*Invoice: ${inv.number}*\n`;
    text += `Tanggal: ${formatDate(inv.date)}\n`;
    text += `Jenis: ${typeLabel[inv.type] || inv.type}\n\n`;
    text += `*Pelanggan:*\n${inv.customerName}\n${inv.customerPhone || '-'}\n${inv.customerAddress || '-'}\n\n`;

    if (inv.type === 'print' && inv.specs) {
        text += `*Spesifikasi Buku:*\nUkuran: ${inv.specs.bookSize || '-'}\nJilid: ${inv.specs.binding || '-'}\nKertas Isi: ${inv.specs.paperType || '-'}\nCover: ${inv.specs.coverType || '-'}\nLaminating: ${inv.specs.laminating || '-'}\nWrapping: ${inv.specs.wrapping || '-'}\n\n`;
    } else if (inv.type === 'laptop' && inv.specs) {
        text += `*Spesifikasi Laptop:*\n${inv.specs.laptopName || '-'}\nProcessor: ${inv.specs.processor || '-'}\nRAM: ${inv.specs.ram || '-'}\nStorage: ${inv.specs.storage || '-'}\nKondisi: ${inv.specs.condition || '-'}\n\n`;
    } else if (inv.type === 'umum' && inv.specs) {
        text += `*Keterangan:*\nJenis: ${inv.specs.umumType || '-'}\n${inv.specs.umumDesc || '-'}\n\n`;
    }

    text += `*Daftar Item:*\n`;
    (inv.items || []).forEach((item, i) => {
        text += `${i + 1}. ${item.name} x${item.qty} = ${formatRupiah(item.qty * item.price)}\n`;
    });
    text += `\n*Total: ${formatRupiah(inv.total)}*\n`;
    text += `DP: ${formatRupiah(inv.dp)}\n`;
    text += `Sisa: ${formatRupiah(inv.remaining)}\n`;
    text += `Status: *${inv.status}*\n\n`;
    text += `*Pembayaran:*\nSeaBank: 901007430064 (Muhammad Aghisna)\nBSI: 7197202798 (Muhammad Aghisna)\nDANA: 085217706587\n\n`;
    if (inv.note) text += `Catatan: ${inv.note}\n\n`;
    text += `Terima kasih! 🙏`;

    const phone = (inv.customerPhone || BUSINESS_WA).replace(/\D/g, '').replace(/^0/, '62');
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
}

function editCurrentInvoice() {
    closeModal('invoiceDetailModal');
    const inv = loadData(DB.invoices).find(i => i.id === currentInvoiceId);
    if (!inv) return;

    document.getElementById('invoiceId').value = inv.id;
    document.getElementById('invoiceType').value = inv.type;
    document.getElementById('invoiceModalTitle').textContent = 'Edit Invoice';
    document.getElementById('invoiceCustomerName').value = inv.customerName;
    document.getElementById('invoiceCustomerPhone').value = inv.customerPhone || '';
    document.getElementById('invoiceCustomerAddress').value = inv.customerAddress || '';
    document.getElementById('invoiceNote').value = inv.note || '';
    document.getElementById('invoiceTotal').value = inv.total;
    document.getElementById('invoiceDP').value = inv.dp;
    document.getElementById('invoiceRemaining').value = inv.remaining;
    document.getElementById('invoiceStatus').value = inv.status;

    document.getElementById('printSpecs').style.display = inv.type === 'print' ? 'block' : 'none';
    document.getElementById('laptopSpecs').style.display = inv.type === 'laptop' ? 'block' : 'none';
    document.getElementById('umumSpecs').style.display = inv.type === 'umum' ? 'block' : 'none';

    if (inv.type === 'print' && inv.specs) {
        document.getElementById('printBookSize').value = inv.specs.bookSize || '';
        document.getElementById('printBinding').value = inv.specs.binding || 'Lem Panas';
        document.getElementById('printFinalSize').value = inv.specs.finalSize || '';
        document.getElementById('printPaperType').value = inv.specs.paperType || '';
        document.getElementById('printCoverType').value = inv.specs.coverType || '';
        document.getElementById('printLaminating').value = inv.specs.laminating || 'Tidak';
        document.getElementById('printWrapping').value = inv.specs.wrapping || 'Tidak';
    } else if (inv.type === 'laptop' && inv.specs) {
        document.getElementById('laptopName').value = inv.specs.laptopName || '';
        document.getElementById('laptopProcessor').value = inv.specs.processor || '';
        document.getElementById('laptopRam').value = inv.specs.ram || '';
        document.getElementById('laptopStorage').value = inv.specs.storage || '';
        document.getElementById('laptopScreen').value = inv.specs.screen || '';
        document.getElementById('laptopCondition').value = inv.specs.condition || 'Like New';
        document.getElementById('laptopWarranty').value = inv.specs.warranty || '';
    } else if (inv.type === 'umum' && inv.specs) {
        document.getElementById('umumType').value = inv.specs.umumType || '';
        document.getElementById('umumDesc').value = inv.specs.umumDesc || '';
    }

    invoiceItems = inv.items ? JSON.parse(JSON.stringify(inv.items)) : [];
    renderInvoiceItems();
    openModal('invoiceModal');
}

document.addEventListener('DOMContentLoaded', init);
