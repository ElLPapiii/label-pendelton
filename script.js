let currentMode = 'mix';
let cartonData = [];

function todayISO() {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

document.getElementById('printDate').value = todayISO();

function switchMode(mode) {
  currentMode = mode;
  document.getElementById('btnSingle').classList.toggle('active', mode === 'single');
  document.getElementById('btnMix').classList.toggle('active', mode === 'mix');
  document.getElementById('singleFields').style.display = (mode === 'single') ? 'block' : 'none';
  document.getElementById('mixFields').style.display = (mode === 'mix') ? 'block' : 'none';
}

function getPresetData() {
  const style = document.getElementById('style').value;
  const colorCode = document.getElementById('colorCode').value;

  if (currentMode === 'single') {
    const size = document.getElementById('sizeSingle').value;
    const qty = document.getElementById('qtySingle').value;
    return {
      type: 'SINGLE',
      itemLine: `${style} ${colorCode} COLOR ${size} SIZE`,
      qty: qty
    };
  } else {
    const mix = document.getElementById('mixBreakdown').value;
    const qty = document.getElementById('qtyMix').value;
    return {
      type: 'MIXED',
      itemLine: `${style} ${colorCode} COLOR MIXED SIZE ${mix}`,
      qty: qty
    };
  }
}

function syncRows() {
  const totalVal = document.getElementById('totalCarton').value;
  const total = Math.max(0, parseInt(totalVal || '0', 10));
  const preset = getPresetData();

  if (cartonData.length < total) {
    while (cartonData.length < total) {
      cartonData.push({ ...preset });
    }
  } else {
    cartonData = cartonData.slice(0, total);
  }
  renderCartonTable();
  generateLabels();
}

function addCartonRow() {
  const preset = getPresetData();
  cartonData.push({ ...preset });
  document.getElementById('totalCarton').value = cartonData.length;
  renderCartonTable();
  generateLabels();
}

function deleteCartonRow(index) {
  cartonData.splice(index, 1);
  document.getElementById('totalCarton').value = cartonData.length;
  renderCartonTable();
  generateLabels();
}

function clearAllCartons() {
  if (cartonData.length === 0) return;
  if (confirm("Apakah Anda yakin ingin menghapus semua detail carton?")) {
    cartonData = [];
    document.getElementById('totalCarton').value = 0;
    renderCartonTable();
    generateLabels();
  }
}

function parseTargetCartons(targetStr, totalCartons) {
  const target = targetStr.trim().toLowerCase();
  const indices = new Set();

  if (target === '' || target === 'semua' || target === 'all') {
    for (let i = 0; i < totalCartons; i++) indices.add(i);
    return Array.from(indices);
  }

  const parts = target.split(',');
  parts.forEach(part => {
    part = part.trim();
    if (part.includes('-')) {
      const range = part.split('-').map(n => parseInt(n.trim(), 10));
      if (range.length === 2 && !isNaN(range[0]) && !isNaN(range[1])) {
        const start = Math.min(range[0], range[1]);
        const end = Math.max(range[0], range[1]);
        for (let i = start; i <= end; i++) {
          if (i >= 1 && i <= totalCartons) indices.add(i - 1);
        }
      }
    } else {
      const num = parseInt(part, 10);
      if (!isNaN(num) && num >= 1 && num <= totalCartons) {
        indices.add(num - 1);
      }
    }
  });

  return Array.from(indices);
}

function applyPresetToTarget() {
  if (cartonData.length === 0) {
    alert('Tidak ada carton pada tabel!');
    return;
  }
  const targetInput = document.getElementById('cartonTarget').value;
  const targetIndices = parseTargetCartons(targetInput, cartonData.length);

  if (targetIndices.length === 0) {
    alert('Nomor karton tidak valid atau di luar jangkauan Total Carton!');
    return;
  }

  const preset = getPresetData();
  targetIndices.forEach(index => {
    cartonData[index] = { ...preset };
  });

  renderCartonTable();
  generateLabels();
}

function renderCartonTable() {
  const body = document.getElementById('cartonTableBody');
  if (cartonData.length === 0) {
    body.innerHTML = `<tr><td colspan="4" style="text-align:center; color:#888; padding:12px;">Detail carton kosong. Klik "+ Tambah Carton" atau ubah Total Carton.</td></tr>`;
    return;
  }
  let html = '';
  cartonData.forEach((row, i) => {
    html += `
      <tr>
        <td style="text-align:center; font-weight:bold;">${i + 1}</td>
        <td><input value="${escapeHtml(row.itemLine)}" oninput="cartonData[${i}].itemLine=this.value"></td>
        <td><input type="number" value="${row.qty}" oninput="cartonData[${i}].qty=this.value"></td>
        <td style="text-align:center;">
          <button class="btn-danger" title="Hapus Baris" onclick="deleteCartonRow(${i})">🗑️</button>
        </td>
      </tr>`;
  });
  body.innerHTML = html;
}

function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function toggleBorder() {
  document.getElementById('preview').classList.toggle('show-border', document.getElementById('borderToggle').checked);
}

function autoFitText() {
  document.querySelectorAll('.item-line-container').forEach(container => {
    const textSpan = container.querySelector('.item-line-text');
    if (!textSpan) return;
    textSpan.style.transform = 'scaleX(1)';
    const containerWidth = container.clientWidth;
    const textWidth = textSpan.scrollWidth;
    if (textWidth > containerWidth) {
      textSpan.style.transform = `scaleX(${containerWidth / textWidth})`;
    }
  });

  document.querySelectorAll('.lbl-text-from-line').forEach(line => {
    line.style.transform = 'scaleX(1)';
    const parentWidth = line.parentElement.clientWidth;
    const lineWidth = line.scrollWidth;
    if (lineWidth > parentWidth) {
      line.style.transform = `scaleX(${(parentWidth - 2) / lineWidth})`;
    }
  });
}

function generateLabels() {
  const fromLines = document.getElementById('fromAddr').value.split('\n');
  let fromFormattedHTML = '';
  fromLines.forEach(line => {
    if (line.trim()) {
      fromFormattedHTML += `<span class="lbl-text-from-line">${escapeHtml(line)}</span>`;
    }
  });

  const toText = document.getElementById('toAddr').value.split('\n');
  const toName = toText[0] || '';
  const toAddr = toText.slice(1).join('\n');

  const po = document.getElementById('po').value;
  const totalCarton = cartonData.length;
  const printDate = document.getElementById('printDate').value.replace(/-/g, '/');

  document.getElementById('countLabel').textContent = `${totalCarton} Label dibuat`;

  if (totalCarton === 0) {
    document.getElementById('preview').innerHTML = `<div class="empty-msg">Tidak ada label untuk ditampilkan.<br>Silahkan isi Total Carton atau tambah baris di panel kanan.</div>`;
    return;
  }

  let html = '';
  cartonData.forEach((row, i) => {
    html += `
    <div class="label-sheet" data-index="${i}">
      <div class="label-grid">
        <div class="lbl-cell tall">
          <div class="lbl-title">FROM :</div>
          <div class="lbl-text-from">${fromFormattedHTML}</div>
        </div>
        <div class="lbl-cell right tall">
          <div class="lbl-title">TO :</div>
          <p class="lbl-text-to">${escapeHtml(toName)}\n${escapeHtml(toAddr)}</p>
        </div>
      </div>
      <div class="label-grid">
        <div class="postal-row">
          <div class="lbl-title">Ship to Postal Code</div>
          <p class="lbl-text-from" style="text-align:center;">&nbsp;</p>
        </div>
        <div class="carrier-row">
          <div><b>CARRIER :</b></div>
          <div><b>ASN# :</b></div>
          <div><b>PRO# :</b></div>
          <div><b>BL# :</b></div>
        </div>
      </div>
      <div class="po-row">
        <span>PO : ${escapeHtml(po)}</span>
        <span>CARTON : ${i + 1} OF ${totalCarton}</span>
      </div>
      <div class="item-block">
        <div class="item-line-container">
          <span class="item-line-text">${escapeHtml(row.itemLine)}</span>
        </div>
        <div class="qty">QTY : ${escapeHtml(String(row.qty))}</div>
      </div>
      <div class="filler"></div>
      <div class="footer-row">label print date : ${escapeHtml(printDate)}</div>
    </div>`;
  });

  document.getElementById('preview').innerHTML = html;
  setTimeout(autoFitText, 50);
}

/* FUNGSI MODAL & SIMPAN PDF AUTOMATIS */
function openSavePdfModal() {
  if (cartonData.length === 0) {
    alert("Tidak ada label untuk disimpan!");
    return;
  }
  document.getElementById('modalTotalPdfCount').textContent = cartonData.length;
  document.getElementById('pdfModal').classList.add('active');
}

function closeSavePdfModal() {
  document.getElementById('pdfModal').classList.remove('active');
}

function togglePdfCustomInput() {
  const isCustom = document.querySelector('input[name="pdfSaveRange"]:checked').value === 'custom';
  document.getElementById('pdfCustomBox').style.display = isCustom ? 'block' : 'none';
}

function downloadPdfFile() {
  const saveRangeType = document.querySelector('input[name="pdfSaveRange"]:checked').value;
  const poNumber = document.getElementById('po').value || 'Label';

  // Buat kontainer sementara untuk proses eksport
  const tempContainer = document.createElement('div');
  const allSheets = document.querySelectorAll('#preview .label-sheet');

  let selectedIndices = [];
  if (saveRangeType === 'all') {
    for (let i = 0; i < allSheets.length; i++) selectedIndices.push(i);
  } else {
    const rangeVal = document.getElementById('pdfRangeInput').value;
    selectedIndices = parseTargetCartons(rangeVal, cartonData.length);
    if (selectedIndices.length === 0) {
      alert('Format nomor carton tidak valid!');
      return;
    }
  }

  // Masukkan elemen yang dipilih ke kontainer sementara
  selectedIndices.forEach(index => {
    if (allSheets[index]) {
      const clone = allSheets[index].cloneNode(true);
      clone.style.margin = '0 auto';
      clone.style.boxShadow = 'none';
      tempContainer.appendChild(clone);
    }
  });

  // Konfigurasi unduhan html2pdf
  const opt = {
    margin: 0,
    filename: `Label_Pengiriman_PO_${poNumber}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true },
    jsPDF: { unit: 'in', format: [4, 6], orientation: 'portrait' }
  };

  const btn = document.getElementById('btnDownloadPdf');
  btn.disabled = true;
  btn.textContent = "⏳ Memproses...";

  // Menjalankan proses simpan file
  html2pdf().set(opt).from(tempContainer).save().then(() => {
    btn.disabled = false;
    btn.textContent = "📥 Download File PDF";
    closeSavePdfModal();
  }).catch(err => {
    console.error(err);
    btn.disabled = false;
    btn.textContent = "📥 Download File PDF";
    alert("Gagal mengunduh PDF!");
  });
}

// Inisialisasi awal
syncRows();
generateLabels();