// Single source for the product name (D31). Renaming the product is a one-line change here.
export const PRODUCT_NAME = "Project X";

// Billing and cycle defaults (SPEC 1, 16, D6, D13).
export const BILLING_CURRENCY = "usd";
export const PRICE_USD_MONTHLY = 99;
export const COMPANIES_PER_CYCLE = 15;
export const SUPPORTED_MARKETS = ["US", "IN"] as const;
/** Engines an admin may release for production (D143: PMM only; product and B2C BD stay draft and hidden). */
export const RELEASABLE_FUNCTIONS = ["pmm"] as const;
export type Market = (typeof SUPPORTED_MARKETS)[number];

/** Added by code to every outreach email (SPEC 15). Shared by the writer, the editor and the critic. */
export const OPT_OUT_LINE = "If this is not relevant, reply \"no thanks\" and I will not write again.";
