/* ═══════════════════════════════════════════════════════════
   PROFORMA INVOICE BUILDER — APPLICATION LOGIC
   ═══════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ─── State ───
  let lineItemCount = 0;

  // ─── DOM refs ───
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const lineItemsContainer = $('#lineItemsContainer');
  const previewPanel = $('#previewPanel');
  const previewContent = $('#previewContent');
  const validationBanner = $('#validationBanner');
  const validationErrors = $('#validationErrors');
  const toast = $('#toast');

  // ─── Init ───
  function init() {
    // Set default date
    const today = new Date().toISOString().split('T')[0];
    const dateInput = $('#invoiceDate');
    if (dateInput) dateInput.value = today;

    // Add first line item
    addLineItem();

    // Event listeners
    const btnAdd = $('#addLineItem');
    if (btnAdd) btnAdd.addEventListener('click', addLineItem);

    const btnVal = $('#btnValidate');
    if (btnVal) btnVal.addEventListener('click', handleValidate);

    const btnPrev = $('#btnPreview');
    if (btnPrev) btnPrev.addEventListener('click', handlePreview);

    const btnDown = $('#btnDownload');
    if (btnDown) btnDown.addEventListener('click', handleDownload);

    const btnNewInvoice = $('#btnNewInvoice');
    if (btnNewInvoice) btnNewInvoice.addEventListener('click', handleNewInvoice);

    const btnClose = $('#closePreview');
    if (btnClose) btnClose.addEventListener('click', () => previewPanel.classList.remove('visible'));

    // Section toggles
    $$('.section-header[data-toggle]').forEach(header => {
      header.addEventListener('click', () => {
        const body = header.nextElementSibling;
        header.classList.toggle('collapsed');
        body.classList.toggle('collapsed');
      });
    });

    // Check for jsPDF
    if (!window.jspdf) {
      console.warn('jsPDF library not found. PDF generation will fallback to HTML download.');
      showToast('Note: PDF library loading... (check internet connection)', 'warning');
    }
  }

  // ─── Line Items ───
  function addLineItem() {
    lineItemCount++;
    const n = lineItemCount;

    const div = document.createElement('div');
    div.className = 'line-item';
    div.dataset.item = n;
    div.innerHTML = `
      <div class="line-item-header">
        <span class="line-item-number">Item #${n}</span>
        <button type="button" class="btn-remove-item" title="Remove item" onclick="window.__removeLineItem(this)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      </div>
      <div class="line-item-fields">
        <div class="field">
          <label>Description <span class="req">*</span></label>
          <input type="text" class="li-desc" placeholder="Cotton T-shirts, men's">
        </div>
        <div class="field">
          <label>HS Code <span class="req">*</span></label>
          <input type="text" class="li-hs" placeholder="6109100010" maxlength="10">
        </div>
        <div class="field">
          <label>Qty <span class="req">*</span></label>
          <input type="number" class="li-qty" min="1" placeholder="100" oninput="window.__calcLineTotal(this)">
        </div>
        <div class="field">
          <label>Unit</label>
          <select class="li-unit">
            <option value="pcs">pcs</option>
            <option value="kg">kg</option>
            <option value="sets">sets</option>
            <option value="m">m</option>
            <option value="l">l</option>
            <option value="pairs">pairs</option>
            <option value="boxes">boxes</option>
          </select>
        </div>
        <div class="field">
          <label>Unit Value <span class="req">*</span></label>
          <input type="number" class="li-unitval" step="0.01" min="0" placeholder="5.50" oninput="window.__calcLineTotal(this)">
        </div>
        <div class="field">
          <label>Total Value</label>
          <input type="text" class="li-total total-value-display" readonly placeholder="0.00">
        </div>
        <div class="field">
          <label>Origin</label>
          <input type="text" class="li-origin" placeholder="Same as shipment">
        </div>
      </div>
    `;

    if (lineItemsContainer) lineItemsContainer.appendChild(div);
  }

  window.__removeLineItem = function (btn) {
    const item = btn.closest('.line-item');
    if ($$('.line-item').length <= 1) {
      showToast('At least one line item is required.', 'error');
      return;
    }
    item.style.animation = 'fadeIn 0.2s ease reverse';
    setTimeout(() => {
      item.remove();
      renumberItems();
    }, 180);
  };

  window.__calcLineTotal = function (input) {
    const row = input.closest('.line-item');
    const qty = parseFloat(row.querySelector('.li-qty').value) || 0;
    const unitVal = parseFloat(row.querySelector('.li-unitval').value) || 0;
    row.querySelector('.li-total').value = (qty * unitVal).toFixed(2);
  };

  function renumberItems() {
    $$('.line-item').forEach((item, i) => {
      item.querySelector('.line-item-number').textContent = `Item #${i + 1}`;
    });
  }

  // ─── Collect Form Data ───
  function collectData() {
    const items = [];
    $$('.line-item').forEach(row => {
      items.push({
        description: row.querySelector('.li-desc').value.trim(),
        hsCode: row.querySelector('.li-hs').value.trim(),
        qty: parseFloat(row.querySelector('.li-qty').value) || 0,
        unit: row.querySelector('.li-unit').value,
        unitValue: parseFloat(row.querySelector('.li-unitval').value) || 0,
        totalValue: parseFloat(row.querySelector('.li-total').value) || 0,
        origin: row.querySelector('.li-origin').value.trim(),
      });
    });

    // Auto-generate invoice number if blank
    let invoiceNumber = $('#invoiceNumber').value.trim();
    if (!invoiceNumber) {
      const d = new Date();
      const rand = Math.floor(1000 + Math.random() * 9000);
      invoiceNumber = `PI-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${rand}`;
      $('#invoiceNumber').value = invoiceNumber;
    }

    // Auto-set date if blank
    let invoiceDate = $('#invoiceDate').value;
    if (!invoiceDate) {
      invoiceDate = new Date().toISOString().split('T')[0];
      $('#invoiceDate').value = invoiceDate;
    }

    return {
      exporter: {
        company: $('#expCompany').value.trim(),
        street: $('#expStreet').value.trim(),
        postal: $('#expPostal').value.trim(),
        city: $('#expCity').value.trim(),
        country: $('#expCountry').value.trim(),
        eori: $('#expEORI').value.trim(),
        email: $('#expEmail').value.trim(),
        phone: $('#expPhone').value.trim(),
      },
      importer: {
        company: $('#impCompany').value.trim(),
        street: $('#impStreet').value.trim(),
        postal: $('#impPostal').value.trim(),
        city: $('#impCity').value.trim(),
        country: $('#impCountry').value.trim(),
        eori: $('#impEORI').value.trim(),
        email: $('#impEmail').value.trim(),
        phone: $('#impPhone').value.trim(),
      },
      shipment: {
        invoiceNumber,
        invoiceDate,
        currency: $('#currency').value,
        incoterm: $('#incoterm').value,
        originCountry: $('#originCountry').value.trim(),
        exportReason: $('#exportReason').value,
        grossWeight: parseFloat($('#grossWeight').value) || 0,
        netWeight: parseFloat($('#netWeight').value) || 0,
        totalPackages: parseInt($('#totalPackages').value) || 0,
        transportMode: $('#transportMode').value,
      },
      items,
    };
  }

  // ─── Validation ───
  function validate(data) {
    const errors = [];

    // Clear all error styling
    $$('.error').forEach(el => el.classList.remove('error'));

    // Exporter mandatory
    if (!data.exporter.company) { errors.push('Exporter: Company name is required'); markError('#expCompany'); }
    if (!data.exporter.street) { errors.push('Exporter: Street address is required'); markError('#expStreet'); }
    if (!data.exporter.postal) { errors.push('Exporter: Postal code is required'); markError('#expPostal'); }
    if (!data.exporter.city) { errors.push('Exporter: City is required'); markError('#expCity'); }
    if (!data.exporter.country) { errors.push('Exporter: Country is required'); markError('#expCountry'); }

    // Importer mandatory
    if (!data.importer.company) { errors.push('Importer: Company/name is required'); markError('#impCompany'); }
    if (!data.importer.street) { errors.push('Importer: Street address is required'); markError('#impStreet'); }
    if (!data.importer.postal) { errors.push('Importer: Postal code is required'); markError('#impPostal'); }
    if (!data.importer.city) { errors.push('Importer: City is required'); markError('#impCity'); }
    if (!data.importer.country) { errors.push('Importer: Country is required'); markError('#impCountry'); }

    // Shipment mandatory
    if (!data.shipment.incoterm) { errors.push('Shipment: Incoterm is required'); markError('#incoterm'); }
    if (!data.shipment.originCountry) { errors.push('Shipment: Country of origin is required'); markError('#originCountry'); }
    if (!data.shipment.exportReason) { errors.push('Shipment: Reason for export is required'); markError('#exportReason'); }
    if (!data.shipment.transportMode) { errors.push('Shipment: Transport mode is required'); markError('#transportMode'); }

    if (data.shipment.grossWeight <= 0) { errors.push('Shipment: Gross weight must be > 0'); markError('#grossWeight'); }
    if (data.shipment.netWeight <= 0) { errors.push('Shipment: Net weight must be > 0'); markError('#netWeight'); }
    if (data.shipment.netWeight > data.shipment.grossWeight) { errors.push('Shipment: Net weight cannot exceed gross weight'); markError('#netWeight'); }
    if (data.shipment.totalPackages <= 0) { errors.push('Shipment: Total packages must be ≥ 1'); markError('#totalPackages'); }

    // Line items
    data.items.forEach((item, i) => {
      const n = i + 1;
      if (!item.description) errors.push(`Item #${n}: Description is required`);
      if (!item.hsCode) errors.push(`Item #${n}: HS code is required`);
      else if (item.hsCode.replace(/\D/g, '').length < 6) errors.push(`Item #${n}: HS code should be at least 6 digits`);
      if (item.qty <= 0) errors.push(`Item #${n}: Quantity must be > 0`);
      if (item.unitValue <= 0) errors.push(`Item #${n}: Unit value must be > 0`);
    });

    // Total value cross-check
    const computedTotal = data.items.reduce((sum, it) => sum + it.totalValue, 0);
    const lineCalcTotal = data.items.reduce((sum, it) => sum + (it.qty * it.unitValue), 0);
    if (Math.abs(computedTotal - lineCalcTotal) > 0.02) {
      errors.push('Total value does not match sum of (qty × unit value) for line items');
    }

    return errors;
  }

  function markError(selector) {
    const el = $(selector);
    if (el) el.classList.add('error');
  }

  function showValidationErrors(errors) {
    if (errors.length === 0) {
      if (validationBanner) validationBanner.classList.add('hidden');
      return;
    }
    if (validationBanner && validationErrors) {
      validationBanner.classList.remove('hidden', 'success');
      validationErrors.innerHTML = errors.map(e => `<li>${e}</li>`).join('');
      validationBanner.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function showValidationSuccess() {
    if (validationBanner && validationErrors) {
      validationBanner.classList.remove('hidden');
      validationBanner.classList.add('success');
      validationErrors.innerHTML = '<li>All fields are valid. Ready to generate PDF.</li>';
      validationBanner.querySelector('.banner-header span').textContent = 'Validation passed!';
    }
  }

  // ─── Handlers ───
  function handleValidate() {
    try {
      const data = collectData();
      const errors = validate(data);
      if (errors.length > 0) {
        showValidationErrors(errors);
        showToast(`${errors.length} validation error(s) found`, 'error');
      } else {
        showValidationSuccess();
        showToast('All fields are valid ✓', 'success');
      }
    } catch (err) {
      console.error(err);
      showToast('Validation error: ' + err.message, 'error');
    }
  }

  function handlePreview() {
    try {
      const data = collectData();
      const errors = validate(data);
      if (errors.length > 0) {
        showValidationErrors(errors);
        showToast('Fix errors before previewing', 'error');
        return;
      }
      showValidationSuccess();
      renderPreview(data);
      if (previewPanel) previewPanel.classList.add('visible');
    } catch (err) {
      console.error(err);
      showToast('Preview error: ' + err.message, 'error');
    }
  }

  function handleNewInvoice() {
    // Clear all non-line-item fields
    $$('input, select, textarea').forEach((el) => {
      if (el.closest('.line-item')) return;

      if (el.tagName === 'SELECT') {
        if (el.id === 'currency') {
          el.value = 'EUR';
        } else {
          el.selectedIndex = 0;
        }
        return;
      }

      if (el.type === 'date') {
        el.value = new Date().toISOString().split('T')[0];
        return;
      }

      el.value = '';
    });

    // Reset line items
    if (lineItemsContainer) {
      lineItemsContainer.innerHTML = '';
      lineItemCount = 0;
      addLineItem();
    }

    // Reset validation UI
    $$('.error').forEach((el) => el.classList.remove('error'));
    if (validationBanner) {
      validationBanner.classList.add('hidden');
      validationBanner.classList.remove('success');
      const bannerLabel = validationBanner.querySelector('.banner-header span');
      if (bannerLabel) bannerLabel.textContent = 'Please fix the following errors:';
    }
    if (validationErrors) validationErrors.innerHTML = '';

    // Reset preview panel
    if (previewPanel) previewPanel.classList.remove('visible');
    if (previewContent) {
      previewContent.innerHTML = `
        <div class="preview-placeholder">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
          </svg>
          <p>Fill in the form and click <strong>Preview</strong> to see your invoice.</p>
        </div>
      `;
    }

    showToast('New invoice ready to fill in', 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDownload() {
    try {
      const data = collectData();
      const errors = validate(data);
      if (errors.length > 0) {
        showValidationErrors(errors);
        showToast('Fix errors before downloading', 'error');
        return;
      }
      showValidationSuccess();

      // Clean filename
      const dateClean = data.shipment.invoiceDate.replace(/-/g, '');
      const rawNum = data.shipment.invoiceNumber;
      const safeNum = rawNum ? rawNum.replace(/[^a-z0-9-_]/gi, '_') : 'invoice';
      const baseFileName = `Proforma_Invoice_${safeNum}_${dateClean}`;

      // Ensure jsPDF is available (try loading from fallback CDNs)
      const pdfReady = await ensureJsPdfLoaded();
      if (!pdfReady) {
        downloadHtmlFallback(data, `${baseFileName}.html`);
        showToast('PDF unavailable. Downloaded HTML instead.', 'warning');
        return;
      }

      // Generate PDF
      generatePDF(data, `${baseFileName}.pdf`);
      showToast('PDF downloaded successfully ✓', 'success');
    } catch (err) {
      console.error('Download error:', err);
      showToast('Download failed: ' + err.message, 'error');
      alert('Download Error: ' + err.message); // Fallback alert
    }
  }

  // ─── Toast ───
  function showToast(msg, type) {
    if (!toast) return;
    toast.textContent = msg;
    toast.className = `toast ${type || ''}`;
    // Clear previous timeout
    if (toast._timeout) clearTimeout(toast._timeout);

    // Remove hidden class to show
    toast.classList.remove('hidden');

    // Auto-hide
    toast._timeout = setTimeout(() => {
      toast.classList.add('hidden');
    }, 4000);
  }

  // ─── Format Helpers ───
  function formatDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function getSpecialNote(reason) {
    switch (reason) {
      case 'Gift':
        return 'Value declared for customs purposes only. No commercial transaction involved.';
      case 'Sample':
        return 'Samples supplied free of charge. Value declared for customs purposes only.';
      case 'Repair':
        return 'Goods temporarily exported for repair. No transfer of ownership.';
      default:
        return '';
    }
  }

  // ─── Preview ───
  function renderPreview(data) {
    if (!previewContent) return;
    const subtotal = data.items.reduce((s, i) => s + i.totalValue, 0);
    const specialNote = getSpecialNote(data.shipment.exportReason);

    previewContent.innerHTML = `
      <div class="invoice-preview">
        <div class="inv-header">
          <div>
            <div class="inv-title">Proforma Invoice</div>
          </div>
          <div class="inv-meta">
            <p><strong>Invoice #:</strong> ${escHtml(data.shipment.invoiceNumber)}</p>
            <p><strong>Date:</strong> ${formatDate(data.shipment.invoiceDate)}</p>
          </div>
        </div>

        <div class="inv-parties">
          <div class="inv-party">
            <h3>Exporter (Sender)</h3>
            <p><strong>${escHtml(data.exporter.company)}</strong></p>
            <p>${escHtml(data.exporter.street)}</p>
            <p>${escHtml(data.exporter.postal)} ${escHtml(data.exporter.city)}</p>
            <p>${escHtml(data.exporter.country)}</p>
            ${data.exporter.eori ? `<p>EORI: ${escHtml(data.exporter.eori)}</p>` : ''}
            ${data.exporter.email ? `<p>${escHtml(data.exporter.email)}</p>` : ''}
            ${data.exporter.phone ? `<p>${escHtml(data.exporter.phone)}</p>` : ''}
          </div>
          <div class="inv-party">
            <h3>Importer (Receiver)</h3>
            <p><strong>${escHtml(data.importer.company)}</strong></p>
            <p>${escHtml(data.importer.street)}</p>
            <p>${escHtml(data.importer.postal)} ${escHtml(data.importer.city)}</p>
            <p>${escHtml(data.importer.country)}</p>
            ${data.importer.eori ? `<p>EORI: ${escHtml(data.importer.eori)}</p>` : ''}
            ${data.importer.email ? `<p>${escHtml(data.importer.email)}</p>` : ''}
            ${data.importer.phone ? `<p>${escHtml(data.importer.phone)}</p>` : ''}
          </div>
        </div>

        <div class="inv-shipment">
          <div class="inv-shipment-item"><label>Incoterm</label><span>${escHtml(data.shipment.incoterm)}</span></div>
          <div class="inv-shipment-item"><label>Transport</label><span>${escHtml(data.shipment.transportMode)}</span></div>
          <div class="inv-shipment-item"><label>Origin</label><span>${escHtml(data.shipment.originCountry)}</span></div>
          <div class="inv-shipment-item"><label>Export Reason</label><span>${escHtml(data.shipment.exportReason)}</span></div>
          <div class="inv-shipment-item"><label>Packages</label><span>${data.shipment.totalPackages}</span></div>
          <div class="inv-shipment-item"><label>Net Weight</label><span>${data.shipment.netWeight} kg</span></div>
          <div class="inv-shipment-item"><label>Gross Weight</label><span>${data.shipment.grossWeight} kg</span></div>
          <div class="inv-shipment-item"><label>Currency</label><span>${escHtml(data.shipment.currency)}</span></div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>HS Code</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>Unit Value</th>
              <th>Total Value</th>
              <th>Origin</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.map(it => `
              <tr>
                <td>${escHtml(it.description)}</td>
                <td>${escHtml(it.hsCode)}</td>
                <td>${it.qty}</td>
                <td>${escHtml(it.unit)}</td>
                <td>${it.unitValue.toFixed(2)}</td>
                <td>${it.totalValue.toFixed(2)}</td>
                <td>${escHtml(it.origin || data.shipment.originCountry)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="inv-totals">
          <p>Subtotal: ${data.shipment.currency} ${subtotal.toFixed(2)}</p>
          <p class="grand-total">Total Invoice Value: ${data.shipment.currency} ${subtotal.toFixed(2)}</p>
        </div>

        <div class="inv-footer">
          ${specialNote ? `<p class="special-note">${specialNote}</p>` : ''}
          <p class="disclaimer">This is a proforma invoice issued for customs purposes only. No commercial value unless otherwise stated.</p>
        </div>

        <div class="inv-signature">
          <div class="inv-sig-block">Authorized Signature</div>
          <div class="inv-sig-block">Company Stamp</div>
        </div>
      </div>
    `;
  }

  function escHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  // ─── PDF Generation ───
  function generatePDF(data, fileName) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('jsPDF library not loaded');
    }

    // Access jsPDF from window correctly for UMD build
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    const pageW = 210;
    const margin = 15;
    const contentW = pageW - margin * 2;
    let y = margin;

    // Colors
    const black = [17, 17, 17];
    const gray = [100, 100, 100];
    const lightGray = [200, 200, 200];
    const bgGray = [245, 245, 245];
    const white = [255, 255, 255];

    // ─── HEADER ───
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(...black);
    doc.text('PROFORMA INVOICE', margin, y + 7);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...gray);
    doc.text(`Invoice #: ${data.shipment.invoiceNumber}`, pageW - margin, y + 2, { align: 'right' });
    doc.text(`Date: ${formatDate(data.shipment.invoiceDate)}`, pageW - margin, y + 7, { align: 'right' });

    y += 12;
    doc.setDrawColor(...black);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageW - margin, y);
    y += 8;

    // ─── PARTIES ───
    const colW = contentW / 2 - 4;

    // Exporter
    drawPartyBlock(doc, 'EXPORTER (SENDER)', data.exporter, margin, y, colW);

    // Importer
    drawPartyBlock(doc, 'IMPORTER (RECEIVER)', data.importer, margin + colW + 8, y, colW);

    y += 42;

    // ─── SHIPMENT DETAILS ───
    doc.setFillColor(...bgGray);
    doc.setDrawColor(...lightGray);
    doc.roundedRect(margin, y, contentW, 24, 1.5, 1.5, 'FD');

    const shipFields = [
      ['Incoterm', data.shipment.incoterm],
      ['Transport', data.shipment.transportMode],
      ['Origin', data.shipment.originCountry],
      ['Export Reason', data.shipment.exportReason],
      ['Packages', String(data.shipment.totalPackages)],
      ['Net Weight', `${data.shipment.netWeight} kg`],
      ['Gross Weight', `${data.shipment.grossWeight} kg`],
      ['Currency', data.shipment.currency],
    ];

    const shipColW = contentW / 4;
    shipFields.forEach((f, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = margin + col * shipColW + 4;
      const fy = y + 5 + row * 11;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(...gray);
      doc.text(f[0].toUpperCase(), x, fy);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...black);
      doc.text(f[1], x, fy + 4);
    });

    y += 30;

    // ─── GOODS TABLE ───
    const cols = [
      { header: 'Description', width: 48 },
      { header: 'HS Code', width: 22 },
      { header: 'Qty', width: 14 },
      { header: 'Unit', width: 14 },
      { header: 'Unit Value', width: 22 },
      { header: 'Total Value', width: 24 },
      { header: 'Origin', width: 36 },
    ];

    // Table header
    doc.setFillColor(...black);
    doc.rect(margin, y, contentW, 7, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...white);

    let cx = margin + 2;
    cols.forEach(col => {
      doc.text(col.header.toUpperCase(), cx, y + 4.5);
      cx += col.width;
    });

    y += 7;

    // Table rows
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...black);

    data.items.forEach((item, idx) => {
      // Check for page overflow
      if (y > 260) {
        doc.addPage();
        y = margin;
      }

      const rowY = y;
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, rowY, contentW, 7, 'F');
      }

      cx = margin + 2;
      const rowData = [
        item.description.length > 30 ? item.description.substring(0, 28) + '…' : item.description,
        item.hsCode,
        String(item.qty),
        item.unit,
        item.unitValue.toFixed(2),
        item.totalValue.toFixed(2),
        item.origin || data.shipment.originCountry,
      ];

      rowData.forEach((val, vi) => {
        doc.text(val, cx, rowY + 4.5);
        cx += cols[vi].width;
      });

      // Row separator
      doc.setDrawColor(...lightGray);
      doc.setLineWidth(0.15);
      doc.line(margin, rowY + 7, pageW - margin, rowY + 7);

      y += 7;
    });

    y += 4;

    // ─── TOTALS ───
    const subtotal = data.items.reduce((s, i) => s + i.totalValue, 0);

    doc.setDrawColor(...black);
    doc.setLineWidth(0.5);
    doc.line(pageW - margin - 60, y, pageW - margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...gray);
    doc.text('Subtotal:', pageW - margin - 60, y);
    doc.setTextColor(...black);
    doc.text(`${data.shipment.currency} ${subtotal.toFixed(2)}`, pageW - margin, y, { align: 'right' });

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Total Invoice Value:', pageW - margin - 60, y);
    doc.text(`${data.shipment.currency} ${subtotal.toFixed(2)}`, pageW - margin, y, { align: 'right' });

    y += 10;

    // ─── FOOTER ───
    // Check for page overflow
    if (y > 250) {
      doc.addPage();
      y = margin;
    }

    doc.setDrawColor(...lightGray);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageW - margin, y);
    y += 5;

    // Special note
    const specialNote = getSpecialNote(data.shipment.exportReason);
    if (specialNote) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(80, 80, 80);
      doc.text(specialNote, margin, y);
      y += 5;
    }

    // Disclaimer
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(...gray);
    doc.text(
      'This is a proforma invoice issued for customs purposes only. No commercial value unless otherwise stated.',
      margin,
      y
    );
    y += 12;

    // Signature blocks
    const sigW = contentW / 2 - 10;

    doc.setDrawColor(...gray);
    doc.setLineWidth(0.3);
    doc.line(margin, y, margin + sigW, y);
    doc.line(margin + sigW + 20, y, pageW - margin, y);

    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...gray);
    doc.text('Authorized Signature', margin, y);
    doc.text('Company Stamp', margin + sigW + 20, y);

    // ─── SAVE ───
    doc.save(fileName || 'proforma_invoice.pdf');
  }

  function drawPartyBlock(doc, title, party, x, y, w) {
    const black = [17, 17, 17];
    const gray = [100, 100, 100];
    const lightGray = [200, 200, 200];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...gray);
    doc.text(title, x, y);

    doc.setDrawColor(...lightGray);
    doc.setLineWidth(0.2);
    doc.line(x, y + 1.5, x + w, y + 1.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...black);
    doc.text(party.company, x, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    let py = y + 10;
    doc.text(party.street, x, py); py += 3.5;
    doc.text(`${party.postal} ${party.city}`, x, py); py += 3.5;
    doc.text(party.country, x, py); py += 3.5;

    if (party.eori) {
      doc.setFontSize(7);
      doc.setTextColor(...gray);
      doc.text(`EORI: ${party.eori}`, x, py); py += 3.5;
    }
    if (party.email) {
      doc.setFontSize(7);
      doc.setTextColor(...gray);
      doc.text(party.email, x, py); py += 3.5;
    }
    if (party.phone) {
      doc.setFontSize(7);
      doc.setTextColor(...gray);
      doc.text(party.phone, x, py);
    }
  }

  // ─── Helpers ───
  function ensureJsPdfLoaded() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(true);

    const cdnSources = [
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js',
      'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
      'https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js'
    ];

    return cdnSources.reduce((chain, src) => {
      return chain.then(async (ok) => {
        if (ok || (window.jspdf && window.jspdf.jsPDF)) return true;
        const loaded = await loadScript(src, 5000);
        return loaded && !!(window.jspdf && window.jspdf.jsPDF);
      });
    }, Promise.resolve(false));
  }

  function loadScript(src, timeoutMs) {
    return new Promise((resolve) => {
      if (window.jspdf && window.jspdf.jsPDF) {
        resolve(true);
        return;
      }

      const script = document.createElement('script');
      const sep = src.includes('?') ? '&' : '?';
      script.src = `${src}${sep}t=${Date.now()}`;
      script.async = true;

      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };

      const timer = setTimeout(() => finish(false), timeoutMs || 5000);
      script.onload = () => finish(true);
      script.onerror = () => finish(false);
      document.head.appendChild(script);
    });
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadHtmlFallback(data, fileName) {
    const html = generateInvoiceHtml(data);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, fileName || 'proforma_invoice.html');
  }

  function generateInvoiceHtml(data) {
    const rows = data.items.map(it => `
      <tr>
        <td>${escHtml(it.description)}</td>
        <td>${escHtml(it.hsCode)}</td>
        <td>${it.qty}</td>
        <td>${escHtml(it.unit)}</td>
        <td>${it.unitValue.toFixed(2)}</td>
        <td>${it.totalValue.toFixed(2)}</td>
      </tr>
    `).join('');

    const subtotal = data.items.reduce((s, i) => s + i.totalValue, 0);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Proforma Invoice ${escHtml(data.shipment.invoiceNumber)}</title>
  <style>
    body { font-family: sans-serif; padding: 20px; line-height: 1.4; }
    h1 { margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
    .parties { display: flex; gap: 40px; margin-bottom: 30px; }
    .party { flex: 1; }
    .party h3 { border-bottom: 1px solid #ccc; margin-bottom: 5px; font-size: 14px; text-transform: uppercase; color: #666; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
    th { background: #f5f5f5; }
    .totals { text-align: right; font-weight: bold; font-size: 14px; }
  </style>
</head>
<body>
  <h1>Proforma Invoice</h1>
  <p><strong>Ref:</strong> ${escHtml(data.shipment.invoiceNumber)} / <strong>Date:</strong> ${formatDate(data.shipment.invoiceDate)}</p>
  
  <div class="parties">
    <div class="party">
      <h3>Exporter</h3>
      <strong>${escHtml(data.exporter.company)}</strong><br>
      ${escHtml(data.exporter.street)}<br>
      ${escHtml(data.exporter.postal)} ${escHtml(data.exporter.city)}<br>
      ${escHtml(data.exporter.country)}
    </div>
    <div class="party">
      <h3>Importer</h3>
      <strong>${escHtml(data.importer.company)}</strong><br>
      ${escHtml(data.importer.street)}<br>
      ${escHtml(data.importer.postal)} ${escHtml(data.importer.city)}<br>
      ${escHtml(data.importer.country)}
    </div>
  </div>

  <table>
    <thead><tr><th>Desc</th><th>HS Code</th><th>Qty</th><th>Unit</th><th>Unit Val</th><th>Total</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="totals">Total: ${data.shipment.currency} ${subtotal.toFixed(2)}</div>
</body>
</html>`;
  }

  // ─── Boot ───
  document.addEventListener('DOMContentLoaded', init);
})();
