# 0004. Two-Level Category Hierarchy and Strict Deletion Protection

Status: accepted

## Context

Deleting a Main Category previously cascaded in PostgreSQL (`ON DELETE CASCADE`) through `categories.parent_id` and `product_categories.category_id`, wiping all attached Subcategories and stripping category assignments from every linked product without warning. Admins could also turn a Main Category with existing Subcategories into a Subcategory, creating a 3-level hierarchy unsupported by catalog navigation and forms.

## Decision

1. **Strict 2-level hierarchy**: Categories are limited to **Main Categories** (`parent_id IS NULL`) and **Subcategories** (`parent_id` referencing a Main Category). Creating or updating a category rejects self-parenting, non-Main-Category parents, and converting a Main Category with attached Subcategories into a Subcategory.
2. **Strict deletion guard backed by `ON DELETE RESTRICT`**: Deleting any Category is blocked whenever it has attached Subcategories or any associated Products (directly or via its Subcategories, across all product statuses). Both `categories.parent_id` and `product_categories.category_id` use `ON DELETE RESTRICT` in PostgreSQL alongside server validation and a blocking dependency dialog in `/admin/all-categories`.
3. **Deliberate difference from Stores**: Stores represent independent retail availability locations—a product stocked in multiple stores remains valid when one store is removed, so `deleteStore` blocks only *exclusive* products and relies on `ON DELETE CASCADE` to clean up non-exclusive `product_stores` rows. Categories represent a classification hierarchy where deleting a Subcategory would silently strip classification from products and deleting a Main Category would orphan products or destroy Subcategories.

## Considered Options

- **Exclusive-only product guard (matching Stores)**: Rejected because products store both their Main Category and Subcategory in `product_categories`, so an orphan-only check would still allow silently deleting a Subcategory out from under its products and would allow cascade-wiping empty Subcategories.
- **Inline bulk-reassignment on delete**: Deferred in favor of a block-and-list guard (listing attached Subcategories and up to 50 preview Products with direct edit actions) because categories are rarely retired.

## Consequences

- Admins must move or remove attached Subcategories and reassign associated Products before deleting a Category; raw SQL or script deletes violating these links also fail at the database constraint layer.
- The legacy `off_category_mappings` table (which previously relied on `ON DELETE CASCADE` to clean up Open Food Facts tag mappings) was removed when the Open Food Facts integration was retired.
