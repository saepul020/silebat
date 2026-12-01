document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-gallery-upload]').forEach(initGalleryUpload);
});

function initGalleryUpload(control) {
    const input = control.querySelector('[data-gallery-input]');
    const removeInputs = Array.from(control.querySelectorAll('[data-gallery-remove]'));
    const preview = control.querySelector('[data-gallery-new]');
    const empty = control.querySelector('[data-gallery-empty]');
    const trigger = control.querySelector('[data-gallery-trigger]');
    const status = control.querySelector('[data-gallery-status]');
    const error = control.querySelector('[data-gallery-error]');
    const form = control.closest('form');
    const maxFiles = Number(control.getAttribute('data-gallery-max') || 5);
    const maxSize = Number(input?.dataset.inlineFileMaxSize || 7 * 1024 * 1024);
    const allowed = (input?.dataset.inlineFileExtensions || 'jpg,jpeg,png').split(',');
    const camera = control.querySelector('[data-gallery-camera]');
    const previewEndpoint = control.dataset.galleryPreview;
    let selectedFiles = [];
    let previewUrls = [];

    if (!input || !preview || !empty || !trigger || !status || !error || !form) {
        return;
    }

    function activeExistingCount() {
        return removeInputs.filter(function (item) { return !item.checked; }).length;
    }

    function clearPreviewUrls() {
        previewUrls.forEach(URL.revokeObjectURL);
        previewUrls = [];
    }

    function showError(message) {
        error.textContent = '*' + message;
        error.hidden = false;
        control.classList.add('has-error');
    }

    function clearError() {
        error.textContent = '';
        error.hidden = true;
        control.classList.remove('has-error');
    }

    function selectedCount() {
        return activeExistingCount() + selectedFiles.length;
    }

    function syncInput() {
        const transfer = new DataTransfer();
        selectedFiles.forEach(function (file) {
            transfer.items.add(file);
        });
        input.files = transfer.files;
    }

    function updateState() {
        const count = selectedCount();
        const isFull = count >= maxFiles;
        status.textContent = count + '/' + maxFiles + ' foto dipilih' + (isFull ? ' \u00b7 Batas maksimal tercapai' : ' \u00b7 Tambah foto lagi');
        control.classList.toggle('is-full', isFull);
        trigger.classList.toggle('is-full', isFull);
        trigger.setAttribute('aria-disabled', String(isFull));
        input.setAttribute('aria-disabled', String(isFull));
        input.tabIndex = isFull ? -1 : 0;
        if (trigger.tagName === 'BUTTON') trigger.disabled = isFull || input.disabled;
        empty.hidden = count > 0;
    }

    function validateFiles(files) {
        if (activeExistingCount() + selectedFiles.length + files.length > maxFiles) {
            return 'Total foto maksimal ' + maxFiles + '. Hapus foto lama atau kurangi foto baru.';
        }
        for (const file of files) {
            const extension = String(file.name || '').split('.').pop().toLowerCase();
            if (!allowed.includes(extension)) {
                return input.dataset.inlineFileError || 'Format foto tidak didukung.';
            }
            if (file.size > maxSize) {
                return input.dataset.inlineFileMaxSizeError || 'Ukuran setiap foto maksimal 7 MB.';
            }
        }
        return '';
    }

    function renderSelection() {
        clearPreviewUrls();
        preview.replaceChildren();
        selectedFiles.forEach(function (file, index) {
            const url = URL.createObjectURL(file);
            const item = document.createElement('div');
            const image = document.createElement('img');
            const remove = document.createElement('button');
            const label = document.createElement('span');
            previewUrls.push(url);
            item.className = 'landing-gallery-thumb';
            image.src = url;
            if (previewEndpoint) {
                image.addEventListener('error', async function () {
                    try {
                        const data = new FormData();
                        data.append('dokumen', file);
                        data.append('csrfmiddlewaretoken', form.querySelector('[name="csrfmiddlewaretoken"]').value);
                        const response = await fetch(previewEndpoint, { method: 'POST', body: data, credentials: 'same-origin' });
                        if (!response.ok) throw new Error('Preview foto tidak tersedia.');
                        const blob = await response.blob();
                        if (!item.isConnected) return;
                        const converted = URL.createObjectURL(blob);
                        previewUrls.push(converted);
                        image.src = converted;
                    } catch (error) {
                        image.alt = 'Preview tidak tersedia: ' + file.name;
                    }
                }, { once: true });
            }
            image.alt = 'Preview foto baru ' + (index + 1);
            remove.type = 'button';
            remove.className = 'landing-gallery-remove';
            remove.setAttribute('aria-label', 'Hapus ' + file.name);
            remove.title = 'Hapus foto';
            remove.innerHTML = '<i class="bi bi-x-lg"></i>';
            remove.addEventListener('click', function () {
                selectedFiles.splice(index, 1);
                syncInput();
                input.dispatchEvent(new Event('input', { bubbles: true }));
                clearError();
                renderSelection();
            });
            label.className = 'landing-gallery-name';
            label.textContent = file.name;
            item.append(image, remove, label);
            preview.appendChild(item);
        });
        updateState();
    }

    function addSelection(source = input) {
        const files = Array.from(source.files || []);
        const message = validateFiles(files);
        if (message) {
            syncInput();
            showError(message);
            return;
        }
        selectedFiles.push(...files);
        syncInput();
        clearError();
        renderSelection();
        if (source !== input) input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    input.addEventListener('change', () => addSelection());
    camera?.addEventListener('change', function () {
        addSelection(camera);
        camera.value = '';
    });
    input.addEventListener('click', function (event) {
        if (selectedCount() >= maxFiles) {
            event.preventDefault();
        }
    });
    removeInputs.forEach(function (checkbox) {
        checkbox.addEventListener('change', function () {
            clearError();
            updateState();
        });
    });
    form.addEventListener('submit', function (event) {
        const message = validateFiles([]) || (control.dataset.galleryRequired === 'true' && !selectedCount()
            ? 'Dokumentasi Kegiatan wajib diunggah.' : '');
        if (message) {
            event.preventDefault();
            showError(message);
            control.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    });
    form.addEventListener('reset', function () {
        setTimeout(function () {
            selectedFiles = [];
            syncInput();
            clearError();
            renderSelection();
        }, 0);
    });
    new MutationObserver(updateState).observe(input, { attributes: true, attributeFilter: ['disabled'] });
    renderSelection();
}

