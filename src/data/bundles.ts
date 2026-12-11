import type { TFunction } from "i18next";
import { backgrounds } from "../../assets/backgrounds";
import { IBundle } from "../types/bundle";
import { IAP_FALLBACK_PRICES, IAP_SKUS } from "../services/iapConstants";

/** Chest art used by the All Heroes Pack card and by every bundle's purchase animation. */
export const CHEST_OPEN_IMAGE =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/d9bcc35d-ea42-42ba-8e18-b6aaf3595f0f-bundleImage.webp";
export const CHEST_CLOSED_IMAGE =
  "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/f75f9d31-a4b4-4e50-85fe-8a61282c762f-bundleImageClosed.webp";

/** A bundle's texts are i18n keys: `<key>_title`, `_summary`, `_description`, `_price_note`. */
type BundleDefinition = Omit<IBundle, "title" | "summary" | "description" | "priceNote"> & {
  textKey: string;
};

/** Fallback sale price in euros (the store's own price is shown when known). */
const fallbackEuros = (sku: string) => IAP_FALLBACK_PRICES[sku].cents / 100;

const BUNDLE_DEFINITIONS: BundleDefinition[] = [
  {
    id: "bundle_troublemakers",
    productId: "prod_bundle_troublemakers",
    storeProductId: IAP_SKUS.BUNDLE_TROUBLEMAKERS,
    slug: "bundle_troublemakers",
    textKey: "bundle_troublemakers",
    // Must equal the backend's BundleItems (migration 20261210100100_store_catalog_data).
    heroSlugs: ["drwrong", "tedimechov", "mrgoodtime"],
    image: "",
    characterImage: "https://pub-ec31b9c7bbbc404ebb58e9011a72c729.r2.dev/images/gallery/819c285c-31e5-4e09-a006-744eade32863-troublemakers.webp",
    background: backgrounds.bg007,
    price: 5.97,
    currency: "EUR",
    discountPrice: fallbackEuros(IAP_SKUS.BUNDLE_TROUBLEMAKERS),
    discountPercentage: 33,
    active: true,
    position: 1,
    isBestOffer: false,
    isFeatured: true,
  },
  {
    id: "bundle_all_heroes",
    productId: "prod_bundle_all_heroes",
    storeProductId: IAP_SKUS.BUNDLE_ALL_HEROES,
    slug: "bundle_all_heroes",
    textKey: "bundle_all_heroes",
    includesAllPaidHeroes: true,
    image: CHEST_OPEN_IMAGE,
    closedImage: CHEST_CLOSED_IMAGE,
    background: backgrounds.bg006,
    price: 15.92,
    currency: "EUR",
    discountPrice: fallbackEuros(IAP_SKUS.BUNDLE_ALL_HEROES),
    discountPercentage: 31,
    active: true,
    position: 2,
    isBestOffer: true,
    isFeatured: true,
  },
];

/** The store's bundles with their texts in the player's language. */
export function getBundles(t: TFunction): IBundle[] {
  return BUNDLE_DEFINITIONS.map(({ textKey, ...bundle }) => ({
    ...bundle,
    title: t(`${textKey}_title`),
    summary: t(`${textKey}_summary`),
    description: t(`${textKey}_description`),
    priceNote: t(`${textKey}_price_note`),
  }));
}
