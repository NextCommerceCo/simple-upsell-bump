(() => {
'use strict';

const settings = document.currentScript.dataset;
const coupon = (settings.coupon || '').trim();

function hasDiscount(cart) {
    return cart?.voucherDiscounts?.some(entry => entry?.voucher?.code === coupon);
}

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
                voucherDiscounts { voucher { code } }
                lines {
                    pk quantity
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
        pk title structure isPublic
        purchaseInfo { availableForSale price { currency value } }
        images { url }
    `;
    return storefrontAPI(`query getProduct($productID: ID!) {
        product(id: $productID) {
            ${fields}
            parent { isPublic }
            children {
                ${fields}
                sku variantAttributeValues { text }
            }
        }
    }`, { productID });
}

// Function to add upsell to cart
function addUpsell(productId, productQty, cartId) {
    const query = `mutation addCartLines($input: AddCartLinesInput!) {
        addCartLines(input: $input) {
            cart { id voucherDiscounts { voucher { code } } lines { pk quantity isUpsell product { pk } } }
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

// A coupon can require the offered product, so it must follow the add.
// Only undo a single, newly created upsell line that is still unchanged.
async function undoOffer(before, after, productPk, current) {
    const matches = after?.lines?.filter(line => line.product.pk === productPk);
    if (after?.id !== before.id || matches?.length !== 1) return false;
    const line = matches[0];
    if (!line.pk || !line.isUpsell || line.quantity !== 1 ||
        before.lines.some(old => old.pk === line.pk)) return false;
    if (current?.id !== before.id || !current.lines.some(now =>
        now.pk === line.pk && now.product.pk === productPk && now.quantity === 1 && now.isUpsell
    )) return false;
    const response = await storefrontAPI(`mutation removeCartLines($input: RemoveCartLinesInput!) {
        removeCartLines(input: $input) { success cart { lines { pk } } }
    }`, { input: { cartId: before.id, lineIds: [line.pk] } });
    const removed = response.data?.removeCartLines;
    return removed?.success && removed.cart?.lines?.every(now => now.pk !== line.pk);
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
        if (!summary.querySelector('#main-order-summary') && !offer.isConnected) form?.prepend(offer);
    }
    place();
    new MutationObserver(place).observe(summary, { childList: true, subtree: true });
}

function availableChoices(product, lines) {
    if (!product.isPublic || product.parent?.isPublic === false) return [];
    const choices = product.structure === 'parent' ? (product.children || []) : [product];
    return choices.filter(item => item.isPublic &&
        item.purchaseInfo?.availableForSale && item.purchaseInfo.price?.value != null &&
        /^[A-Za-z]{3}$/.test(item.purchaseInfo.price.currency || '') &&
        Number.isFinite(Number(item.purchaseInfo.price.value)) &&
        !lines.some(line => line.product.pk === item.pk));
}

function variantLabel(item) {
    return item.variantAttributeValues?.map(value => value.text).filter(Boolean).join(' / ');
}

function createOffer(product, choices, cart) {
    const cartId = cart.id;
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
        const savings = coupon && !hasDiscount(cart) ? Math.max(0, Number(settings.savings) || 0) : 0;
        price.replaceChildren();
        if (savings > 0 && Number(value) > 0) {
            const original = document.createElement('s');
            original.textContent = money.format(value);
            price.append(original);
        }
        price.append(money.format(Math.max(0, value - savings)));
    }
    update();
    select.addEventListener('change', update);
    function showFailure(message, retry = false) {
        error.textContent = message;
        error.hidden = false;
        button.textContent = 'Add to Cart';
        if (retry) {
            select.disabled = button.disabled = false;
        } else {
            button.remove();
            const link = document.createElement('a');
            link.href = '/cart/';
            link.textContent = 'Review cart';
            error.append(' ', link);
        }
    }

    button.addEventListener('click', async () => {
        if (button.disabled) return;
        const item = choices[select.selectedIndex];
        select.disabled = button.disabled = true;
        button.textContent = 'Adding…';
        error.hidden = true;

        // A lost response can mean the server already committed the add.
        const result = await addUpsell(item.pk, 1, cartId).catch(() => null);
        const added = result?.data?.addCartLines;
        if (added?.success === false) {
            showFailure('Could not add this item. Check your cart and try again.', true);
            return;
        }
        if (added?.success !== true || added.cart?.id !== cartId) {
            showFailure('We could not confirm the addition. Check your cart before paying.');
            return;
        }

        if (coupon && !hasDiscount(added.cart)) {
            const voucher = await addVoucher(cartId, coupon).catch(() => null);
            if (voucher?.data?.addVoucher?.success !== true) {
                // A duplicate code or a lost response can still mean the
                // discount is active. Check the same cart before removing anything.
                const current = await getCart().then(r => r.data?.createCart?.cart).catch(() => null);
                if (current?.id !== cartId || !hasDiscount(current)) {
                    const undone = Array.isArray(current?.voucherDiscounts) &&
                        await undoOffer(cart, added.cart, item.pk, current).catch(() => false);
                    showFailure(undone
                        ? 'The discount could not be confirmed. We removed the offer item.'
                        : 'The discount could not be confirmed. The item may be in your cart at full price. Check your cart before paying.');
                    return;
                }
            }
        }
        await updateCartAttribution(cartId).catch(() => console.warn('Could not record offer attribution'));
        location.reload();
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
    if (choices.length) mount(createOffer(product, choices, cart));
}

showUpsell().catch(error => console.warn('Unable to load checkout offer', error));
})();
