export type MoneyV2 = {
  amount: string;
  currencyCode: string;
};

export type SelectedOption = { name: string; value: string };

export type ShopifyImage = {
  url: string; // rewritten to local /shopify-media/*
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

export type ShopifyProductVariant = {
  id: string;
  title: string;
  sku?: string | null;
  availableForSale: boolean;
  selectedOptions: SelectedOption[];
  price: MoneyV2;
  compareAtPrice?: MoneyV2 | null;
};

export type ShopifyProduct = {
  id: string;
  handle: string;
  title: string;
  vendor?: string | null;
  productType?: string | null;
  tags: string[];
  availableForSale: boolean;
  descriptionHtml: string;
  options: { name: string; values: string[] }[];
  variants: ShopifyProductVariant[];
  featuredImage?: ShopifyImage | null;
  images: ShopifyImage[];
};

export type ShopifyCollection = {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  image?: ShopifyImage | null;
};

export type CollectionProductsMap = Record<
  string,
  Array<{
    id: string;
    handle: string;
  }>
>;

export type ShopifyPage = {
  id: string;
  handle: string;
  title: string;
  body: string;
  bodySummary: string;
  seo?: { title?: string | null; description?: string | null } | null;
};

export type ShopifyPolicy = {
  id: string;
  handle: string;
  title: string;
  body: string;
  url?: string | null;
};

export type ShopifyPoliciesExport = Partial<{
  privacyPolicy: ShopifyPolicy;
  refundPolicy: ShopifyPolicy;
  shippingPolicy: ShopifyPolicy;
  termsOfService: ShopifyPolicy;
}>;

export type ShopifyMenuItem = {
  title: string;
  url: string;
  type?: string | null;
  resourceId?: string | null;
  items?: ShopifyMenuItem[];
};

export type ShopifyMenu = {
  id: string;
  handle: string;
  title: string;
  items: ShopifyMenuItem[];
};

export type ShopifyShop = {
  name?: string | null;
  primaryDomain?: string | null;
  logo?: ShopifyImage | null;
};
