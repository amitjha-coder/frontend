// Lines in this browser's Shopify cart that the shopper removed in the mobile app.
//
// The app mirrors its cart into the backend (Mongo) cart and lists the variants it removed
// in `appRemovedVariantIds`. It cannot reach this browser's Shopify cart, so those lines are
// still here until we drop them.

// Numeric Shopify variant id from a gid, a numeric id, or an id with a query string.
const variantKey = (id) => String(id ?? "").replace(/.*ProductVariant\//i, "").split("?")[0].trim();

// Shopify line ids whose variant the app removed and the backend cart no longer holds.
export function getAppRemovedLineIds(shopifyCart, backendCart) {
  const listed = Array.isArray(backendCart?.appRemovedVariantIds) ? backendCart.appRemovedVariantIds : [];
  const removed = new Set(listed.map(variantKey).filter(Boolean));
  if (removed.size === 0) return [];

  const backendItems = Array.isArray(backendCart?.items) ? backendCart.items : [];
  const inBackend = new Set(backendItems.map((item) => variantKey(item?.variantId)).filter(Boolean));

  return (shopifyCart?.lines?.edges || [])
    .map((edge) => edge?.node)
    .filter((node) => {
      const key = variantKey(node?.merchandise?.id);
      return node?.id && key && removed.has(key) && !inBackend.has(key);
    })
    .map((node) => node.id);
}

// The same Shopify cart response without the given lines.
export function withoutCartLines(shopifyData, lineIds = []) {
  const edges = shopifyData?.cart?.lines?.edges;
  if (!Array.isArray(edges) || lineIds.length === 0) return shopifyData;
  const drop = new Set(lineIds);
  return {
    ...shopifyData,
    cart: {
      ...shopifyData.cart,
      lines: { ...shopifyData.cart.lines, edges: edges.filter((edge) => !drop.has(edge?.node?.id)) },
    },
  };
}
