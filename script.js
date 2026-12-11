// ==========================================
    // 0. TAB NAVIGATION & INTEGRATION LOGIC
    // ==========================================
    function switchMainTab(tab) {
        const converterModule = document.getElementById('converterModule');
        const generatorModule = document.getElementById('generatorModule');
        const navBtnConverter = document.getElementById('navBtnConverter');
        const navBtnGenerator = document.getElementById('navBtnGenerator');

        if (tab === 'converter') {
            converterModule.classList.remove('hidden');
            generatorModule.classList.add('hidden');
            
            navBtnConverter.className = "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all bg-blue-600 text-white shadow-sm";
            navBtnGenerator.className = "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all text-slate-300 hover:text-white hover:bg-slate-700/50";
        } else {
            converterModule.classList.add('hidden');
            generatorModule.classList.remove('hidden');

            navBtnGenerator.className = "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all bg-blue-600 text-white shadow-sm";
            navBtnConverter.className = "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all text-slate-300 hover:text-white hover:bg-slate-700/50";

            updateConverterSheetDropdown();
            setTimeout(() => { fitPreviewZoom(); autoFitText(); }, 60);
        }
    }

    // Kelompokkan SEMUA karton (solid + mixed) berdasarkan PO, urut nomor carton
    function buildPoGroups() {
        const groups = new Map();
        Object.keys(combinedWorkbookData).forEach(sheetName => {
            (combinedWorkbookData[sheetName] || []).forEach(row => {
                const po = String(row["PO"] || "").trim() || "-";
                if (!groups.has(po)) groups.set(po, []);
                groups.get(po).push(row);
            });
        });
        const sortedPOs = Array.from(groups.keys()).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
        const result = {};
        sortedPOs.forEach(po => {
            result[po] = groups.get(po).slice().sort((r1, r2) => {
                const c1 = parseInt(r1["CARTON"]) || 0, c2 = parseInt(r2["CARTON"]) || 0;
                if (c1 !== c2) return c1 - c2;
                return String(r1["STYLE"] || "").localeCompare(String(r2["STYLE"] || ""));
            });
        });
        return result;
    }

    // Update Dropdown Pilihan di Generator Label (per PO utuh, termasuk Mixed)
    function updateConverterSheetDropdown() {
        const select = document.getElementById('selectConverterSheet');
        if (!select) return;

        select.innerHTML = "";
        const sheetNames = Object.keys(combinedWorkbookData);

        if (sheetNames.length === 0) {
            const opt = document.createElement('option');
            opt.value = "";
            opt.textContent = "-- Belum Ada Data Converter --";
            select.appendChild(opt);
            return;
        }

        const groups = buildPoGroups();
        const poKeys = Object.keys(groups);
        const isMixedRow = r => String(r["SIZE"] || "").startsWith("(");

        const grpPO = select;
        if (poKeys.length > 1) {
            const total = poKeys.reduce((n, k) => n + groups[k].length, 0);
            const optAll = document.createElement('option');
            optAll.value = "ALL";
            optAll.textContent = `SEMUA PO (${poKeys.length} PO, ${total} karton)`;
            grpPO.appendChild(optAll);
        }
        poKeys.forEach(po => {
            const rows = groups[po];
            const mixed = rows.filter(isMixedRow).length;
            const opt = document.createElement('option');
            opt.value = "PO::" + po;
            opt.textContent = `PO ${po} - ${rows.length} karton (mixed ${mixed})`;
            grpPO.appendChild(opt);
        });
        // Default: PO dari sheet yang sedang dipilih di converter
        const curRows = combinedWorkbookData[currentPreviewSheet];
        if (curRows && curRows.length && currentPreviewSheet !== "2.MIXED") {
            const want = "PO::" + String(curRows[0]["PO"]);
            if (Array.from(select.options).some(o => o.value === want)) select.value = want;
        }
    }

    // Action: Tarik Data Dari Dropdown Pilihan di Generator Label
    function pullDataFromConverter() {
        const select = document.getElementById('selectConverterSheet');
        const key = select ? select.value : "";

        if (!key || Object.keys(combinedWorkbookData).length === 0) {
            alert("Silakan upload file Excel di modul Packing List Converter terlebih dahulu!");
            return;
        }
        applySheetToGenerator(key);
    }

    // Kirim dari Converter ke Generator (otomatis dikelompokkan per PO, mixed ikut menyatu)
    function exportCurrentSheetToGenerator() {
        const rows = combinedWorkbookData[currentPreviewSheet];
        if (!currentPreviewSheet || !rows || rows.length === 0) {
            alert("Tidak ada data sheet yang dapat dikirim!");
            return;
        }

        let key;
        if (currentPreviewSheet === "2.MIXED") {
            // Sheet Mixed berisi banyak PO -> kirim semua PO, tersusun per PO
            key = Object.keys(buildPoGroups()).length > 1 ? "ALL" : "PO::" + String(rows[0]["PO"]);
        } else {
            key = "PO::" + String(rows[0]["PO"]);
        }

        if (applySheetToGenerator(key)) {
            const select = document.getElementById('selectConverterSheet');
            switchMainTab('generator');
            if (select) select.value = key;
        }
    }

    // Core logic: terapkan data (per PO / semua PO / sheet asli) ke Generator Label
    function applySheetToGenerator(key) {
        let sheetRows = [];
        let labelName = key;

        if (key === "ALL") {
            const groups = buildPoGroups();
            Object.keys(groups).forEach(po => { sheetRows = sheetRows.concat(groups[po]); });
            labelName = "Semua PO";
        } else if (key.startsWith("PO::")) {
            const po = key.substring(4);
            sheetRows = buildPoGroups()[po] || [];
            labelName = "PO " + po;
        } else {
            sheetRows = combinedWorkbookData[key] || [];
            labelName = 'Sheet "' + key + '"';
        }

        if (!sheetRows || sheetRows.length === 0) {
            alert("Data tidak ditemukan!");
            return false;
        }

        cartonData = sheetRows.map(row => {
            const sizeStr = String(row["SIZE"] || "");
            return {
                po: String(row["PO"] || ""),
                cartonNo: row["CARTON"],
                ofCarton: row["OF CARTON"],
                style: String(row["STYLE"] || ""),
                color: String(row["COLOR CODE"] || ""),
                mixed: sizeStr.startsWith("("),
                size: sizeStr,
                qty: row["QTY"] || "0"
            };
        });

        renderCartonTable();
        generateLabels();

        const poCount = new Set(cartonData.map(c => c.po)).size;
        const mixedCount = cartonData.filter(c => c.mixed).length;
        alert(`Berhasil menarik ${cartonData.length} karton (${poCount} PO, termasuk ${mixedCount} mixed) dari ${labelName} ke Generator Label!`);
        return true;
    }

    // ==========================================
    // 1. CONVERT PACKING LIST LOGIC
    // ==========================================
    let uploadedFilesList = [];
    let combinedWorkbookData = {};
    let currentPreviewSheet = "";

    lucide.createIcons();

    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const uploadedFilesContainer = document.getElementById('uploadedFilesContainer');
    const filesList = document.getElementById('filesList');
    const totalFilesText = document.getElementById('totalFilesText');
    const btnClearFiles = document.getElementById('btnClearFiles');
    const statusArea = document.getElementById('statusArea');
    const resultSection = document.getElementById('resultSection');
    const outputSheetTabsContainer = document.getElementById('outputSheetTabsContainer');
    const tableBody = document.getElementById('tableBody');
    const btnDownload = document.getElementById('btnDownload');

    dropZone.addEventListener('click', () => fileInput.click());

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('drag-over');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('drag-over');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        if (dt.files.length > 0) {
            handleMultipleFilesUpload(Array.from(dt.files));
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleMultipleFilesUpload(Array.from(e.target.files));
        }
    });

    btnClearFiles.addEventListener('click', resetAllData);
    btnDownload.addEventListener('click', executeDownloadExcel);

    function parseColorCode(val) {
        if (!val) return "";
        const strVal = String(val).trim();
        const match = strVal.match(/^\d+/);
        return match ? match[0] : strVal;
    }

    function getFormattedDateWithSlash() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}/${mm}/${dd}`;
    }

    function resetAllData() {
        uploadedFilesList = [];
        combinedWorkbookData = {};
        currentPreviewSheet = "";
        fileInput.value = "";
        fileNameDisplay.textContent = "Belum ada file diunggah";
        uploadedFilesContainer.classList.add('hidden');
        resultSection.classList.add('hidden');
        hideStatus();
    }

    async function handleMultipleFilesUpload(files) {
        const validFiles = files.filter(f => f.name.endsWith('.xlsx') || f.name.endsWith('.xls'));
        
        if (validFiles.length === 0) {
            showStatus('error', 'Silakan pilih file Excel berformat .xlsx atau .xls!');
            return;
        }

        uploadedFilesList = validFiles;
        fileNameDisplay.textContent = `${uploadedFilesList.length} file dipilih`;
        renderUploadedFilesList();
        showStatus('loading', `Membaca dan memproses ${uploadedFilesList.length} file Excel...`);

        combinedWorkbookData = { "2.MIXED": [] };
        const currentDateStr = getFormattedDateWithSlash();

        try {
            for (let i = 0; i < uploadedFilesList.length; i++) {
                await parseSingleExcelFile(uploadedFilesList[i], currentDateStr);
            }

            if (combinedWorkbookData["2.MIXED"].length === 0) {
                delete combinedWorkbookData["2.MIXED"];
            }

            if (Object.keys(combinedWorkbookData).length === 0) {
                showStatus('error', 'Tidak ada data karton valid yang ditemukan dari file yang diunggah.');
                return;
            }

            hideStatus();
            renderDashboardStats();
            currentPreviewSheet = Object.keys(combinedWorkbookData)[0];
            renderOutputSheetTabs();
            switchOutputPreviewSheet(currentPreviewSheet);
            updateConverterSheetDropdown();
            resultSection.classList.remove('hidden');
            lucide.createIcons();

        } catch (err) {
            console.error("Error batch conversion:", err);
            showStatus('error', 'Terjadi kesalahan saat memproses file Excel: ' + err.message);
        }
    }

    function renderUploadedFilesList() {
        filesList.innerHTML = "";
        totalFilesText.textContent = uploadedFilesList.length;

        uploadedFilesList.forEach((file) => {
            const badge = document.createElement('div');
            badge.className = "inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700";
            badge.innerHTML = `<i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 text-blue-600"></i> ${file.name}`;
            filesList.appendChild(badge);
        });

        uploadedFilesContainer.classList.remove('hidden');
        lucide.createIcons();
    }

    function parseSingleExcelFile(file, printDateStr) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = function (e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });

                    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
                        resolve(); return;
                    }

                    let targetSheetName = workbook.SheetNames.find(name => name.toLowerCase().trim() === 'master');
                    if (!targetSheetName) targetSheetName = workbook.SheetNames[0];

                    const worksheet = workbook.Sheets[targetSheetName];
                    if (!worksheet) { resolve(); return; }

                    const rawJson = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
                    if (!rawJson || rawJson.length === 0) { resolve(); return; }

                    let poNo = "";
                    let style = "";
                    let fileTotalCartons = 0;

                    for (let r = 0; r < Math.min(15, rawJson.length); r++) {
                        const row = rawJson[r];
                        for (let c = 0; c < row.length; c++) {
                            const cellStr = String(row[c] || "").toUpperCase().trim();
                            if (cellStr.includes("PO NO.")) {
                                poNo = String(row[c + 3] || row[c + 2] || row[c + 1] || "").trim();
                            } else if (cellStr.includes("STYLE")) {
                                style = String(row[c + 3] || row[c + 2] || row[c + 1] || "").trim();
                            } else if (cellStr.includes("TOTAL CTN") || cellStr.includes("TOTAL CARTON")) {
                                const val = parseInt(row[c + 1] || row[c + 2] || 0);
                                if (!isNaN(val) && val > 0) fileTotalCartons = Math.max(fileTotalCartons, val);
                            }
                        }
                    }

                    if (!poNo) {
                        const matchPO = file.name.match(/\d{7,8}/);
                        poNo = matchPO ? matchPO[0] : "82005755";
                    }
                    if (!style) style = "STYLE";

                    let headerRowIdx = -1;
                    for (let r = 0; r < Math.min(20, rawJson.length); r++) {
                        const rowVals = rawJson[r].map(v => String(v).toUpperCase().trim());
                        if (rowVals.some(v => v.includes("CARTON NUMBER") || v.includes("COLOR"))) {
                            headerRowIdx = r; break;
                        }
                    }
                    if (headerRowIdx === -1) headerRowIdx = 10;

                    const knownSizes = ["XS", "SM", "MD", "LG", "XL", "XXL", "S", "M", "L"];
                    const sizeColMap = {};

                    [headerRowIdx, headerRowIdx + 1].forEach(rIdx => {
                        if (rIdx < rawJson.length) {
                            rawJson[rIdx].forEach((colVal, colIdx) => {
                                const sizeKey = String(colVal || "").trim().toUpperCase();
                                if (knownSizes.includes(sizeKey)) {
                                    sizeColMap[sizeKey] = colIdx;
                                }
                            });
                        }
                    });

                    for (let r = headerRowIdx + 2; r < rawJson.length; r++) {
                        const row = rawJson[r];
                        if (!row || row.length === 0) continue;
                        const ctnStart = parseInt(String(row[0] || "").trim());
                        let ctnEnd = parseInt(String(row[2] || "").trim());
                        if (!isNaN(ctnStart)) {
                            if (isNaN(ctnEnd)) ctnEnd = ctnStart;
                            if (ctnEnd > fileTotalCartons) fileTotalCartons = ctnEnd;
                        }
                    }

                    let currentColor = "";
                    const solidRows = [];

                    for (let r = headerRowIdx + 2; r < rawJson.length; r++) {
                        const row = rawJson[r];
                        if (!row || row.length === 0) continue;

                        const col1 = String(row[0] || "").trim();
                        const col3 = String(row[2] || "").trim();
                        const colorVal = String(row[3] || "").trim();

                        if (colorVal !== "" && isNaN(Number(colorVal))) {
                            currentColor = parseColorCode(colorVal);
                        }

                        const ctnStart = parseInt(col1);
                        let ctnEnd = parseInt(col3);

                        if (isNaN(ctnStart)) continue;
                        if (isNaN(ctnEnd)) ctnEnd = ctnStart;

                        const sizeCounts = {};
                        Object.keys(sizeColMap).forEach(szKey => {
                            const colIdx = sizeColMap[szKey];
                            const cntVal = parseInt(row[colIdx]);
                            if (!isNaN(cntVal) && cntVal > 0) sizeCounts[szKey] = cntVal;
                        });

                        let qtyPerCtn = parseInt(row[16] || row[15] || row[14]);
                        if (isNaN(qtyPerCtn)) {
                            qtyPerCtn = Object.values(sizeCounts).reduce((a, b) => a + b, 0);
                        }

                        const activeSizes = Object.keys(sizeCounts);
                        const isMixed = activeSizes.length > 1;

                        if (isMixed) {
                            const sizeBreakdownStr = "(" + activeSizes.map(s => `${s}/${sizeCounts[s]}`).join(", ") + ")";
                            for (let ctn = ctnStart; ctn <= ctnEnd; ctn++) {
                                combinedWorkbookData["2.MIXED"].push({
                                    "CARTON": ctn,
                                    "OF CARTON": fileTotalCartons,
                                    "PO": poNo,
                                    "STYLE": style,
                                    "COLOR CODE": currentColor,
                                    "SIZE": sizeBreakdownStr,
                                    "QTY": qtyPerCtn,
                                    "PRINT DATE": printDateStr
                                });
                            }
                        } else {
                            const solidSize = activeSizes.length === 1 ? activeSizes[0] : "SOLID";
                            for (let ctn = ctnStart; ctn <= ctnEnd; ctn++) {
                                solidRows.push({
                                    "CARTON": ctn,
                                    "OF CARTON": fileTotalCartons,
                                    "PO": poNo,
                                    "STYLE": style,
                                    "COLOR CODE": currentColor,
                                    "SIZE": solidSize,
                                    "QTY": qtyPerCtn,
                                    "PRINT DATE": printDateStr
                                });
                            }
                        }
                    }

                    if (solidRows.length > 0) {
                        let sheetTitle = `${poNo} - ${style}`;
                        if (combinedWorkbookData[sheetTitle]) {
                            sheetTitle = `${poNo} - ${style} (${file.name.substring(0, 6)})`;
                        }
                        combinedWorkbookData[sheetTitle] = solidRows;
                    }

                    resolve();
                } catch (err) { reject(err); }
            };
            reader.onerror = (e) => reject(e);
            reader.readAsArrayBuffer(file);
        });
    }

    function renderDashboardStats() {
        let totalCartons = 0;
        let totalQty = 0;
        let mixedCartonsCount = combinedWorkbookData["2.MIXED"] ? combinedWorkbookData["2.MIXED"].length : 0;
        const totalSheets = Object.keys(combinedWorkbookData).length;

        Object.values(combinedWorkbookData).forEach(rows => {
            totalCartons += rows.length;
            rows.forEach(r => totalQty += (parseInt(r["QTY"]) || 0));
        });

        document.getElementById('kpiTotalCartons').textContent = totalCartons.toLocaleString('id-ID');
        document.getElementById('kpiTotalQty').textContent = totalQty.toLocaleString('id-ID');
        document.getElementById('kpiTotalSheets').textContent = totalSheets;
        document.getElementById('kpiMixedCartons').textContent = mixedCartonsCount.toLocaleString('id-ID');
    }

    function renderOutputSheetTabs() {
        outputSheetTabsContainer.innerHTML = "";
        Object.keys(combinedWorkbookData).forEach(sheetName => {
            const btn = document.createElement('button');
            btn.className = `px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 border ${
                sheetName === currentPreviewSheet
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`;
            btn.innerHTML = `<i data-lucide="table" class="w-3.5 h-3.5"></i> ${sheetName}`;
            btn.addEventListener('click', () => switchOutputPreviewSheet(sheetName));
            outputSheetTabsContainer.appendChild(btn);
        });
        lucide.createIcons();
    }

    function switchOutputPreviewSheet(sheetName) {
        currentPreviewSheet = sheetName;
        renderOutputSheetTabs();
        renderTableRows(combinedWorkbookData[sheetName] || []);
    }

    function renderTableRows(rows) {
        tableBody.innerHTML = "";
        document.getElementById('tableRowsCount').textContent = `Menampilkan ${rows.length} baris data pada sheet "${currentPreviewSheet}"`;

        if (rows.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400">Tidak ada data di sheet ini</td></tr>`;
            return;
        }

        rows.forEach((row, idx) => {
            const tr = document.createElement('tr');
            tr.className = idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/50 hover:bg-slate-100/50';
            const isMixedFormat = String(row["SIZE"]).startsWith('(');

            tr.innerHTML = `
                <td class="py-2.5 px-4 font-semibold text-slate-900">${row["CARTON"]}</td>
                <td class="py-2.5 px-4 text-slate-500">${row["OF CARTON"]}</td>
                <td class="py-2.5 px-4 font-mono">${row["PO"]}</td>
                <td class="py-2.5 px-4 font-mono">${row["STYLE"]}</td>
                <td class="py-2.5 px-4"><span class="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-mono">${row["COLOR CODE"]}</span></td>
                <td class="py-2.5 px-4 font-medium ${isMixedFormat ? 'text-amber-700 bg-amber-50/60 rounded' : 'text-slate-800'}">${row["SIZE"]}</td>
                <td class="py-2.5 px-4 text-right font-bold text-blue-600">${row["QTY"]}</td>
                <td class="py-2.5 px-4 text-center text-emerald-600 font-mono font-medium">${row["PRINT DATE"]}</td>
            `;
            tableBody.appendChild(tr);
        });
    }

    function executeDownloadExcel() {
        try {
            if (Object.keys(combinedWorkbookData).length === 0) {
                alert("Tidak ada data yang dapat diunduh!");
                return;
            }

            const outWorkbook = XLSX.utils.book_new();
            const sheetNames = Object.keys(combinedWorkbookData);

            if (sheetNames.includes("2.MIXED")) {
                sheetNames.splice(sheetNames.indexOf("2.MIXED"), 1);
                sheetNames.unshift("2.MIXED");
            }

            sheetNames.forEach(sName => {
                const wsData = combinedWorkbookData[sName];
                const ws = XLSX.utils.json_to_sheet(wsData, {
                    header: ["CARTON", "OF CARTON", "PO", "STYLE", "COLOR CODE", "SIZE", "QTY", "PRINT DATE"]
                });

                ws['!cols'] = [
                    { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 12 },
                    { wch: 14 }, { wch: 30 }, { wch: 10 }, { wch: 14 }
                ];

                XLSX.utils.book_append_sheet(outWorkbook, ws, sName);
            });

            XLSX.writeFile(outWorkbook, "DL_.xlsx");
        } catch (err) {
            console.error("Download Error:", err);
            alert("Gagal mendownload file Excel: " + err.message);
        }
    }

    function showStatus(type, message) {
        statusArea.classList.remove('hidden');
        if (type === 'loading') {
            statusArea.innerHTML = `
                <div class="p-4 bg-blue-50 border border-blue-200 text-blue-700 rounded-2xl flex items-center gap-3 text-xs font-medium">
                    <svg class="animate-spin h-4 w-4 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>${message}</span>
                </div>`;
        } else if (type === 'error') {
            statusArea.innerHTML = `
                <div class="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl flex items-center gap-3 text-xs font-medium">
                    <i data-lucide="alert-circle" class="w-4 h-4 text-rose-600 shrink-0"></i>
                    <span>${message}</span>
                </div>`;
            lucide.createIcons();
        }
    }

    function hideStatus() { statusArea.classList.add('hidden'); }

    // ==========================================
    // 2. GENERATOR LABEL PENGIRIMAN LOGIC
    // ==========================================
    let cartonData = [];

    function todayISO(){
        const d = new Date();
        return d.toISOString().split('T')[0];
    }
    document.getElementById('printDate').value = todayISO();

    // Susun teks baris item dari kolom terpisah: Style, Kode Color, Mixed/bukan, Size
    function buildItemLine(row){
        const style = (row.style || '').trim();
        const color = (row.color || '').trim();
        const size = (row.size || '').trim();
        const colorPart = color ? `${color} COLOR` : '';
        const text = row.mixed
            ? `${style} ${colorPart} MIXED SIZE ${size}`
            : `${style} ${colorPart} ${size ? size + ' SIZE' : ''}`;
        return text.replace(/\s+/g, ' ').trim();
    }

    function getFirstPO(){
        const r = cartonData.find(c => c.po);
        return r ? String(r.po) : '';
    }

    function addCartonRow(){
        const last = cartonData[cartonData.length - 1];
        const lastNo = last ? parseInt(last.cartonNo) : 0;
        cartonData.push({
            po: last ? last.po : '',
            cartonNo: last ? (isNaN(lastNo) ? cartonData.length + 1 : lastNo + 1) : 1,
            ofCarton: last ? last.ofCarton : '',
            style: last ? last.style : '',
            color: last ? last.color : '',
            mixed: last ? !!last.mixed : false,
            size: last ? last.size : '',
            qty: last ? last.qty : ''
        });
        renderCartonTable();
        generateLabels();
    }

    function deleteCartonRow(index){
        cartonData.splice(index, 1);
        renderCartonTable();
        generateLabels();
    }

    function clearAllCartons(){
        if(cartonData.length === 0) return;
        if(confirm("Apakah Anda yakin ingin menghapus semua detail carton?")){
            cartonData = [];
            renderCartonTable();
            generateLabels();
        }
    }

    function updateCarton(i, field, value){
        if(!cartonData[i]) return;
        cartonData[i][field] = value;
        generateLabels();
    }

    function toggleCartonMixed(i, checked){
        cartonData[i].mixed = checked;
        renderCartonTable();
        generateLabels();
    }

    function parseTargetCartons(targetStr, totalCartons){
        const target = targetStr.trim().toLowerCase();
        const indices = new Set();

        if(target === '' || target === 'semua' || target === 'all'){
            for(let i = 0; i < totalCartons; i++) indices.add(i);
            return Array.from(indices);
        }

        const parts = target.split(',');
        parts.forEach(part => {
            part = part.trim();
            if(part.includes('-')){
                const range = part.split('-').map(n => parseInt(n.trim(), 10));
                if(range.length === 2 && !isNaN(range[0]) && !isNaN(range[1])){
                    const start = Math.min(range[0], range[1]);
                    const end = Math.max(range[0], range[1]);
                    for(let i = start; i <= end; i++){
                        if(i >= 1 && i <= totalCartons) indices.add(i - 1);
                    }
                }
            } else {
                const num = parseInt(part, 10);
                if(!isNaN(num) && num >= 1 && num <= totalCartons){
                    indices.add(num - 1);
                }
            }
        });

        return Array.from(indices);
    }

    function renderCartonTable(){
        const body = document.getElementById('cartonTableBody');
        if(cartonData.length === 0){
            body.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#888; padding:12px;">Detail carton kosong. Tarik data dari converter terlebih dahulu.</td></tr>`;
            return;
        }
        let html = '';
        cartonData.forEach((row, i) => {
            html += `
            <tr>
                <td style="text-align:center; font-weight:bold;">${i+1}</td>
                <td><input type="text" value="${escapeHtml(String(row.po || ''))}" oninput="updateCarton(${i},'po',this.value)"></td>
                <td><input type="text" value="${escapeHtml(String(row.style || ''))}" oninput="updateCarton(${i},'style',this.value)"></td>
                <td><input type="text" value="${escapeHtml(String(row.color || ''))}" oninput="updateCarton(${i},'color',this.value)"></td>
                <td style="text-align:center;"><input type="checkbox" style="width:18px; height:18px;" ${row.mixed ? 'checked' : ''} onchange="toggleCartonMixed(${i}, this.checked)"></td>
                <td><input type="text" class="in-size" title="${escapeHtml(String(row.size || ''))}" value="${escapeHtml(String(row.size || ''))}" placeholder="${row.mixed ? '(SM/6, XL/6, MD/5)' : 'MD'}" oninput="updateCarton(${i},'size',this.value)"></td>
                <td><input type="number" value="${escapeHtml(String(row.qty ?? ''))}" oninput="updateCarton(${i},'qty',this.value)"></td>
            </tr>`;
        });
        body.innerHTML = html;
    }

    function escapeHtml(str){
        return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    function toggleBorder(){
        document.getElementById('preview').classList.toggle('show-border', document.getElementById('borderToggle').checked);
    }

    function autoFitText(){
        document.querySelectorAll('.item-line-container').forEach(container => {
            const textSpan = container.querySelector('.item-line-text');
            if(!textSpan) return;
            textSpan.style.transform = 'scaleX(1)';
            const containerWidth = container.clientWidth;
            const textWidth = textSpan.scrollWidth;
            if(textWidth > containerWidth){
                textSpan.style.transform = `scaleX(${containerWidth / textWidth})`;
            }
        });

        document.querySelectorAll('.lbl-text-from-line').forEach(line => {
            line.style.transform = 'scaleX(1)';
            const parentWidth = line.parentElement.clientWidth;
            const lineWidth = line.scrollWidth;
            if(lineWidth > parentWidth){
                line.style.transform = `scaleX(${(parentWidth - 2) / lineWidth})`;
            }
        });
    }

    // ----- Modal edit pengirim / penerima / tanggal -----
    function openAddrModal(focusId){
        document.getElementById('addrModal').classList.add('active');
        const el = document.getElementById(focusId || 'fromAddr');
        if(el) setTimeout(() => el.focus(), 30);
    }
    function closeAddrModal(){
        document.getElementById('addrModal').classList.remove('active');
    }
    function updateAddrSummary(){
        const fromLines = document.getElementById('fromAddr').value.split('\n').filter(l => l.trim());
        const toLines = document.getElementById('toAddr').value.split('\n').filter(l => l.trim());
        const fmt = lines => lines.length
            ? `<b>${escapeHtml(lines[0])}</b>\n${escapeHtml(lines.slice(1).join(', '))}`
            : '<span style="color:#94a3b8;">(kosong - klik untuk isi)</span>';
        document.getElementById('sumFrom').innerHTML = fmt(fromLines);
        document.getElementById('sumTo').innerHTML = fmt(toLines);
        const d = document.getElementById('printDate').value;
        document.getElementById('sumDate').textContent = d ? d.split('-').reverse().join('/') : '-';
    }

    // ----- Zoom preview (hanya tampilan layar) -----
    let previewAutoFit = false;
    let previewZoom = 0.8;
    function applyPreviewZoom(z){
        previewZoom = Math.min(2.4, Math.max(0.6, z));
        document.getElementById('preview').style.zoom = previewZoom;
        document.getElementById('zoomPct').textContent = Math.round(previewZoom * 100) + '%';
        setTimeout(autoFitText, 30);
    }
    function fitPreviewZoom(force){
        if(force) previewAutoFit = true;
        if(!previewAutoFit) return;
        const wrap = document.getElementById('previewWrap');
        if(!wrap || wrap.clientWidth === 0) return;
        const avail = wrap.clientWidth - 40 - 10; // padding + ruang scrollbar
        applyPreviewZoom(Math.round((avail / 384) * 20) / 20); // 4in = 384px, langkah 5%
    }
    function changePreviewZoom(delta){
        previewAutoFit = false;
        applyPreviewZoom(Math.round((previewZoom + delta) * 100) / 100);
    }
    window.addEventListener('resize', () => fitPreviewZoom());
    document.addEventListener('keydown', e => { if(e.key === 'Escape') closeAddrModal(); });

    function generateLabels(){
        updateAddrSummary();
        const fromLines = document.getElementById('fromAddr').value.split('\n');
        let fromFormattedHTML = '';
        fromLines.forEach(line => {
            if(line.trim()){
                fromFormattedHTML += `<span class="lbl-text-from-line">${escapeHtml(line)}</span>`;
            }
        });

        // Tiap baris TO satu baris penuh (tidak turun), otomatis dipadatkan bila lebih lebar dari kolom
        let toFormattedHTML = '';
        document.getElementById('toAddr').value.split('\n').forEach(line => {
            if(line.trim()){
                toFormattedHTML += `<span class="lbl-text-from-line">${escapeHtml(line)}</span>`;
            }
        });

        const totalCarton = cartonData.length;
        const printDate = document.getElementById('printDate').value.replace(/-/g, '/');

        const poCountLbl = new Set(cartonData.map(c => c.po || '-')).size;
        document.getElementById('countLabel').textContent = `${totalCarton} Label dibuat (${poCountLbl} PO)`;

        if(totalCarton === 0){
            document.getElementById('preview').innerHTML = `<div class="empty-msg">Tidak ada label untuk ditampilkan.<br>Tarik data dari converter terlebih dahulu.</div>`;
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
                        <div class="lbl-text-to">${toFormattedHTML}</div>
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
                    <span>PO : ${escapeHtml(String(row.po || ''))}</span>
                    <span>CARTON : ${escapeHtml(String(row.cartonNo || i+1))} OF ${escapeHtml(String(row.ofCarton || totalCarton))}</span>
                </div>
                <div class="item-block">
                    <div class="item-line-container">
                        <span class="item-line-text">${escapeHtml(buildItemLine(row))}</span>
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


    /* CETAK LABEL: dirender di iframe terisolasi agar hasil cetak = 4x6 inch murni */
    function printLabels(){
        if(cartonData.length === 0){
            alert("Tidak ada label untuk dicetak!");
            return;
        }
        const sheets = document.querySelectorAll('#preview .label-sheet');
        if(!sheets.length){ generateLabels(); }

        // CSS label dimuat dari styles.css lewat <link> (bukan dari tag <style>)
        const cssUrl = new URL('styles.css', document.baseURI).href;
        const showBorder = document.getElementById('borderToggle').checked;

        const printCss = `
            :root { --ink:#111; --line:#111; --paper:#fff; --panel:#f4f5f7; }
            *, *::before, *::after { box-sizing: border-box; }
            html, body { margin: 0; padding: 0; background: #fff; }
            body { font-family: "Microsoft Sans Serif", Arial, sans-serif; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            p, h1, h2, h3 { margin: 0; }
            @page { size: 4in 6in; margin: 0; }
            .label-sheet {
                width: 4in !important; height: 6in !important; margin: 0 !important;
                box-shadow: none !important; overflow: hidden;
                break-after: page; page-break-after: always;
                ${showBorder ? 'border: 1px solid #111 !important;' : 'border: none !important;'}
            }
            .label-sheet:last-child { break-after: auto; page-break-after: auto; }
        `;

        let sheetsHtml = '';
        document.querySelectorAll('#preview .label-sheet').forEach(sh => {
            const c = sh.cloneNode(true);
            c.querySelectorAll('[style*="transform"]').forEach(el => el.style.transform = '');
            sheetsHtml += c.outerHTML;
        });

        const old = document.getElementById('printFrame');
        if(old) old.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'printFrame';
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Label_PO_${escapeHtml(getFirstPO())}</title>
            <link rel="stylesheet" href="${cssUrl}">
            <style>${printCss}
                /* styles.css punya @media print yang menyembunyikan semua elemen kecuali #preview.
                   Di iframe tidak ada #preview, jadi harus dibatalkan. */
                @media print {
                    html, body { display: block !important; }
                    body * { visibility: visible !important; }
                }
            </style></head><body>${sheetsHtml}</body></html>`);
        doc.close();

        const fit = () => {
            doc.querySelectorAll('.item-line-container').forEach(container => {
                const t = container.querySelector('.item-line-text');
                if(!t) return;
                t.style.transform = 'scaleX(1)';
                if(t.scrollWidth > container.clientWidth) t.style.transform = `scaleX(${container.clientWidth / t.scrollWidth})`;
            });
            doc.querySelectorAll('.lbl-text-from-line').forEach(line => {
                line.style.transform = 'scaleX(1)';
                const pw = line.parentElement.clientWidth;
                if(line.scrollWidth > pw) line.style.transform = `scaleX(${(pw - 2) / line.scrollWidth})`;
            });
        };

        let printed = false;
        const runPrint = () => {
            if(printed) return;
            printed = true;
            fit();
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        };

        // tunggu styles.css selesai dimuat, baru ukur teks dan cetak
        const linkEl = doc.querySelector('link[rel="stylesheet"]');
        if(linkEl){
            linkEl.onload = () => setTimeout(runPrint, 200);
            linkEl.onerror = () => setTimeout(runPrint, 200);
        }
        setTimeout(runPrint, 3000); // cadangan bila CSS/font lambat dimuat
    }

    /* MODAL & PDF EXPORT AUTOMATION */
    function openSavePdfModal(){
        if(cartonData.length === 0){
            alert("Tidak ada label untuk disimpan!");
            return;
        }
        document.getElementById('modalTotalPdfCount').textContent = cartonData.length;
        document.getElementById('pdfModal').classList.add('active');
    }

    function closeSavePdfModal(){
        document.getElementById('pdfModal').classList.remove('active');
    }

    function togglePdfCustomInput(){
        const isCustom = document.querySelector('input[name="pdfSaveRange"]:checked').value === 'custom';
        document.getElementById('pdfCustomBox').style.display = isCustom ? 'block' : 'none';
    }

    function downloadPdfFile(){
        const saveRangeType = document.querySelector('input[name="pdfSaveRange"]:checked').value;
        const poNumber = getFirstPO() || 'Label';

        const tempContainer = document.createElement('div');
        const allSheets = document.querySelectorAll('#preview .label-sheet');

        let selectedIndices = [];
        if(saveRangeType === 'all'){
            for(let i = 0; i < allSheets.length; i++) selectedIndices.push(i);
        } else {
            const rangeVal = document.getElementById('pdfRangeInput').value;
            selectedIndices = parseTargetCartons(rangeVal, cartonData.length);
            if(selectedIndices.length === 0){
                alert('Format nomor carton tidak valid!');
                return;
            }
        }

        selectedIndices.forEach(index => {
            if(allSheets[index]){
                const clone = allSheets[index].cloneNode(true);
                clone.style.margin = '0 auto';
                clone.style.boxShadow = 'none';
                tempContainer.appendChild(clone);
            }
        });

        const opt = {
            margin:       0,
            filename:     `Label_Pengiriman_PO_${poNumber}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: [4, 6], orientation: 'portrait' }
        };

        const btn = document.getElementById('btnDownloadPdf');
        btn.disabled = true;
        btn.textContent = "⏳ Memproses...";

        html2pdf().set(opt).from(tempContainer).save().then(() => {
            btn.disabled = false;
            btn.textContent = "📥 Download PDF";
            closeSavePdfModal();
        }).catch(err => {
            console.error(err);
            btn.disabled = false;
            btn.textContent = "📥 Download PDF";
            alert("Gagal mengunduh PDF!");
        });
    }

    // Initialize Label Generator
    renderCartonTable();
    generateLabels();
    setTimeout(fitPreviewZoom, 100);
