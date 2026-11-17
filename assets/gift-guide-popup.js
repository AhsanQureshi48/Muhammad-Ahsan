/**
 * Gift guide quick-buy popup.
 * Opens the product popup, adds the chosen variant to the cart and opens the cart drawer.
 * A Black + Medium variant also adds the upsell product (Soft Winter Jacket).
 */
class GiftGuidePopup extends HTMLElement {
  connectedCallback() {
    this.dialog = this.querySelector('[data-popup-dialog]');
    this.form = this.querySelector('[data-popup-form]');
    this.variantId = this.querySelector('[data-popup-variant-id]');
    this.price = this.querySelector('[data-popup-price]');
    this.status = this.querySelector('[data-popup-status]');
    this.submit = this.querySelector('[data-popup-submit]');
    this.variants = JSON.parse(this.querySelector('[data-popup-variants]').textContent);

    this.querySelector('[data-popup-open]').addEventListener('click', () => this.dialog.showModal());
    this.querySelector('[data-popup-close]').addEventListener('click', () => this.dialog.close());
    this.form.addEventListener('change', (event) => this.handleChange(event));
    this.form.addEventListener('submit', (event) => this.addToCart(event));

    // A click on the dialog element itself is a click on the backdrop
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });
  }

  /** Moves the colour highlight or updates the dropdown label, then syncs the variant ID and price. */
  handleChange(event) {
    const swatches = event.target.closest('[data-popup-swatches]');
    const dropdown = event.target.closest('[data-popup-dropdown]');

    // Moves the CSS highlight to the chosen colour
    if (swatches) {
      const index = Array.from(swatches.querySelectorAll('input')).indexOf(event.target);
      swatches.style.setProperty('--active-index', index);

      // First pick: show the highlight in place, then enable the slide for later picks
      if (!swatches.classList.contains('gift-popup__swatches--animated')) {
        swatches.getBoundingClientRect();
        swatches.classList.add('gift-popup__swatches--animated');
      }
    }

    if (dropdown) {
      dropdown.querySelector('[data-popup-dropdown-value]').textContent = event.target.value;
      dropdown.classList.add('gift-popup__dropdown--selected');
      dropdown.open = false;
    }

    const variant = this.getSelectedVariant();
    if (!variant) return;

    this.variantId.value = variant.id;
    this.price.textContent = variant.price;
    this.status.textContent = '';
  }

  /** Adds the chosen variant (plus the upsell for Black + Medium) and opens the cart drawer. */
  async addToCart(event) {
    event.preventDefault();

    const variant = this.getSelectedVariant();
    if (!variant) {
      this.status.textContent = this.status.dataset.message;
      return;
    }

    const items = [{ id: variant.id, quantity: 1 }];
    const upsellId = Number(this.dataset.upsellVariantId);
    if (upsellId && upsellId !== variant.id && this.isBlackMedium(variant)) items.push({ id: upsellId, quantity: 1 });

    // Loading state: shows the spinner and blocks double clicks until the cart responds
    this.submit.setAttribute('aria-busy', 'true');
    this.submit.disabled = true;

    try {
      // `sections` returns the re-rendered cart drawer together with the response
      const response = await fetch(`${Shopify.routes.root}cart/add.js`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, sections: 'cart-drawer-section' }),
      });
      const result = await response.json();

      // Shopify errors (e.g. sold out) come back with a description
      if (!response.ok) throw new Error(result.description);

      this.dialog.close();
      await this.openCartDrawer(result.sections['cart-drawer-section']);
    } catch (error) {
      this.status.textContent = error.message;
    } finally {
      this.submit.removeAttribute('aria-busy');
      this.submit.disabled = false;
    }
  }

  /** Puts the fresh cart HTML into the drawer, updates the cart count and opens the drawer. */
  async openCartDrawer(html) {
    const drawer = document.querySelector('#cart-drawer');

    // Themes set to use a cart page instead of a drawer
    if (!drawer) {
      window.location.href = `${Shopify.routes.root}cart`;
      return;
    }

    const freshContent = new DOMParser().parseFromString(html, 'text/html').querySelector('cart-drawer-component');
    drawer.querySelector('cart-drawer-component').replaceChildren(...freshContent.childNodes);

    const cart = await fetch(`${Shopify.routes.root}cart.js`).then((res) => res.json());
    document.querySelector('cart-icon')?.renderCartBubble(cart.item_count);

    drawer.open();
  }

  /**
   * Finds the variant that matches the chosen options.
   * Inputs carry their option position, so the order on screen does not matter.
   */
  getSelectedVariant() {
    if (this.variants.length === 1) return this.variants[0];

    const chosen = [];
    for (const input of this.form.querySelectorAll('[data-option-index]:checked')) {
      chosen[Number(input.dataset.optionIndex)] = input.value;
    }

    return this.variants.find((variant) => variant.options.every((value, index) => value === chosen[index]));
  }

  /** Whether the variant is Black + Medium, which triggers the upsell. */
  isBlackMedium(variant) {
    const options = variant.options.map((value) => value.toLowerCase());
    return options.includes('black') && (options.includes('medium') || options.includes('m'));
  }
}

if (!customElements.get('gift-guide-popup')) {
  customElements.define('gift-guide-popup', GiftGuidePopup);
}
