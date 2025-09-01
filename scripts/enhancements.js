/* swingstock-enhancements.js
   Senior-friendly, framework-free enhancements for SwingStock
   - Safe to host statically (e.g., Netlify Free)
   - No dependencies, uses tokens.css variables
*/

class SwingStockEnhancements {
  constructor() {
    // --- CART STATE ---
    this.cart = this.loadCart();

    // Build optional UI shells if missing
    this.ensureCartShell();
    this.ensureMobileMenuShell();

    // Wire up global buttons (if present)
    this.bindGlobalTriggers();

    // Accessibility & UX niceties
    this.addAccessibilityFeatures();

    // Search & filters
    this.enhanceSearch();

    // Image lazy-loading
    this.initLazyImages();

    // Initial cart render (if UI exists)
    this.renderCart();
  }

  /* ----------------------------- UTILITIES ------------------------------ */
  $ (sel, root = document) { return root.querySelector(sel); }
  $$ (sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

  currency(amount) {
    const n = Number(amount || 0);
    return `$${n.toFixed(2)}`;
  }

  /* ------------------------------ CART UI ------------------------------- */
  ensureCartShell() {
    // Overlay
    let overlay = this.$('#cart-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'cart-overlay';
      overlay.className = 'cart-overlay';
      overlay.setAttribute('role', 'presentation');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', () => this.closeCart());
    }

    // Panel
    let panel = this.$('#mini-cart-panel');
    if (!panel) {
      panel = document.createElement('aside');
      panel.id = 'mini-cart-panel';
      panel.className = 'mini-cart-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'Shopping cart');

      panel.innerHTML = `
        <div class="cart-header">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <h3 style="margin:0;font-size:18px">Your Cart</h3>
            <button id="cart-close-btn"
                    aria-label="Close cart"
                    style="background:none;border:0;font-size:20px;cursor:pointer">&times;</button>
          </div>
        </div>
        <div id="cart-items" class="cart-items" aria-live="polite"></div>
        <div class="cart-footer">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <strong>Total</strong>
            <strong id="cart-total">$0.00</strong>
          </div>
          <button id="cart-checkout-btn" class="cta-enhanced">Checkout</button>
        </div>
      `;
      document.body.appendChild(panel);

      this.$('#cart-close-btn', panel).addEventListener('click', () => this.closeCart());
      this.$('#cart-checkout-btn', panel).addEventListener('click', () => this.checkout());
    }
  }

  bindGlobalTriggers() {
    // Any button with data-add-to-cart attributes
    this.$$('button[data-add-to-cart]').forEach(btn => {
      btn.addEventListener('click', () => this.addToCart(btn));
    });

    // Optional “open cart” trigger
    this.$$('button[data-open-cart], a[data-open-cart]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.openCart();
      });
    });
  }

  renderCart() {
    const itemsWrap = this.$('#cart-items');
    const totalEl = this.$('#cart-total');

    if (!itemsWrap || !totalEl) return; // UI not on page (fine)

    itemsWrap.innerHTML = '';
    if (this.cart.length === 0) {
      itemsWrap.innerHTML = `<p style="color:var(--neutral-600)">Your cart is empty.</p>`;
      totalEl.textContent = this.currency(0);
      return;
    }

    let total = 0;
    this.cart.forEach(item => {
      total += item.price * item.quantity;
      itemsWrap.appendChild(this.renderCartItem(item));
    });
    totalEl.textContent = this.currency(total);
  }

  renderCartItem(item) {
    const row = document.createElement('div');
    row.className = 'cart-item';
    row.setAttribute('data-id', item.id);

    row.innerHTML = `
      <div style="flex:1">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:start;">
          <div>
            <p style="margin:0 0 4px 0;font-weight:600;">${item.title}</p>
            <p style="margin:0;color:var(--neutral-600);font-size:14px;">
              ${item.variant || ''} ${item.hand ? `• ${item.hand}` : ''} ${item.flex ? `• ${item.flex}` : ''}
            </p>
          </div>
          <button aria-label="Remove from cart"
                  style="background:none;border:0;color:#ef4444;cursor:pointer;font-size:12px;"
                  data-remove="${item.id}">Remove</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
          <label for="qty-${item.id}" style="font-size:12px;color:var(--neutral-600)">Qty</label>
          <input id="qty-${item.id}" type="number" min="1" value="${item.quantity}"
                 style="width:64px;padding:4px;border:1px solid var(--neutral-100);border-radius:6px;">
          <span style="margin-left:auto;font-weight:700;color:var(--brand)">${this.currency(item.price * item.quantity)}</span>
        </div>
      </div>
    `;

    // Bind quantity changes
    const qtyInput = this.$(`#qty-${item.id}`, row);
    qtyInput.addEventListener('change', () => {
      const q = Math.max(1, parseInt(qtyInput.value || '1', 10));
      this.updateQuantity(item.id, q);
    });

    // Bind remove
    this.$('[data-remove]', row).addEventListener('click', () => this.removeFromCart(item.id));

    return row;
  }

  /* ------------------------------ CART LOGIC ---------------------------- */
  addToCart(buttonOrData) {
    // Accept a button (with data-*) or a plain object
    let data = null;

    if (buttonOrData instanceof HTMLElement) {
      const b = buttonOrData;
      data = {
        id: b.dataset.id || crypto.randomUUID(),
        title: b.dataset.title || 'Golf Item',
        price: Number(b.dataset.price || 0),
        hand: b.dataset.hand || '',
        flex: b.dataset.flex || '',
        variant: b.dataset.variant || '',
        quantity: Number(b.dataset.quantity || 1)
      };
      this.showAddToCartFeedback(b);
    } else {
      data = { ...buttonOrData };
      if (!data.id) data.id = crypto.randomUUID();
      if (!data.quantity) data.quantity = 1;
      if (!data.price) data.price = 0;
    }

    const existing = this.cart.find(i =>
      i.id === data.id ||
      (i.title === data.title && i.variant === data.variant && i.hand === data.hand && i.flex === data.flex)
    );

    if (existing) {
      existing.quantity += data.quantity;
    } else {
      this.cart.push(data);
    }

    this.saveCart();
    this.renderCart();
    this.openCart();
    this.showToast('Added to cart! 🏌️', 'success');
  }

  updateQuantity(id, qty) {
    const item = this.cart.find(i => i.id === id);
    if (!item) return;
    item.quantity = Math.max(1, qty);
    this.saveCart();
    this.renderCart();
  }

  removeFromCart(id) {
    this.cart = this.cart.filter(i => i.id !== id);
    this.saveCart();
    this.renderCart();
    this.showToast('Removed from cart', 'info');
  }

  checkout() {
    // Placeholder: you can integrate a real checkout later.
    this.showToast('We\'ll contact you to complete checkout.', 'info');
    this.closeCart();
  }

  openCart() {
    const overlay = this.$('#cart-overlay');
    const panel = this.$('#mini-cart-panel');
    if (overlay) overlay.classList.add('open');
    if (panel) panel.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  closeCart() {
    const overlay = this.$('#cart-overlay');
    const panel = this.$('#mini-cart-panel');
    if (panel) panel.classList.remove('open');
    setTimeout(() => {
      if (overlay) overlay.classList.remove('open');
      document.body.style.overflow = '';
    }, 300);
  }

  showAddToCartFeedback(button) {
    if (!(button instanceof HTMLElement)) return;
    const original = button.textContent;
    button.textContent = 'Added! ✓';
    button.style.background = 'var(--success)';
    setTimeout(() => {
      button.textContent = original;
      button.style.background = 'var(--brand)';
    }, 1600);
  }

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.style.position = 'fixed';
    toast.style.right = '16px';
    toast.style.top = '80px';
    toast.style.zIndex = '9999';
    toast.style.padding = '10px 14px';
    toast.style.borderRadius = '8px';
    toast.style.boxShadow = 'var(--shadow-lg)';
    toast.style.color = '#fff';
    toast.style.fontSize = '14px';
    toast.style.transform = 'translateX(120%)';
    toast.style.transition = 'transform .3s ease';
    toast.style.background = type === 'success' ? 'var(--success)' : '#2563eb';
    toast.textContent = message;

    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.transform = 'translateX(0)'; });

    setTimeout(() => {
      toast.style.transform = 'translateX(120%)';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  saveCart() {
    try {
      localStorage.setItem('swingstock-cart', JSON.stringify(this.cart));
    } catch { /* ignore quota errors */ }
  }

  loadCart() {
    try {
      const raw = localStorage.getItem('swingstock-cart');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  /* -------------------------- ACCESSIBILITY ----------------------------- */
  addAccessibilityFeatures() {
    // Skip link (only once)
    if (!this.$('.skip-link')) {
      const a = document.createElement('a');
      a.className = 'skip-link';
      a.href = '#main-content';
      a.textContent = 'Skip to main content';
      // visually hidden until focused
      a.style.position = 'absolute';
      a.style.left = '-9999px';
      a.style.top = '0';
      a.style.background = '#fff';
      a.style.padding = '8px 12px';
      a.style.borderRadius = '6px';
      a.style.boxShadow = 'var(--shadow)';
      a.addEventListener('focus', () => { a.style.left = '8px'; });
      a.addEventListener('blur', () => { a.style.left = '-9999px'; });
      document.body.prepend(a);
    }

    // Ensure a main landmark exists
    const main = this.$('.main-content, main');
    if (main && !main.id) main.id = 'main-content';

    // Ensure inputs have labels (fallback: promote placeholder to sr-only label)
    this.$$('form').forEach(form => {
      this.$$('input, textarea, select', form).forEach(input => {
        if (!input.id) input.id = `input-${Math.random().toString(36).slice(2, 9)}`;
        const labeled = this.$(`label[for="${input.id}"]`, form);
        if (!labeled && input.placeholder) {
          const lbl = document.createElement('label');
          lbl.setAttribute('for', input.id);
          lbl.textContent = input.placeholder;
          lbl.style.position = 'absolute';
          lbl.style.width = '1px';
          lbl.style.height = '1px';
          lbl.style.padding = '0';
          lbl.style.margin = '-1px';
          lbl.style.overflow = 'hidden';
          lbl.style.clip = 'rect(0,0,0,0)';
          lbl.style.whiteSpace = 'nowrap';
          lbl.style.border = '0';
          input.parentNode.insertBefore(lbl, input);
        }
      });
    });
  }

  /* ------------------------------ SEARCH -------------------------------- */
  enhanceSearch() {
    const search = this.$('.search-box');
    if (!search) return;

    let t;
    search.addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => this.performSearch(e.target.value), 250);
    });
  }

  performSearch(query) {
    const q = (query || '').trim().toLowerCase();
    const cards = this.$$('.product-card, .product-card-v2');
    if (q.length === 0) {
      cards.forEach(c => c.style.display = 'block');
      this.updateSearchResults(0, '');
      return;
    }

    let count = 0;
    cards.forEach(card => {
      const titleEl = this.$('h3', card);
      const specsEl = this.$('.product-specs', card);
      const title = (titleEl?.textContent || '').toLowerCase();
      const specs = (specsEl?.textContent || '').toLowerCase();
      const visible = title.includes(q) || specs.includes(q);
      card.style.display = visible ? 'block' : 'none';
      if (visible) count++;
    });

    this.updateSearchResults(count, query);
  }

  updateSearchResults(count, query) {
    let banner = this.$('#search-results-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'search-results-banner';
      banner.style.background = '#EFF6FF';
      banner.style.border = '1px solid #BFDBFE';
      banner.style.borderRadius = '8px';
      banner.style.padding = '10px 12px';
      banner.style.marginBottom = '16px';
      banner.style.fontSize = '14px';

      const productsSection = this.$('.products-section');
      if (productsSection) productsSection.insertBefore(banner, productsSection.firstChild);
    }

    if (query && query.trim().length >= 1) {
      banner.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span>Found ${count} result${count === 1 ? '' : 's'} for "<strong>${this.escapeHtml(query)}</strong>"</span>
          <button id="clear-search-btn"
                  style="background:none;border:0;color:#1D4ED8;cursor:pointer;">Clear</button>
        </div>
      `;
      banner.style.display = 'block';
      const btn = this.$('#clear-search-btn', banner);
      if (btn) btn.addEventListener('click', () => this.clearSearch());
    } else {
      banner.style.display = 'none';
    }
  }

  clearSearch() {
    const search = this.$('.search-box');
    if (search) {
      search.value = '';
    }
    // Reset visibility
    this.$$('.product-card, .product-card-v2').forEach(c => c.style.display = 'block');
    const banner = this.$('#search-results-banner');
    if (banner) banner.style.display = 'none';
  }

  escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, s => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]
    ));
  }

  /* --------------------------- MOBILE MENU ------------------------------ */
  ensureMobileMenuShell() {
    // Optional shells; only created if you later add mobile menu triggers
    if (!this.$('#mobile-menu-overlay')) {
      const overlay = document.createElement('div');
      overlay.id = 'mobile-menu-overlay';
      overlay.className = 'mobile-menu-overlay';
      overlay.addEventListener('click', () => this.closeMobileMenu());
      document.body.appendChild(overlay);
    }
    if (!this.$('#mobile-menu-panel')) {
      const panel = document.createElement('nav');
      panel.id = 'mobile-menu-panel';
      panel.className = 'mobile-menu-panel';
      panel.setAttribute('aria-label', 'Mobile menu');
      panel.innerHTML = `
        <div style="padding:16px;border-bottom:1px solid var(--neutral-100);display:flex;justify-content:space-between;align-items:center;">
          <strong>Menu</strong>
          <button id="mobile-menu-close" aria-label="Close menu" style="background:none;border:0;font-size:20px;cursor:pointer">&times;</button>
        </div>
        <div id="mobile-menu-items" style="padding:16px;"></div>
      `;
      document.body.appendChild(panel);
      this.$('#mobile-menu-close', panel).addEventListener('click', () => this.closeMobileMenu());
    }
  }

  openMobileMenu() {
    this.$('#mobile-menu-overlay')?.classList.add('open');
    this.$('#mobile-menu-panel')?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  closeMobileMenu() {
    this.$('#mobile-menu-panel')?.classList.remove('open');
    setTimeout(() => {
      this.$('#mobile-menu-overlay')?.classList.remove('open');
      document.body.style.overflow = '';
    }, 300);
  }

  /* --------------------------- LAZY IMAGES ------------------------------ */
  initLazyImages() {
    if (!('IntersectionObserver' in window)) return;
    const imgs = this.$$('img[data-src]');
    if (imgs.length === 0) return;

    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          img.src = img.dataset.src;
          img.removeAttribute('data-src');
          io.unobserve(img);
        }
      });
    }, { rootMargin: '200px 0px' });

    imgs.forEach(img => io.observe(img));
  }
}

/* ----------------------------- BOOTSTRAP ------------------------------- */
let enhancements;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { enhancements = new SwingStockEnhancements(); });
} else {
  enhancements = new SwingStockEnhancements();
}

/* --------------------------- KEYBOARD SHORTCUTS ------------------------- */
document.addEventListener('keydown', (e) => {
  if (!enhancements) return;

  // ESC: close cart & mobile menu
  if (e.key === 'Escape') {
    enhancements.closeCart();
    enhancements.closeMobileMenu();
  }

  // Alt + C: open cart
  if (e.altKey && (e.key === 'c' || e.key === 'C')) {
    e.preventDefault();
    enhancements.openCart();
  }
});

/* ------------------------ GLOBAL HELPERS (OPTIONAL) -------------------- */
// For legacy inline onclick="addToCartEnhanced(this)" on buttons
function addToCartEnhanced(button) {
  if (enhancements) enhancements.addToCart(button);
}
// For legacy inline onclick open/close cart, if you decide to add them:
// function openCart() { enhancements?.openCart(); }
// function closeCart() { enhancements?.closeCart(); }