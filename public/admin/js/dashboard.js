const token = localStorage.getItem('adminToken');
if (!token) {
    window.location.href = '/admin';
}

let allPayments = [];

async function fetchDashboardData() {
    try {
        const res = await fetch('/api/admin/payments', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
            window.location.href = '/admin';
            return;
        }

        const data = await res.json();
        if (data.success) {
            updateStats(data.stats);
            allPayments = data.payments;
            renderTable(allPayments);
        }
    } catch (err) {
        console.error('Error fetching data:', err);
    }
}

function updateStats(stats) {
    document.getElementById('statTotal').textContent = stats.total;
    document.getElementById('statPending').textContent = stats.pending;
    document.getElementById('statVerified').textContent = stats.verified;
    document.getElementById('statRejected').textContent = stats.rejected;
}

function renderTable(payments) {
    const tbody = document.getElementById('paymentsTableBody');
    tbody.innerHTML = '';

    payments.forEach(p => {
        const date = new Date(p.submission_date).toLocaleDateString();
        let statusClass = p.status === 'Pending Verification' ? 'pending' : (p.status === 'Verified' ? 'verified' : 'rejected');

        let actionBtns = '';
        if (p.screenshot) {
            actionBtns += `<button class="action-btn view" onclick="viewImage('${p.screenshot}')">IMG</button>`;
        }

        if (p.status === 'Pending Verification') {
            actionBtns += `
                <button class="action-btn verify" onclick="updateStatus(${p.id}, 'Verified')">Verify</button>
                <button class="action-btn reject" onclick="updateStatus(${p.id}, 'Rejected')">Reject</button>
            `;
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${date}</td>
            <td style="font-weight: 500;">${p.student_name}</td>
            <td>${p.student_id}</td>
            <td>${p.payment_method}</td>
            <td><strong>${p.transaction_id}</strong></td>
            <td>Rs. ${p.amount}</td>
            <td><span class="status-badge ${statusClass}">${p.status}</span></td>
            <td>${actionBtns}</td>
        `;
        tbody.appendChild(tr);
    });
}

async function updateStatus(id, status) {
    if (!confirm(`Are you sure you want to mark this as ${status}?`)) return;

    try {
        const res = await fetch('/api/admin/verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ id, status })
        });
        const data = await res.json();
        if (data.success) {
            fetchDashboardData();
        } else {
            alert(data.error);
        }
    } catch (e) {
        console.error(e);
        alert('Action failed.');
    }
}

// Search Functionality
document.getElementById('searchInput').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    const filtered = allPayments.filter(p =>
        p.transaction_id.toLowerCase().includes(term) ||
        p.student_name.toLowerCase().includes(term) ||
        p.student_id.toLowerCase().includes(term)
    );
    renderTable(filtered);
});

// CSV Auto-Match Logic
function openCsvModal() {
    document.getElementById('csvModal').style.display = 'flex';
    document.getElementById('csvMessage').innerHTML = '';
}

function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

async function processCsv() {
    const fileInput = document.getElementById('csvFileInput');
    const msg = document.getElementById('csvMessage');

    if (!fileInput.files[0]) {
        msg.innerHTML = '<span style="color:red">Please select a file first.</span>';
        return;
    }

    const formData = new FormData();
    formData.append('csv', fileInput.files[0]);

    msg.innerHTML = 'Processing...';

    try {
        const res = await fetch('/api/admin/upload-csv', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });

        const data = await res.json();
        if (data.success) {
            msg.innerHTML = `<span style="color:green">${data.message}</span>`;
            setTimeout(() => {
                closeModal('csvModal');
                fetchDashboardData();
            }, 2500);
        } else {
            msg.innerHTML = `<span style="color:red">${data.error}</span>`;
        }
    } catch (e) {
        msg.innerHTML = '<span style="color:red">Upload failed.</span>';
    }
}

function viewImage(src) {
    document.getElementById('screenshotImg').src = src;
    document.getElementById('imageModal').style.display = 'flex';
}

function exportCsv() {
    window.location.href = `/api/admin/export?authorization=Bearer_${token}`; // Browser nav doesn't pass auth headers well. For simplicity we could use a different approach or rely on cookies.
    // Modern approach for download with header:
    fetch('/api/admin/export', {
        headers: { 'Authorization': `Bearer ${token}` }
    })
        .then(res => res.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'verified_payments.csv';
            document.body.appendChild(a);
            a.click();
            a.remove();
        })
        .catch(err => alert('Export failed'));
}

function logout() {
    localStorage.removeItem('adminToken');
    window.location.href = '/admin';
}

// Init
fetchDashboardData();
