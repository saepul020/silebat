/* ========================================
   LANDING MANAGEMENT JS - SILEBAT
   Validasi realtime form konten peralatan landing page.
======================================== */
document.addEventListener('DOMContentLoaded', function () {
    initTvChoices();
    initTvPhotos();
    initTvAddSlide();
    initLandingEquipmentOrderValidation();
    initLandingSpecInput();
});

function initTvPhotos() {
    document.querySelectorAll('[data-tv-photo]').forEach(function (slot) {
        const input = slot.querySelector('[data-tv-photo-input]');
        const image = slot.querySelector('[data-tv-photo-preview]');
        const empty = slot.querySelector('[data-tv-photo-empty]');
        const clear = slot.querySelector('[data-tv-photo-clear]');
        const remove = slot.querySelector('[data-tv-photo-remove]');
        const name = slot.querySelector('[data-tv-photo-name]');
        const original = image.getAttribute('src') || '';
        let previewUrl = '';
        function render() {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            previewUrl = input.files?.[0] ? URL.createObjectURL(input.files[0]) : '';
            const removed = clear.value === 'True';
            const src = removed ? '' : previewUrl || original;
            image.hidden = !src;
            empty.hidden = Boolean(src);
            empty.textContent = removed ? 'Gambar akan dihapus saat disimpan.' : 'Belum ada gambar';
            remove.hidden = !src;
            if (name) {
                const fileName = input.files?.[0]?.name || '';
                name.textContent = fileName || (src ? 'Ganti gambar' : 'Pilih gambar');
                name.title = fileName;
            }
            if (src) image.src = src;
            else image.removeAttribute('src');
        }
        input.addEventListener('change', function () {
            if (input.files?.length) clear.value = 'False';
            render();
        });
        remove.addEventListener('click', function () {
            input.value = '';
            clear.value = original ? 'True' : 'False';
            clear.dispatchEvent(new Event('change', { bubbles: true }));
            render();
        });
        render();
    });
}

function initTvAddSlide() {
    const form = document.querySelector('[data-tv-add-form]');
    const modal = document.getElementById('tvAddModal');
    if (!form || !modal) return;
    const add = form.querySelector('button[type="submit"]');
    const confirm = modal.querySelector('[data-tv-add-confirm]');
    const back = modal.querySelector('[data-tv-add-back]');
    const message = modal.querySelector('#tvAddMessage');
    const forms = Array.from(document.querySelectorAll('.tv-photo-panel__form'));
    let confirmed = false;
    let pending = null;

    function changedForm() {
        return forms.find(item => Array.from(item.querySelectorAll('[data-tv-photo-input]')).some(input => input.files?.length)
            || Array.from(item.querySelectorAll('[data-tv-photo-clear]')).some(input => input.value === 'True'));
    }

    function open() {
        pending = changedForm();
        message.textContent = pending
            ? 'Ada perubahan gambar yang belum disimpan. Klik Simpan Slide pada slide tersebut terlebih dahulu sebelum menambahkan slide baru.'
            : 'Pastikan perubahan pada slide sebelumnya sudah disimpan sebelum menambahkan slide baru.';
        confirm.disabled = Boolean(pending);
        back.textContent = pending ? 'Kembali ke Slide' : 'Batal';
        modal.classList.add('show');
        document.body.classList.add('is-scroll-locked');
        back.focus();
    }

    function close() {
        modal.classList.remove('show');
        document.body.classList.remove('is-scroll-locked');
        if (pending) {
            pending.closest('.tv-photo-panel').scrollIntoView({ block: 'center' });
            pending.querySelector('.tv-photo-panel__actions button').focus({ preventScroll: true });
        } else {
            add.focus();
        }
    }

    form.addEventListener('submit', event => {
        if (confirmed && !changedForm()) return;
        event.preventDefault();
        open();
    });
    confirm.addEventListener('click', () => {
        if (changedForm()) {
            open();
            return;
        }
        close();
        // The page has no pending file changes; clear stale global navigation drafts.
        forms.forEach(item => item.dispatchEvent(new CustomEvent('unsaved:reset')));
        confirmed = true;
        form.requestSubmit(add);
        confirmed = false;
    });
    modal.querySelectorAll('[data-tv-add-close]').forEach(button => button.addEventListener('click', close));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && modal.classList.contains('show')) close();
    });
}

function initTvChoices() {
    const form = document.querySelector('[data-tv-config]');
    const selects = Array.from(form?.querySelectorAll('select') || []);
    if (!selects.length) {
        return;
    }

    const options = Array.from(selects[0].options, option => option.cloneNode(true));

    function syncChoices() {
        const selected = new Set(selects.map(select => select.value).filter(Boolean));
        selects.forEach(function (select) {
            const value = select.value;
            select.replaceChildren(...options
                .filter(option => !option.value || option.value === value || !selected.has(option.value))
                .map(option => option.cloneNode(true)));
            select.value = value;
            select.classList.toggle('is-placeholder-state', !value);
            const title = form.elements.namedItem(select.name.replace(/^alat_/, 'judul_'));
            if (title) {
                title.required = Boolean(value);
            }
        });
    }

    form.addEventListener('change', function (event) {
        if (selects.includes(event.target)) {
            syncChoices();
        }
    });
    syncChoices();
}

function initLandingSpecInput() {
    const control = document.querySelector('[data-landing-spec]');
    if (!control) {
        return;
    }

    const list = control.querySelector('[data-spec-list]');
    const addButton = control.querySelector('[data-spec-add]');
    const fieldName = control.getAttribute('data-spec-field') || 'spesifikasi_alat';
    const maxLength = Number(control.getAttribute('data-spec-max') || 180);
    const minRows = Number(control.getAttribute('data-spec-min') || 1);
    const label = control.querySelector('label');
    const labelId = label ? label.id : '';

    if (!list || !addButton) {
        return;
    }

    function rows() {
        return Array.from(list.querySelectorAll('[data-spec-row]'));
    }

    function updateRemoveState() {
        const rowList = rows();
        rowList.forEach(function (row) {
            const removeButton = row.querySelector('[data-spec-remove]');
            if (removeButton) {
                removeButton.disabled = rowList.length <= minRows;
            }
        });
    }

    function renumberRows() {
        rows().forEach(function (row, index) {
            const input = row.querySelector('[data-spec-input]');
            if (input) {
                input.placeholder = 'Spesifikasi ' + (index + 1);
            }
        });
    }

    function createRow() {
        const row = document.createElement('div');
        const input = document.createElement('input');
        const removeButton = document.createElement('button');
        const icon = document.createElement('i');

        row.className = 'landing-spec__row';
        row.setAttribute('data-spec-row', 'true');

        input.type = 'text';
        input.name = fieldName;
        input.className = 'form-control';
        input.maxLength = maxLength;
        input.autocomplete = 'off';
        input.setAttribute('data-spec-input', 'true');
        if (labelId) {
            input.setAttribute('aria-labelledby', labelId);
        }

        removeButton.type = 'button';
        removeButton.className = 'landing-spec__remove';
        removeButton.title = 'Hapus spesifikasi';
        removeButton.setAttribute('aria-label', 'Hapus spesifikasi');
        removeButton.setAttribute('data-spec-remove', 'true');

        icon.className = 'bi bi-trash';
        icon.setAttribute('aria-hidden', 'true');
        removeButton.appendChild(icon);
        row.append(input, removeButton);
        return row;
    }

    addButton.addEventListener('click', function () {
        const row = createRow();
        list.appendChild(row);
        renumberRows();
        updateRemoveState();
        row.querySelector('[data-spec-input]')?.focus();
    });

    list.addEventListener('click', function (event) {
        const removeButton = event.target.closest('[data-spec-remove]');
        if (!removeButton || removeButton.disabled) {
            return;
        }
        removeButton.closest('[data-spec-row]')?.remove();
        renumberRows();
        updateRemoveState();
    });

    updateRemoveState();
}

function initLandingEquipmentOrderValidation() {
    const form = document.querySelector('[data-landing-equipment-form="true"]');
    if (!form) {
        return;
    }

    const orderInput = form.querySelector('#id_urutan');
    const checkUrl = String(form.getAttribute('data-order-check-url') || '').trim();
    const currentId = String(form.getAttribute('data-current-id') || '').trim();
    const duplicateMessage = 'Urutan tampil sudah digunakan oleh konten lain.';
    let validationTimer = null;
    let lastRequestId = 0;
    let hasDuplicateOrder = false;

    if (!orderInput || !checkUrl) {
        return;
    }

    function getGroup() {
        return orderInput.closest('[data-landing-order-group]') || orderInput.closest('.form-group');
    }

    function normalizeMessage(message) {
        return String(message || '').replace(/^\*/, '').trim();
    }

    function removeDuplicateMessages(group) {
        if (!group) {
            return;
        }

        group.querySelectorAll('.input-error-text').forEach(function (node) {
            const message = normalizeMessage(node.textContent);
            if (node.hasAttribute('data-landing-order-error') || message === duplicateMessage) {
                node.hidden = node.hasAttribute('data-landing-order-error');
                node.textContent = '';
                if (!node.hasAttribute('data-landing-order-error')) {
                    node.remove();
                }
            }
        });

        const hasVisibleError = Array.from(group.querySelectorAll('.input-error-text')).some(function (node) {
            return !node.hidden && normalizeMessage(node.textContent);
        });
        group.classList.toggle('has-error', hasVisibleError);
    }

    function showDuplicateMessage(message) {
        const group = getGroup();
        if (!group) {
            return;
        }

        let errorNode = group.querySelector('[data-landing-order-error]');
        if (!errorNode) {
            errorNode = document.createElement('p');
            errorNode.className = 'input-error-text';
            errorNode.setAttribute('data-landing-order-error', 'true');
            orderInput.insertAdjacentElement('afterend', errorNode);
        }

        group.querySelectorAll('.input-error-text').forEach(function (node) {
            if (node !== errorNode && normalizeMessage(node.textContent) === duplicateMessage) {
                node.remove();
            }
        });

        errorNode.hidden = false;
        errorNode.textContent = '*' + normalizeMessage(message || duplicateMessage);
        group.classList.add('has-error');
    }

    function clearDuplicateState() {
        hasDuplicateOrder = false;
        removeDuplicateMessages(getGroup());
    }

    function buildCheckUrl(value) {
        const url = new URL(checkUrl, window.location.origin);
        url.searchParams.set('urutan', value);
        if (currentId) {
            url.searchParams.set('exclude_pk', currentId);
        }
        return url.toString();
    }

    async function validateOrderValue() {
        const value = String(orderInput.value || '').trim();
        const requestId = ++lastRequestId;

        if (!value || Number(value) < 1) {
            clearDuplicateState();
            return true;
        }

        try {
            const response = await fetch(buildCheckUrl(value), {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
            });
            if (!response.ok) {
                return !hasDuplicateOrder;
            }

            const payload = await response.json();
            if (requestId !== lastRequestId) {
                return !hasDuplicateOrder;
            }

            hasDuplicateOrder = Boolean(payload.is_used);
            if (hasDuplicateOrder) {
                showDuplicateMessage(payload.message || duplicateMessage);
                return false;
            }

            clearDuplicateState();
            return true;
        } catch (error) {
            console.error('Gagal mengecek urutan tampil.', error);
            return !hasDuplicateOrder;
        }
    }

    function scheduleValidation() {
        window.clearTimeout(validationTimer);
        validationTimer = window.setTimeout(validateOrderValue, 320);
    }

    orderInput.addEventListener('input', scheduleValidation);
    orderInput.addEventListener('change', validateOrderValue);
    orderInput.addEventListener('blur', validateOrderValue);

    form.addEventListener('submit', function (event) {
        if (hasDuplicateOrder) {
            event.preventDefault();
            showDuplicateMessage(duplicateMessage);
            orderInput.focus();
        }
    });
}
