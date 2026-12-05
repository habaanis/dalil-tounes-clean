-- PROPOSAL: products must retain photos; services may have no image.
BEGIN;
ALTER TABLE public.dalil_boutique_products ALTER COLUMN image_url DROP NOT NULL;
ALTER TABLE public.dalil_boutique_products ADD CONSTRAINT dalil_product_photo_required CHECK(catalogue_kind='service' OR image_url IS NOT NULL);
COMMIT;
