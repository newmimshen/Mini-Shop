(() => {
  'use strict';
  const csrf = document.querySelector('meta[name="admin-csrf"]')?.content || '';
  const $ = (selector) => document.querySelector(selector);
  const money = value => new Intl.NumberFormat('fa-IR').format(Number(value) || 0) + ' تومان';
  const number = value => new Intl.NumberFormat('fa-IR').format(Number(value) || 0);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const state = {products: [], orders: []};
  const modal = $('#product-modal'), form = $('#product-form');
  let toastTimer;
  function toast(message, error = false) {
    const box = $('#admin-toast'); box.textContent = message; box.classList.toggle('is-error', error); box.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), 3000);
  }
  async function request(url, options = {}) {
    const response = await fetch(url, {credentials:'same-origin', ...options, headers:{'Content-Type':'application/json', ...(options.headers || {})}});
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.message || 'ارتباط با سرور با خطا روبه‌رو شد.');
    return data;
  }
  function productRows() {
    const query = $('#product-search').value.trim().toLocaleLowerCase();
    const rows = state.products.filter(p => (p.name + ' ' + p.category).toLocaleLowerCase().includes(query));
    $('#product-count').textContent = number(rows.length) + ' محصول';
    $('#products-table').innerHTML = rows.length ? rows.map(p => `<tr>
      <td><div class="admin-product"><img src="${escapeHtml(p.image)}" alt=""><span><b>${escapeHtml(p.name)}</b><small>#${number(p.id)}</small></span></div></td>
      <td>${escapeHtml(p.category)}</td><td>${money(p.price)}</td>
      <td><span class="status-pill ${Number(p.is_active) ? '' : 'status-off'}">${Number(p.is_active) ? 'فعال' : 'غیرفعال'}</span></td>
      <td>${Number(p.featured) ? '★ بله' : '—'}</td>
      <td><div class="row-actions"><button class="table-action" data-edit="${p.id}">ویرایش</button><button class="table-action danger" data-delete="${p.id}">حذف</button></div></td>
    </tr>`).join('') : '<tr><td colspan="6" class="no-data">محصولی پیدا نشد.</td></tr>';
    $('#stat-products').textContent = number(state.products.filter(p => Number(p.is_active)).length);
  }
  function orderRows() {
    const query = $('#order-search').value.trim().toLocaleLowerCase();
    const rows = state.orders.filter(o => [o.id,o.customer_name,o.phone].join(' ').toLocaleLowerCase().includes(query));
    $('#order-count').textContent = number(rows.length) + ' سفارش';
    const statuses = ['در انتظار بررسی','در حال پردازش','ارسال شده','تحویل شده','لغو شده'];
    $('#orders-table').innerHTML = rows.length ? rows.map(o => {
      const items = (o.items || []).map(i => escapeHtml(i.name) + ' × ' + number(i.qty)).join('، ') || '—';
      return `<tr><td>#${number(o.id)}</td><td>${escapeHtml(o.customer_name)}</td><td dir="ltr">${escapeHtml(o.phone)}</td><td class="order-items" title="${items}">${items}</td><td>${money(o.total)}</td><td><div class="status-editor"><select data-status-id="${o.id}">${statuses.map(s => `<option value="${s}" ${o.status===s?'selected':''}>${s}</option>`).join('')}</select><button class="table-action" data-save-status="${o.id}">ثبت</button></div></td><td>${escapeHtml(o.created_at)}</td></tr>`;
    }).join('') : '<tr><td colspan="7" class="no-data">سفارشی پیدا نشد.</td></tr>';
    $('#stat-orders').textContent = number(state.orders.length);
    $('#stat-sales').textContent = money(state.orders.reduce((sum,o) => sum + Number(o.total || 0), 0));
  }
  async function loadAll() {
    const [products, orders] = await Promise.all([request('api/admin-products.php'), request('api/admin-orders.php')]);
    state.products = products.products || []; state.orders = orders.orders || [];
    productRows(); orderRows();
  }
  function openModal(product = null) {
    form.reset(); form.elements.id.value = product?.id || '';
    $('#modal-title').textContent = product ? 'ویرایش محصول' : 'افزودن محصول';
    form.elements.name.value = product?.name || '';
    form.elements.category.value = product?.category || '';
    form.elements.price.value = product?.price ?? '';
    form.elements.old_price.value = product?.old_price ?? '';
    form.elements.rating.value = product?.rating ?? 4.8;
    form.elements.badge.value = product?.badge || '';
    form.elements.image.value = product?.image || '';
    form.elements.description.value = product?.description || '';
    form.elements.featured.checked = Number(product?.featured || 0) === 1;
    form.elements.is_active.checked = product ? Number(product.is_active) === 1 : true;
    $('#form-feedback').textContent = '';
    modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); document.body.classList.add('modal-open');
    setTimeout(() => form.elements.name.focus(), 30);
  }
  function closeModal() { modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); document.body.classList.remove('modal-open'); }
  $('#add-product').addEventListener('click', () => openModal());
  $('#modal-close').addEventListener('click', closeModal);
  $('#cancel-product').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });
  $('#product-search').addEventListener('input', productRows);
  $('#order-search').addEventListener('input', orderRows);
  $('#products-table').addEventListener('click', async e => {
    const edit = e.target.closest('[data-edit]'), del = e.target.closest('[data-delete]');
    if (edit) { const product = state.products.find(p => Number(p.id) === Number(edit.dataset.edit)); if (product) openModal(product); }
    if (del) {
      const product = state.products.find(p => Number(p.id) === Number(del.dataset.delete));
      if (!product || !confirm('محصول «' + product.name + '» حذف شود؟ این عملیات قابل بازگشت نیست.')) return;
      del.disabled = true;
      try { await request('api/admin-products.php', {method:'DELETE', headers:{'X-CSRF-Token':csrf}, body:JSON.stringify({id:Number(product.id)})}); state.products = state.products.filter(p => Number(p.id) !== Number(product.id)); productRows(); toast('محصول حذف شد.'); }
      catch (error) { toast(error.message, true); del.disabled = false; }
    }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const button = $('#save-product'); button.disabled = true; $('#form-feedback').textContent = 'در حال ذخیره...';
    const data = Object.fromEntries(new FormData(form).entries());
    data.id = Number(data.id) || undefined; data.price = Number(data.price); data.old_price = data.old_price === '' ? null : Number(data.old_price);
    data.rating = Number(data.rating); data.featured = form.elements.featured.checked; data.is_active = form.elements.is_active.checked;
    try {
      const editing = Boolean(data.id);
      const result = await request('api/admin-products.php', {method:editing?'PUT':'POST', headers:{'X-CSRF-Token':csrf}, body:JSON.stringify(data)});
      $('#form-feedback').textContent = result.message;
      await loadAll(); closeModal(); toast(result.message);
    } catch (error) { $('#form-feedback').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('#orders-table').addEventListener('click', async e => {
    const button = e.target.closest('[data-save-status]'); if (!button) return;
    const id = Number(button.dataset.saveStatus), select = document.querySelector('[data-status-id="' + id + '"]');
    button.disabled = true;
    try {
      const result = await request('api/admin-orders.php', {method:'PATCH', headers:{'X-CSRF-Token':csrf}, body:JSON.stringify({id,status:select.value})});
      const order = state.orders.find(o => Number(o.id) === id); if (order) order.status = select.value;
      toast(result.message);
    } catch (error) { toast(error.message, true); }
    finally { button.disabled = false; }
  });
  loadAll().catch(error => toast(error.message, true));
})();