# Launch feedback for password recovery and catalogue browsing

## What users will see

Keep password recovery private. On Forgot Password, accept a valid address and show the same confirmation for registered and unknown addresses. Keep “Try another email”. Replace the initial instructions after submission so users see one clear next step. Show an actionable error for invalid formatting or a failed request. The page opened from the reset link stays unchanged.

- **EN** “If an account exists for this email address, you’ll receive a password reset link shortly. Didn’t get it? Check your spam folder or try the address you used to sign up.”
- **RO** “Dacă există un cont asociat acestei adrese de e-mail, vei primi în curând un link pentru resetarea parolei. Nu ai primit e-mailul? Verifică folderul Spam sau încearcă adresa folosită la înregistrare.”

In English, explain beside the Profile ingredient picker that users should search in Romanian, for example “zahăr” for “sugar”. Use Romanian examples in the placeholder. Explain beside the language setting that product names, categories and ingredients remain in Romanian. Add a short hint to product search in Search and Stores, leaving store-name search alone. Leave Romanian browsing copy and catalogue data unchanged.

## Approaches

We chose one shared filter for Search and Stores. Users can change it where they see its effect and keep the choice when switching views. Separate filters require repeating the choice. A global Profile setting could unexpectedly hide saved products. Home, Favorites, product details and existing warnings stay unchanged.

## Filter behavior

Show “Hide flagged products” / “Ascunde produsele marcate” alongside product filters only when there are saved exclusions. Explain “Hide products containing ingredients you’ve excluded.” / “Ascunde produsele care conțin ingrediente excluse de tine.”

Start off. Remember the choice per signed-in account in this browser across reloads. Count it as an active filter. Clearing all product filters turns it off in both views. Removing the last exclusion also turns it off. If no results remain, offer to turn it off without clearing other filters.

Hide a product when any linked ingredient matches the user’s exclusions. This uses the same ingredient IDs as warnings. Missing data cannot establish allergy safety. Make no allergy claims.

## Implementation and checks

Apply the same server-side exclusion condition before counting, grouping or paginating product results and store totals. Derive personal exclusions from the authenticated session. Keep route loaders and query keys consistent, isolate personal results by account, and refresh after exclusion changes. Avoid briefly showing unfiltered products while restoring the preference.

Verify both recovery paths with controlled test addresses, including retry and failure handling. Investigate the reported lack of feedback before attributing it to a cause. Check the picker’s first-1,000 limit with a fixture beyond that boundary and ensure matching Romanian names remain searchable. No catalogue translation work.

Test both locales, switching views, reloads, account changes, clearing filters, changing exclusions, combined filters, category previews, paginated results, totals and empty states. Confirm unaffected screens retain warnings and access to flagged items.
