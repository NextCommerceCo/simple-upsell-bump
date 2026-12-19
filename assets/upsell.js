(() => {
'use strict';

const settings = document.currentScript.dataset;

// Generic function to call storefront API
function storefrontAPI(query, variables) {
    return fetch('/api/graphql/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables })
    }).then(res => res.json());
}

// Format to global ID
function toGlobalId(type, id) {
    return btoa(`${type}:${id}`);
}

// Function to get cart
function getCart() {
    const query = `mutation {
        createCart(input: {}) {
            cart {
                id
                lines {
                    pk
                    isUpsell
                    product { pk structure parent { pk } }
                }
            }
            success errors
        }
    }`;
    return storefrontAPI(query, {});
}

function getProduct(productID) {
    const fields = `
        pk title structure
        purchaseInfo { availableForSale price { currency value } }
        images { url }
    `;
    return storefrontAPI(`query getProduct($productID: ID!) {
        product(id: $productID) {
            ${fields}
            children {
                ${fields}
                isPublic sku variantAttributeValues { text }
            }
        }
    }`, { productID });
}

// Function to add upsell to cart
function addUpsell(productId, productQty, cartId) {
    const query = `mutation addCartLines($input: AddCartLinesInput!) {
        addCartLines(input: $input) {
            cart { id totalExclTax numLines numItems }
            success errors
        }
    }`;
    const variables = { input: { cartId, lines: [{ productPk: productId, quantity: productQty, isUpsell: true }] } };
    return storefrontAPI(query, variables);
}

// Function to add voucher to cart
function addVoucher(cartId, voucher) {
    const query = `mutation addVoucher($input: AddVoucherInput!) {
        addVoucher(input: $input) {
            success errors
        }
    }`;
    const variables = { input: { cartId, vouchers: [voucher] } };
    return storefrontAPI(query, variables);
}

// Function to update cart attribution (example - optional if you want to assign custom attribution data)
function updateCartAttribution(cartId) {
    const query = `mutation updateCartAttribution($input: UpdateCartAttributionInput!) {
        updateCartAttribution(input: $input) {
            cart { id attribution { metadata } }
            success errors
        }
    }`;
    const variables = { input: { cartId, attribution: { metadata: { checkoutUpsellTaken: true } } } };
    return storefrontAPI(query, variables);
}

function mount(offer) {
    const form = document.querySelector('main.checkout_steps--main-content');
    const summary = document.querySelector('#order_summary');
    if (settings.placement !== 'summary' || !summary) {
        form?.prepend(offer);
        return;
    }

    // Shipping and coupon updates replace the item list. Reuse the same
    // element so the selected variant and click handler survive the swap.
    function place() {
        const products = summary.querySelector('#main-order-summary .checkout_summary--section_product');
        if (products && products.nextElementSibling !== offer) products.after(offer);
        if (!products && !offer.isConnected) form?.prepend(offer);
    }
    place();
    new MutationObserver(place).observe(summary, { childList: true, subtree: true });
}

function availableChoices(product, lines) {
    const choices = product.structure === 'parent' ? (product.children || []) : [product];
    return choices.filter(item => item.isPublic !== false &&
        item.purchaseInfo?.availableForSale && item.purchaseInfo.price?.value != null &&
        !lines.some(line => line.product.pk === item.pk));
}

function variantLabel(item) {
    return item.variantAttributeValues?.map(value => value.text).filter(Boolean).join(' / ');
}

function createOffer(product, choices, cartId) {
    const offer = document.createElement('div');
    offer.className = 'checkout_upsell';
    offer.dataset.bump = '';
    offer.innerHTML = `
        <div class="bump-message"></div>
        <img class="bump-image" alt="" width="64" height="64">
        <div class="bump-info">
            <strong></strong>
            <div class="bump-price" aria-live="polite"></div>
            <select></select>
        </div>
        <button class="button button-upsell" type="button">Add to Cart</button>
        <div class="bump-error" role="alert" hidden></div>`;
    const message = offer.querySelector('.bump-message');
    message.textContent = settings.message;
    if (!settings.message) message.remove();
    const select = offer.querySelector('select');
    const image = offer.querySelector('img');
    const price = offer.querySelector('.bump-price');
    const button = offer.querySelector('button');
    const error = offer.querySelector('.bump-error');
    const title = offer.querySelector('strong');
    select.setAttribute('aria-label', product.title + ' variant');
    for (const item of choices) {
        const attributes = variantLabel(item);
        const label = attributes || item.sku || item.title;
        select.add(new Option(label, item.pk));
    }
    if (choices.length === 1) select.remove();

    function update() {
        const item = choices[select.selectedIndex];
        title.textContent = product.title;
        if (choices.length === 1 && product.structure === 'parent') {
            const attributes = variantLabel(item);
            if (attributes) title.textContent += ' · ' + attributes;
            else if (item.title !== product.title) title.textContent = item.title;
        }
        const url = item.images?.[0]?.url || product.images?.[0]?.url;
        image.hidden = !url;
        if (url) image.src = url;
        const { value, currency } = item.purchaseInfo.price;
        const money = new Intl.NumberFormat('en-US', { style: 'currency', currency });
        const savings = settings.coupon ? Math.max(0, Number(settings.savings) || 0) : 0;
        price.replaceChildren();
        if (savings > 0) {
            const original = document.createElement('s');
            original.textContent = money.format(value);
            price.append(original);
        }
        price.append(money.format(Math.max(0, value - savings)));
    }
    update();
    select.addEventListener('change', update);
    button.addEventListener('click', async () => {
        const item = choices[select.selectedIndex];
        select.disabled = button.disabled = true;
        button.textContent = 'Adding…';
        error.hidden = true;
        try {
            const result = await addUpsell(item.pk, 1, cartId);
            if (!result.data?.addCartLines?.success) throw new Error('Cannot add product');
        } catch {
            error.textContent = 'Could not add this item. Check your cart and try again.';
            error.hidden = false;
            button.textContent = 'Add to Cart';
            select.disabled = button.disabled = false;
            return;
        }

        // Once the cart changed, never invite a second add on a follow-up failure.
        try {
            if (settings.coupon) {
                const voucher = await addVoucher(cartId, settings.coupon);
                if (!voucher.data?.addVoucher?.success) console.warn('Offer coupon could not be applied');
            }
            await updateCartAttribution(cartId);
        } finally {
            location.reload();
        }
    });
    return offer;
}

async function showUpsell() {
    const trigger = Number(settings.trigger);
    const offered = Number(settings.product);
    if (!trigger || !offered) return;
    const result = await getCart();
    const cart = result.data?.createCart?.cart;
    if (!cart) return;
    const inCart = id => cart.lines.some(({ product }) =>
        product.pk === id || product.parent?.pk === id);
    if (!inCart(trigger) || inCart(offered)) return;

    const response = await getProduct(toGlobalId('ProductNode', offered));
    const product = response.data?.product;
    if (!product) return;
    const choices = availableChoices(product, cart.lines);
    if (choices.length) mount(createOffer(product, choices, cart.id));
}

showUpsell().catch(error => console.warn('Unable to load checkout offer', error));
})();
