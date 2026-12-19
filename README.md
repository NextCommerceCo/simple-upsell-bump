# Simple Upsell Bump

Offer one additional product at checkout when a shopper has a matching item in the cart.

## Set up an offer

Open **Apps → Simple Upsell Bump → Settings**. The app uses the dashboard’s built-in [settings form](https://developers.nextcommerce.com/docs/apps/settings).

1. Search for the **Product in cart**. Any variant of that product triggers the offer.
2. Search for a different **Product to offer**. If the product has one available variant, the offer uses it automatically. If several are available, shoppers choose a variant before adding it. The price and image follow their selection.
3. Choose **Offer placement**. **Top of checkout form** is the default. **Order summary** places the offer after the cart items and before the coupon field. On mobile, shoppers must open the summary to see it. If checkout has no summary, the offer falls back to the form.
4. Enter an optional message. For a discount, enter a valid coupon and the fixed amount it saves in store currency. The displayed savings do not create a discount. The coupon determines the final total.
5. Save and test with the trigger product in the cart. Adding the offered product should remove the offer.

Clear either product to turn the offer off. Products without an available option are hidden.

## Existing installations

The original product setting names still hold numeric IDs. A saved variant continues to offer that specific variant until you replace it with a product in the picker. An offer without a placement setting stays at the top of the form.

The checkout snippet also reads older settings prefixed with `upsell_1_`. If your installation uses these names, reselect both products and copy your message and coupon settings before saving the new form. The dashboard saves only the fields in the current manifest.

## Test locally

Open `tests/checkout.html` in a browser. It runs the checkout script against a local cart fixture with simulated API responses. The results end in **OK** when all checks pass.

Before publishing, save and reopen both pickers in a test store. Check both placements on desktop and mobile, change the shipping address, and confirm the selected variant and total after adding the offer.
