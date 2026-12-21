# Simple Upsell Bump

Offer one additional product at checkout when a shopper has a matching item in the cart.

## Set up an offer

Open **Apps → Simple Upsell Bump → Settings**. The app uses the dashboard’s built-in [settings form](https://developers.nextcommerce.com/docs/apps/settings).

1. Search for the **Product in cart**. Any variant of that product triggers the offer.
2. Search for a different **Product to offer**. If the product has one available variant, the offer uses it automatically. If several are available, shoppers choose a variant before adding it. The price and image follow their selection.
3. Choose **Offer placement**. **Top of checkout form** is the default. **Order summary** places the offer after the cart items and before the coupon field. On mobile, shoppers must open the summary to see it. If checkout has no summary, the offer falls back to the form.
4. Enter an optional message. Enter a valid coupon to apply a discount. Set displayed savings only for a fixed discount on the offered item. Leave it blank for cart-wide or percentage discounts. If the coupon is already active, the offer shows the regular price. The displayed savings do not create a discount. The coupon determines the final total.
5. Save and test with the trigger product in the cart. Adding the offered product should remove the offer.

Select **Pause this offer** to turn it off without losing the settings. Both products are required to save. Products without an available option are hidden.

## Existing installations

The original product setting names still hold numeric IDs. A saved variant continues to offer that specific variant until you replace it with a product in the picker. An offer without a placement setting stays at the top of the form.

The pickers use the deployed `upsell_1_` field names so changing placement preserves those selections. The snippet also reads a complete pair of unnumbered product settings from earlier examples. For an unnumbered installation, reselect both products and copy any custom message, coupon code and displayed savings when switching to the new form.

If the add result is unclear, the shopper gets a cart review link instead of a second add button. If the coupon already gives a discount, the app keeps the offer without applying it twice. If the coupon fails, the app checks the cart again and attempts to remove only the newly added, unchanged single-unit offer line. If it cannot confirm removal, it warns the shopper to check the full price before paying.

## Test locally

Open `tests/checkout.html` in a browser. It runs the checkout script against a local cart fixture with simulated API responses. The results end in **OK** when all checks pass.

Before publishing, save and reopen both pickers in a test store. Check both placements on desktop and mobile, change the shipping address, and confirm the selected variant and total after adding the offer.
