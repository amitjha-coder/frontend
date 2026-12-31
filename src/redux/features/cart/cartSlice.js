import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { 
  shopifyStorefrontFetch, 
  toShopifyGid,
  CART_QUERY, 
  CART_CREATE_MUTATION, 
  CART_LINES_ADD_MUTATION, 
  CART_LINES_UPDATE_MUTATION, 
  CART_LINES_REMOVE_MUTATION,
  CART_ATTRIBUTES_UPDATE_MUTATION
} from "@/lib/shopify-client";
import { apiFetch } from "@/lib/api";
import { trackAddToCart as trackSearchAddToCart } from "@/lib/searchAnalytics";
import { isFreeGiftVariant, isFreeGiftProduct, isFreeGiftItem, setCachedFreeGiftTiers } from "@/lib/freeGifts";
import { getAppRemovedLineIds, withoutCartLines } from "./appRemovedLines";

const DEFAULT_CONTEXT = process.env.NODE_ENV === 'development' ? 'localhost' : 'storefront';


// Helper to get or create Shopify Cart ID
const getCartId = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("shopify_cart_id");
};

const setCartId = (id) => {
  if (typeof window === "undefined") return;
  localStorage.setItem("shopify_cart_id", id);
};

// Helper to get or create guest session ID for backend cart syncing
export const getSessionId = () => {
  if (typeof window === "undefined") return null;
  let sessionId = localStorage.getItem("cart_session_id");
  if (!sessionId) {
    sessionId = "sess_" + Math.random().toString(36).substr(2, 9) + Date.now();
    localStorage.setItem("cart_session_id", sessionId);
  }
  return sessionId;
};

// Map Shopify Cart to local state structure, merging custom attributes from the backend cart
export const mapShopifyCart = (cart, backendCart = null) => {
  if (!cart) return { items: [], totalQuantity: 0, totalAmount: 0 };
  
  let items = cart?.lines?.edges?.map(({ node }) => {
    const variantId = node.merchandise.id;

    // Extract attributes from Shopify CartLine first
    const shopifyAttributes = node.attributes || [];
    const shopifyProperties = shopifyAttributes.reduce((acc, attr) => ({
      ...acc,
      [attr.key]: attr.value
    }), {});

    // Find matching item in backend cart to restore custom dynamic attributes
    const backendItem = backendCart?.items?.find(i => {
      if (!i.variantId) return false;
      const bVarId = String(i.variantId).toLowerCase();
      const sVarId = String(variantId).toLowerCase();
      const matchVar = bVarId === sVarId || bVarId.includes(sVarId) || sVarId.includes(bVarId);
      if (!matchVar) return false;

      // If it is a BYJ item, also match the unique group ID
      const shopifyGroupId = shopifyProperties['_byj_group_id'];
      const backendGroupId = i.properties?.['_byj_group_id'];
      if (shopifyGroupId || backendGroupId) {
        return shopifyGroupId === backendGroupId;
      }

      return true;
    });

      // Extract attributes from Shopify selectedOptions as fallback
      const shopifyOptions = node.merchandise.selectedOptions || [];
      const shopifyColor = shopifyOptions.find(o => o.name.toLowerCase().includes("color") || o.name.toLowerCase().includes("metal"))?.value;
      const shopifySize = shopifyOptions.find(o => o.name.toLowerCase() === "size" || o.name.toLowerCase().includes("ring"))?.value;
      const parsedTitle = node.merchandise.title !== "Default Title" ? node.merchandise.title : "";

      // Try to intelligently parse color/karat if Shopify option just returned "14KT Rose Gold"
      let fallbackKarat = null;
      let fallbackColor = null;
      if (shopifyColor) {
        if (shopifyColor.toLowerCase().includes("14k")) fallbackKarat = "14K";
        else if (shopifyColor.toLowerCase().includes("18k")) fallbackKarat = "18K";
        
        if (shopifyColor.toLowerCase().includes("rose")) fallbackColor = "Rose Gold";
        else if (shopifyColor.toLowerCase().includes("yellow")) fallbackColor = "Yellow Gold";
        else if (shopifyColor.toLowerCase().includes("white")) fallbackColor = "White Gold";
      }

      const isFreeGift = Boolean(
        backendItem?.isFreeGift ||
        shopifyProperties['_is_free_gift'] === 'true' ||
        shopifyProperties['is_free_gift'] === 'true' ||
        isFreeGiftVariant(variantId) ||
        isFreeGiftProduct(node.merchandise.product?.id) ||
        String(node.merchandise.title || '').toLowerCase().includes('free gift') ||
        String(node.merchandise.product?.title || '').toLowerCase().startsWith('free ')
      );
      const backendPrice = Number(backendItem?.finalPrice || backendItem?.price || 0);
      const shopifyPrice = Number(node.merchandise.price.amount);
      const finalUnitPrice = isFreeGift ? 0 : (backendPrice > 0 ? backendPrice : shopifyPrice);
      
      // Shopify availability mirrors the PDP formula (see products/[handle]/page.js)
      const shopifyInStock = node.merchandise.availableForSale === true && node.merchandise.currentlyNotInStock !== true;
      const backendInStock = backendItem?.inStock;
      const inStock = (backendInStock === undefined || backendInStock === null)
        ? shopifyInStock
        : (backendInStock === true || backendInStock === "true");
      const isInsurance = variantId === "gid://shopify/ProductVariant/47709366026458";
      const computedQuantity = (inStock && !isFreeGift && !isInsurance) ? 1 : node.quantity;

      const mergedProperties = { ...shopifyProperties, ...(backendItem?.properties || {}) };
      if (!inStock || backendItem?.orderStatus === "MTO") {
        delete mergedProperties["_Store Code"];
        delete mergedProperties["_Store Name"];
        delete mergedProperties["_Order Status"];
        delete mergedProperties["Delivery Type"];
        mergedProperties["Order Status"] = "MTO";
      }

      return {
        lineId: node.id,
        variantId,
        quantity: computedQuantity,
        title: isFreeGift ? (backendItem?.title || `Free ${node.merchandise.product.title}`) : node.merchandise.product.title,
        variantTitle: isFreeGift ? "Free Gift" : node.merchandise.title,
        handle: node.merchandise.product.handle,
        tags: node.merchandise.product.tags || [],
        sku: node.merchandise.sku,
        g2d: node.merchandise.g2d?.value ?? null,
        price: finalUnitPrice,
        comparePrice: node.merchandise.compareAtPrice ? Number(node.merchandise.compareAtPrice.amount) : null,
        image: shopifyProperties['_byj_preview'] || node.merchandise.image?.url,
        altText: node.merchandise.image?.altText,
        productId: node.merchandise.product.id,
        inStock,
        orderStatus: !inStock ? "MTO" : (backendItem?.orderStatus || "RTS"),
        isFreeGift,
        category: backendItem?.category || backendItem?.type || "",
        estDelivery: backendItem?.estDelivery || null,
        leadTime: backendItem?.leadTime || 12,
        availableSizes: backendItem?.availableSizes || [],
        // Which dashboard rules' "Exclusions" cover this line. Tagged by the
        // backend because the browser has no view of a product's collections
        // — without it the cart keeps offering a discount the server will
        // refuse. This object is a whitelist, so it has to be named here.
        excludedFromRuleIds: backendItem?.excludedFromRuleIds || [],

        // Dynamic metal / diamond attributes from backend cart
        goldWeight: backendItem?.goldWeight || 0,
        goldPrice: backendItem?.goldPrice || 0,
        goldPricePerGram: backendItem?.goldPricePerGram || 0,
        makingCharges: backendItem?.makingCharges || 0,
        makingDiscountPercent: backendItem?.makingDiscountPercent || 0,
        diamondCharges: backendItem?.diamondCharges || 0,
        gst: backendItem?.gst || 0,
        finalPrice: backendItem?.finalPrice || 0,
        diamondTotalPcs: backendItem?.diamondTotalPcs || 0,
        engraving: backendItem?.engraving || "",
        engravingText: backendItem?.engravingText || "",
        engravingFont: backendItem?.engravingFont || "",
        giftText: backendItem?.giftText || "",
        color: backendItem?.color || fallbackColor || shopifyColor || null,
        karat: backendItem?.karat || fallbackKarat || null,
        size: backendItem?.size || shopifySize || parsedTitle,
        variantOptions: backendItem?.variantOptions || [],
        properties: mergedProperties,
      };
    }) || [];

  // Deduplicate free gifts (restrict to 1 claim) and identical items
  const seenFreeGifts = new Set();
  const seenVariants = new Set();
  const duplicateLineIds = [];
  
  items = items.filter(item => {
    if (item.isFreeGift) {
      if (seenFreeGifts.has(item.variantId)) {
        duplicateLineIds.push(item.lineId);
        return false;
      }
      seenFreeGifts.add(item.variantId);
      item.quantity = Math.max(1, Number(item.quantity || 1));
    } else {
      // Basic deduplication for identical UI line items (if no custom properties)
      const propKeys = Object.keys(item.properties || {}).filter(k => !k.startsWith('_'));
      if (propKeys.length === 0) {
        if (seenVariants.has(item.variantId)) {
          // If we see it again, just add to the quantity of the first one
          const existing = items.find(i => i.variantId === item.variantId && !i.isFreeGift);
          if (existing) {
            existing.quantity += item.quantity;
            duplicateLineIds.push(item.lineId);
            return false;
          }
        }
        seenVariants.add(item.variantId);
      }
    }
    return true;
  });

  // FORCE INCLUSION of missing backend items to avoid ghost cart items mismatch
  if (backendCart?.items?.length > 0) {
    backendCart.items.forEach(bItem => {
      const bVarId = String(bItem.variantId).toLowerCase().split('?')[0];
      const foundInShopify = items.find(sItem => {
        const sVarId = String(sItem.variantId).toLowerCase().split('?')[0];
        return bVarId === sVarId || bVarId.includes(sVarId) || sVarId.includes(bVarId);
      });

      if (!foundInShopify) {
        items.push({
          lineId: "backend_only_" + Math.random().toString(36).substr(2, 9),
          variantId: bItem.variantId,
          quantity: bItem.quantity,
          title: bItem.title || bItem.productName || "Product",
          variantTitle: bItem.variantTitle || "",
          handle: bItem.handle || "",
          tags: bItem.tags || [],
          sku: bItem.sku || "",
          price: Number(bItem.finalPrice || bItem.price || 0),
          comparePrice: bItem.originalPrice || null,
          image: bItem.image || "",
          altText: bItem.title,
          productId: bItem.productId || bItem.id,
          inStock: bItem.inStock !== undefined ? bItem.inStock : true,
          orderStatus: bItem.orderStatus || (bItem.inStock === false || bItem.inStock === "false" ? "MTO" : "RTS"),
          isFreeGift: bItem.isFreeGift || false,
          category: bItem.category || bItem.type || "",
          goldWeight: bItem.goldWeight || 0,
          goldPrice: bItem.goldPrice || 0,
          goldPricePerGram: bItem.goldPricePerGram || 0,
          makingCharges: bItem.makingCharges || 0,
          makingDiscountPercent: bItem.makingDiscountPercent || 0,
          diamondCharges: bItem.diamondCharges || 0,
          gst: bItem.gst || 0,
          finalPrice: bItem.finalPrice || 0,
          diamondTotalPcs: bItem.diamondTotalPcs || 0,
          engraving: bItem.engraving || "",
          engravingText: bItem.engravingText || "",
          engravingFont: bItem.engravingFont || "",
          giftText: bItem.giftText || "",
          color: bItem.color || null,
          karat: bItem.karat || null,
          size: bItem.size || null,
          variantOptions: bItem.variantOptions || [],
          properties: bItem.properties || {},
          _backendOnly: true,
        });
      }
    });
  }

  // Recalculate totals locally
  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const totalAmount = items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 1)), 0);

  return {
    id: cart?.id || "local_cart",
    checkoutUrl: cart?.checkoutUrl || "",
    items,
    totalQuantity,
    totalAmount,
    duplicateLineIds,
    // Drawer-gated automatic product discounts currently eligible for this
    // cart (lib/cartPricing.js:repriceItems on the backend) — the claim/
    // unclaim buttons (FreeGiftReward's discount banner) read this.
    activeDiscounts: backendCart?.activeDiscounts || [],
  };
};

// Module-level variable to track ongoing sync to prevent concurrent double-syncs
let ongoingSyncPromise = null;

export const fetchCart = createAsyncThunk(
  "cart/fetchCart",
  async (params = {}, { getState }) => {
    const userId = params?.userId || getState().user?.user?.id || null;
    const context = params?.context || DEFAULT_CONTEXT;
    let cartId = getCartId();
    
    // If there's an ongoing sync, wait for it instead of starting a new one
    // this prevents double-adding in React StrictMode (dev) or rapid transitions
    if (ongoingSyncPromise) {
      await ongoingSyncPromise;
    }

    const sessionId = getSessionId();
    const backendPromise = apiFetch(`/api/cart/get?userId=${userId || ""}&sessionId=${sessionId || ""}&context=${context}`)
      .catch(e => {
        console.error("fetchCart backend error:", e);
        return null;
      });

    const shopifyPromise = cartId ? shopifyStorefrontFetch(CART_QUERY, { cartId }) : Promise.resolve(null);
    // Fetch gift tiers concurrently to prevent UI delay in FreeGiftReward
    const settingsPromise = apiFetch("/api/settings/silver-bracelet", { suppressErrorLog: true }).catch(() => null);

    let [data, backendCart, settingsData] = await Promise.all([shopifyPromise, backendPromise, settingsPromise]);
    if (settingsData?.tiers) {
      setCachedFreeGiftTiers(settingsData.tiers);
    }
    
    // Heal stale cart if shopifyPromise returned nothing but we had a cartId
    if (cartId && !data?.cart) {
      console.warn("[fetchCart] Cart ID not found on Shopify, clearing...");
      localStorage.removeItem("shopify_cart_id");
      cartId = null;
    }

    // Drop lines the shopper removed in the mobile app. Left in place they show here, and the
    // auto-heal below (or the next login merge) copies them back into the backend and the app.
    if (cartId && data?.cart) {
      const appRemovedLineIds = getAppRemovedLineIds(data.cart, backendCart);
      if (appRemovedLineIds.length > 0) {
        try {
          await shopifyStorefrontFetch(CART_LINES_REMOVE_MUTATION, { cartId, lineIds: appRemovedLineIds });
          const refreshed = await shopifyStorefrontFetch(CART_QUERY, { cartId });
          if (refreshed?.cart) data = refreshed;
        } catch (err) {
          console.error("[fetchCart] Failed to drop app-removed lines from Shopify cart:", err);
        }
        // Even if Shopify kept them, never show or re-sync these lines.
        data = withoutCartLines(data, appRemovedLineIds);
      }
    }

    // Auto-restore Shopify cart if we have backend items but no cartId
    if (!cartId && backendCart?.items?.length > 0) {
      console.log("[fetchCart] Missing Shopify Cart but backend has items. Restoring Shopify Cart...");
      try {
        const lines = backendCart.items.map(item => ({
          merchandiseId: toShopifyGid(item.variantId, "ProductVariant"),
          quantity: item.quantity
        }));
        const createData = await shopifyStorefrontFetch(CART_CREATE_MUTATION, { input: { lines } });
        const newCart = createData?.cartCreate?.cart;
        if (newCart) {
          setCartId(newCart.id);
          cartId = newCart.id;
          data = await shopifyStorefrontFetch(CART_QUERY, { cartId });
        }
      } catch (err) {
        console.error("[fetchCart] Failed to restore Shopify cart from backend:", err);
      }
    }
    
    // Auto-heal/sync backend cart from storefront lines if backend cart has no items
    let finalBackendCart = backendCart;
    if (data?.cart?.lines?.edges?.length > 0 && (!backendCart || !backendCart.items || backendCart.items.length === 0)) {
      try {
        console.log("[fetchCart] Storefront cart has items but backend is empty. Syncing...");
        const itemsToSync = data.cart.lines.edges.map(({ node }) => ({
          variantId: node.merchandise.id,
          productId: node.merchandise.product.id,
          quantity: node.quantity,
          price: Number(node.merchandise.price.amount),
          variantTitle: node.merchandise.title,
          title: node.merchandise.product.title,
          sku: node.merchandise.sku || "",
          image: node.merchandise.image?.url || "",
          handle: node.merchandise.product.handle || "",
        }));

        finalBackendCart = await apiFetch("/api/cart/sync", {
          method: "POST",
          body: JSON.stringify({
            userId,
            sessionId,
            context,
            items: itemsToSync
          })
        });
        console.log("[fetchCart] Dynamic sync complete:", finalBackendCart);
      } catch (syncErr) {
        console.error("[fetchCart] Dynamic sync failed:", syncErr);
      }
    } else if (finalBackendCart?.items?.length > 0 && cartId) {
      // Bidirectional Sync: If MongoDB has items missing in Shopify, sync them to Shopify.
      // This happens after login when items from other devices/sessions need to be restored.
      const shopifyLines = data?.cart?.lines?.edges || [];
      const shopifyVariants = new Map(
        shopifyLines.map(e => [e.node.merchandise.id.toLowerCase(), e.node.quantity])
      );
      
      const missingInShopify = finalBackendCart.items.filter(item => {
        const vid = toShopifyGid(item.variantId, "ProductVariant").toLowerCase();
        const existingQty = shopifyVariants.get(vid) || 0;
        // Only add if it's completely missing or has a lower quantity in Shopify (merged state)
        return existingQty < item.quantity;
      });

      if (missingInShopify.length > 0) {
        console.log("[fetchCart] MongoDB items missing or higher quantity in Shopify. Syncing...", missingInShopify);
        
        // Wrap the sync in a promise to prevent concurrent runs
        ongoingSyncPromise = (async () => {
          try {
            // We use CART_LINES_ADD_MUTATION which adds to existing quantity.
            // If the item exists but has lower quantity, we only add the difference.
            const linesToAdd = missingInShopify.map(item => {
              const vid = toShopifyGid(item.variantId, "ProductVariant").toLowerCase();
              const existingQty = shopifyVariants.get(vid) || 0;
              
              // Add the difference in quantity
              const diff = item.quantity > existingQty ? item.quantity - existingQty : 0;
              
              return {
                merchandiseId: toShopifyGid(item.variantId, "ProductVariant"),
                quantity: diff
              };
            }).filter(l => l.quantity > 0);

            if (linesToAdd.length > 0) {
              await shopifyStorefrontFetch(CART_LINES_ADD_MUTATION, {
                cartId,
                lines: linesToAdd
              });
            }
          } catch (err) {
            console.error("[fetchCart] MongoDB -> Shopify sync failed:", err);
          } finally {
            ongoingSyncPromise = null;
          }
        })();

        await ongoingSyncPromise;
        
        // Re-fetch Shopify cart to get updated state
        const updatedShopifyData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
        if (updatedShopifyData?.cart) {
          const mappedState = mapShopifyCart(updatedShopifyData.cart, finalBackendCart);
          
          // 5. Aggressive cleanup of dropped duplicates from Shopify and Backend
          if (mappedState.duplicateLineIds && mappedState.duplicateLineIds.length > 0) {
            console.warn("[fetchCart] Cleaning up duplicates:", mappedState.duplicateLineIds);
            shopifyStorefrontFetch(CART_LINES_REMOVE_MUTATION, {
              cartId: updatedShopifyData.cart.id,
              lineIds: mappedState.duplicateLineIds
            }).catch(err => console.error("Failed to clean duplicate Shopify lines", err));
            
            // Ensure backend removes them too (fire and forget)
            if (userId) {
              const dupVariants = finalBackendCart?.items
                ?.filter(i => mappedState.duplicateLineIds.includes(i.lineId))
                ?.map(i => i.variantId) || [];
              if (dupVariants.length > 0) {
                dupVariants.forEach(vId => {
                  apiFetch("/api/cart/remove", {
                    method: "POST",
                    body: JSON.stringify({ userId, sessionId, variantId: vId, context })
                  }).catch(()=>{});
                });
              }
            }
          }

          // 6. Aggressive cleanup of excess quantities in Shopify (e.g. Free Gifts > 1)
          const linesToUpdate = [];
          mappedState.items.forEach(mappedItem => {
            const shopifyNode = updatedShopifyData.cart.lines.edges.find(e => e.node.id === mappedItem.lineId)?.node;
            if (shopifyNode && shopifyNode.quantity > mappedItem.quantity) {
              linesToUpdate.push({
                id: mappedItem.lineId,
                quantity: mappedItem.quantity
              });
            }
          });
          
          if (linesToUpdate.length > 0) {
            console.warn("[fetchCart] Reducing excess Shopify quantities:", linesToUpdate);
            shopifyStorefrontFetch(CART_LINES_UPDATE_MUTATION, {
              cartId: updatedShopifyData.cart.id,
              lines: linesToUpdate
            }).catch(err => console.error("Failed to reduce excess Shopify quantities", err));
          }

          return { ...mappedState, settingsData };
        }
      }
    }
    const mappedState = mapShopifyCart(data?.cart, finalBackendCart);
    
    // 5. Aggressive cleanup of dropped duplicates from Shopify and Backend
    if (mappedState.duplicateLineIds && mappedState.duplicateLineIds.length > 0 && cartId) {
      console.warn("[fetchCart] Main return cleaning up duplicates:", mappedState.duplicateLineIds);
      shopifyStorefrontFetch(CART_LINES_REMOVE_MUTATION, {
        cartId,
        lineIds: mappedState.duplicateLineIds
      }).catch(err => console.error("Failed to clean duplicate Shopify lines", err));
      
      if (userId) {
        const dupVariants = finalBackendCart?.items
          ?.filter(i => mappedState.duplicateLineIds.includes(i.lineId))
          ?.map(i => i.variantId) || [];
        if (dupVariants.length > 0) {
          dupVariants.forEach(vId => {
            apiFetch("/api/cart/remove", {
              method: "POST",
              body: JSON.stringify({ userId, sessionId, variantId: vId, context })
            }).catch(()=>{});
          });
        }
      }
    }
    
    return { ...mappedState, settingsData };
  }
);

export const updateCartAttributes = createAsyncThunk(
  "cart/updateCartAttributes",
  async ({ attributes }) => {
    const cartId = getCartId();
    if (!cartId || !attributes) return;

    await shopifyStorefrontFetch(CART_ATTRIBUTES_UPDATE_MUTATION, {
      cartId,
      attributes
    });
  }
);

export const addToCart = createAsyncThunk(
  "cart/addToCart",
  async (args, { rejectWithValue, getState, dispatch }) => {
    const { userId, product, products, context = DEFAULT_CONTEXT } = args || {};
    const state = getState();
    const finalUserId = userId || state.user?.user?.id || null;
    const sessionId = getSessionId();
    let cartId = getCartId();
    
    // Support multiple formats: 
    // 1. { products: [...] }
    // 2. { product: { ... } }
    // 3. { variantId: ..., ... } (unwrapped product)
    let productsToAdd = [];
    if (products && Array.isArray(products)) {
      productsToAdd = products;
    } else if (product) {
      productsToAdd = [product];
    } else if (args && (args.variantId || args.id || args.shopifyVariantId)) {
      // If args itself looks like a product (has variantId/id), use it
      productsToAdd = [args];
    }

    // Filter out any potential undefined/null items
    productsToAdd = productsToAdd.filter(Boolean);
    
    // Check if item is already in cart and is in-stock
    const existingItems = state.cart?.items || [];
    productsToAdd = productsToAdd.filter(p => {
      const rawId = p.shopifyVariantId || p.variantId || p.id;
      const targetGid = toShopifyGid(rawId, "ProductVariant").toLowerCase();
      
      const existsInCart = existingItems.some(item => 
        item.variantId && toShopifyGid(item.variantId, "ProductVariant").toLowerCase() === targetGid
      );
      
      const isInstock = p.inStock !== undefined ? p.inStock : true;
      
      if (existsInCart && isInstock) {
        return false;
      }
      return true;
    });

    if (productsToAdd.length === 0) return state.cart;

    const lines = productsToAdd.map(p => {
      const rawId = p.shopifyVariantId || p.variantId || p.id;
      const attributes = p.properties ? Object.entries(p.properties).map(([key, value]) => ({
        key,
        value: String(value)
      })) : [];

      if (p.isFreeGift) {
        attributes.push({ key: "_is_free_gift", value: "true" });
        attributes.push({ key: "is_free_gift", value: "true" });
      }

      return {
        merchandiseId: toShopifyGid(rawId, "ProductVariant"),
        quantity: p.quantity || 1,
        attributes
      };
    });

    // 1. Shopify Storefront Mutation
    let shopifyCartData = null;
    if (!cartId) {
      const data = await shopifyStorefrontFetch(CART_CREATE_MUTATION, {
        input: { lines }
      });
      
      const userErrors = data?.cartCreate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        console.error("Shopify cartCreate UserErrors:", userErrors);
        return rejectWithValue(userErrors[0].message);
      }

      const newCart = data?.cartCreate?.cart;
      if (newCart) {
        setCartId(newCart.id);
        const fullData = await shopifyStorefrontFetch(CART_QUERY, { cartId: newCart.id });
        shopifyCartData = fullData?.cart;
      }
    } else {
      let retries = 3;
      let delayMs = 500;
      
      while (retries >= 0) {
        let data = await shopifyStorefrontFetch(CART_LINES_ADD_MUTATION, {
          cartId,
          lines
        });

        let userErrors = data?.cartLinesAdd?.userErrors || [];
        
        // If conflict, retry with jitter
        const isConflict = userErrors.some(e => e.code === "CONFLICT" || e.message.includes("conflicted"));
        if (isConflict && retries > 0) {
          const jitter = Math.floor(Math.random() * 200);
          console.warn(`[addToCart] User-level conflict detected, retrying in ${delayMs + jitter}ms...`);
          await new Promise(r => setTimeout(r, delayMs + jitter));
          retries--;
          delayMs *= 2;
          continue;
        }

        // If cart not found, clear ID and try to create a new one instead of failing
        if (userErrors.some(e => e.message.includes("not found") || e.code === "NOT_FOUND")) {
          console.warn("[addToCart] Cart ID stale, creating new cart...");
          localStorage.removeItem("shopify_cart_id");
          const newData = await shopifyStorefrontFetch(CART_CREATE_MUTATION, {
            input: { lines }
          });
          const newCart = newData?.cartCreate?.cart;
          if (newCart) {
            setCartId(newCart.id);
            const fullData = await shopifyStorefrontFetch(CART_QUERY, { cartId: newCart.id });
            shopifyCartData = fullData?.cart;
            break;
          } else {
            const createErrors = newData?.cartCreate?.userErrors;
            return rejectWithValue(createErrors?.[0]?.message || "Failed to create new cart");
          }
        } else if (userErrors.length > 0) {
          console.error("Shopify cartLinesAdd UserErrors:", userErrors);
          return rejectWithValue(userErrors[0].message);
        } else {
          const fullData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
          shopifyCartData = fullData?.cart;
          break;
        }
      }
    }

    // After adding to cart, check if we have a BYJ image to sync as a cart attribute
    const byjProduct = productsToAdd.find(p => p.properties?.['byj_image'] || p.properties?.['_byj_preview']);
    if (byjProduct && shopifyCartData?.id) {
       const img = byjProduct.properties['byj_image'] || byjProduct.properties['_byj_preview'];
       if (img) {
         dispatch(updateCartAttributes({
           attributes: [
             { key: "byj_image", value: img },
             { key: "custom.byj_image", value: img },
             { key: "metafield:custom.byj_image", value: img },
             { key: "_byj_image", value: img },
             { key: "Preview Image", value: img }
           ]
         }));
       }
    }

    // 2. Parallel Fastify Backend Call
    let backendCart = null;
    try {
      // If adding multiple, we might need a batch endpoint, but for now we loop or send the first one
      // For BYJ, the backend might handle the "main" item. 
      // Let's assume the backend cart can handle a batch if we send it correctly or just sync later.
      backendCart = await apiFetch("/api/cart/add", {
        method: "POST",
        suppressErrorLog: true,
        body: JSON.stringify({
          userId: finalUserId,
          sessionId,
          context,
          nitroId: typeof window !== 'undefined' && window.nitro?.NITRO_ID ? window.nitro.NITRO_ID : null,
          products: productsToAdd.map(p => ({
            ...p,
            variantId: toShopifyGid(p.shopifyVariantId || p.variantId || p.id, "ProductVariant"),
            price: Number(p.finalPrice || p.price || 0),
            finalPrice: Number(p.finalPrice || p.price || 0),
            quantity: p.quantity || 1
          })),
          // Fallback for single product
          product: {
            ...productsToAdd[0],
            variantId: toShopifyGid(productsToAdd[0].shopifyVariantId || productsToAdd[0].variantId || productsToAdd[0].id, "ProductVariant"),
            price: Number(productsToAdd[0].finalPrice || productsToAdd[0].price || 0),
            finalPrice: Number(productsToAdd[0].finalPrice || productsToAdd[0].price || 0),
            quantity: productsToAdd[0].quantity || 1
          }
        })
      });
    } catch (e) {
      console.warn("[addToCart] Backend Cart update failed:", e);
    }

    if (shopifyCartData) {
      // Track add to cart for search analytics
      productsToAdd.forEach(p => {
        trackSearchAddToCart(String(p.shopifyVariantId || p.variantId || p.id).split('/').pop(), p.quantity || 1);
      });
      return mapShopifyCart(shopifyCartData, backendCart);
    }
    
    return rejectWithValue("Failed to add to cart");
  }
);

export const removeFromCart = createAsyncThunk(
  "cart/removeFromCart",
  async ({ userId, lineId, context = DEFAULT_CONTEXT }, { getState }) => {
    const finalUserId = userId || getState().user?.user?.id || null;
    const sessionId = getSessionId();
    const cartId = getCartId();
    if (!cartId || !lineId) return { items: [], totalQuantity: 0, totalAmount: 0, context };

    let targetLineId = lineId;

    // Check if the lineId passed is actually a variantId or productId
    const state = getState();
    const items = state.cart?.items || [];

    let variantId = null;

    const foundItem = items.find(item => 
      item.lineId === lineId ||
      item.variantId === lineId || 
      item.productId === lineId ||
      (item.variantId && item.variantId.toString().toLowerCase().includes(lineId.toString().toLowerCase())) ||
      (lineId && lineId.toString().toLowerCase().includes(item.variantId.toString().toLowerCase()))
    );

    if (foundItem) {
      targetLineId = foundItem.lineId;
      variantId = foundItem.variantId;
    }

    // 1. Shopify storefront remove
    if (!targetLineId.startsWith("backend_only_")) {
      let data = await shopifyStorefrontFetch(CART_LINES_REMOVE_MUTATION, {
        cartId,
        lineIds: [targetLineId]
      });

      // Heal stale cart
      const userErrors = data?.cartLinesRemove?.userErrors || [];
      if (!data || userErrors.some(e => e.message.includes("not found") || e.code === "NOT_FOUND")) {
        localStorage.removeItem("shopify_cart_id");
        return { items: [], totalQuantity: 0, totalAmount: 0, context };
      }
    }

    // 2. Fastify backend remove
    let backendCart = null;
    if (variantId) {
      try {
        backendCart = await apiFetch("/api/cart/remove", {
          method: "POST",
          body: JSON.stringify({
            userId: finalUserId,
            sessionId,
            variantId,
            context
          })
        });
      } catch (e) {
        console.error("removeFromCart backend error:", e);
      }
    }

    const finalData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
    return mapShopifyCart(finalData?.cart, backendCart);
  }
);

export const removeMultipleFromCart = createAsyncThunk(
  "cart/removeMultipleFromCart",
  async ({ userId, lineIds, variantIds, context = DEFAULT_CONTEXT }, { getState }) => {
    const finalUserId = userId || getState().user?.user?.id || null;
    const sessionId = getSessionId();
    const cartId = getCartId();
    if (!cartId || !lineIds || lineIds.length === 0) {
      const data = await shopifyStorefrontFetch(CART_QUERY, { cartId });
      return mapShopifyCart(data?.cart);
    }

    // 1. Shopify storefront remove (supports bulk)
    const validLineIds = lineIds.filter(id => !id.startsWith("backend_only_"));
    if (validLineIds.length > 0) {
      let data = await shopifyStorefrontFetch(CART_LINES_REMOVE_MUTATION, {
        cartId,
        lineIds: validLineIds
      });

      // Heal stale cart
      const userErrors = data?.cartLinesRemove?.userErrors || [];
      if (!data || userErrors.some(e => e.message.includes("not found") || e.code === "NOT_FOUND")) {
        localStorage.removeItem("shopify_cart_id");
        return { items: [], totalQuantity: 0, totalAmount: 0, context };
      }
    }

    // 2. Fastify backend remove (sequential to avoid backend race conditions if any)
    let backendCart = null;
    if (variantIds && variantIds.length > 0) {
      for (const vId of variantIds) {
        try {
          backendCart = await apiFetch("/api/cart/remove", {
            method: "POST",
            body: JSON.stringify({
              userId: finalUserId,
              sessionId,
              variantId: vId,
              context
            })
          });
        } catch (e) {
          console.error("removeMultipleFromCart backend error:", e);
        }
      }
    }

    const finalData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
    return mapShopifyCart(finalData?.cart, backendCart);
  }
);

export const updateCartItem = createAsyncThunk(
  "cart/updateCartItem",
  async ({ userId, lineId, currentVariantId, nextVariantId, quantity, size, price, finalPrice, variantTitle, inStock, sku, goldWeight, diamondTotalPcs, diamondCarat, leadTime, estDelivery, context = DEFAULT_CONTEXT }, { getState }) => {
    const finalUserId = userId || getState().user?.user?.id || null;
    const sessionId = getSessionId();
    const cartId = getCartId();
    const lookupId = lineId || currentVariantId;
    if (!cartId || !lookupId) return { items: [], totalQuantity: 0, totalAmount: 0, context };

    let targetLineId = lookupId;
    let resolvedVariantId = currentVariantId || null;

    // Check if the lookupId passed is actually a variantId or productId or lineId
    const state = getState();
    const items = state.cart?.items || [];

    const foundItem = items.find(item => 
      item.lineId === lookupId ||
      item.variantId === lookupId || 
      item.productId === lookupId ||
      (item.variantId && item.variantId.toString().toLowerCase().includes(lookupId.toString().toLowerCase())) ||
      (lookupId && lookupId.toString().toLowerCase().includes(item.variantId.toString().toLowerCase()))
    );

    if (foundItem) {
      targetLineId = foundItem.lineId;
      resolvedVariantId = foundItem.variantId;
    }

    // 1. Shopify Storefront update
    const lineUpdate = { id: targetLineId };
    if (quantity !== undefined) lineUpdate.quantity = quantity;
    if (nextVariantId) lineUpdate.merchandiseId = toShopifyGid(nextVariantId, "ProductVariant");

    let data = await shopifyStorefrontFetch(CART_LINES_UPDATE_MUTATION, {
      cartId,
      lines: [lineUpdate]
    });

    // Heal stale cart
    const userErrors = data?.cartLinesUpdate?.userErrors || [];
    if (!data || userErrors.some(e => e.message.includes("not found") || e.code === "NOT_FOUND")) {
      localStorage.removeItem("shopify_cart_id");
      return { items: [], totalQuantity: 0, totalAmount: 0, context };
    }

    // 2. Fastify backend update
    let backendCart = null;
    if (resolvedVariantId) {
      try {
        backendCart = await apiFetch("/api/cart/update", {
          method: "POST",
          body: JSON.stringify({
            userId: finalUserId,
            sessionId,
            currentVariantId: resolvedVariantId,
            nextVariantId,
            quantity,
            size,
            price,
            finalPrice,
            variantTitle,
            inStock,
            sku,
            goldWeight,
            diamondTotalPcs,
            diamondCarat,
            leadTime,
            estDelivery,
            context
          })
        });
      } catch (e) {
        console.error("updateCartItem backend error:", e);
      }
    }

    const finalData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
    return mapShopifyCart(finalData?.cart, backendCart);
  }
);

// Module-level, not Redux state — de-dupes concurrent mergeCart calls for the
// same login. Four different components each call mergeCart on their own
// successful login (LoginForm, RegisterForm, OtpSpinAuth, CheckoutAuthForm);
// if a single login event reaches more than one of these —
// plausible around the checkout auth gate, which can render alongside the
// global header — two concurrent merges can each read the guest cart before
// the other's write lands, producing a duplicate line for whatever the guest
// cart held (the backend's /api/cart/merge is a read-modify-write, not
// atomic). The backend now self-heals any duplicate that slips through
// regardless of cause, but this stops the double call at its source instead
// of relying on that safety net.
let mergeCartInFlight = null;

export const mergeCart = createAsyncThunk(
  "cart/mergeCart",
  async ({ userId, context = DEFAULT_CONTEXT } = {}, { dispatch, getState }) => {
    if (mergeCartInFlight) return mergeCartInFlight;

    const run = async () => {
    const finalUserId = userId || getState().user?.user?.id || null;
    const sessionId = getSessionId();
    const cartId = getCartId();

    // Step 1: Merge MongoDB guest cart into user cart
    if (finalUserId && sessionId) {
      try {
        await apiFetch("/api/cart/merge", {
          method: "POST",
          body: JSON.stringify({
            userId: finalUserId,
            sessionId,
            context
          })
        });
      } catch (e) {
        console.error("mergeCart backend error:", e);
      }
    }

    // Step 2: If there's a Shopify storefront cart, sync its lines into the user's
    // MongoDB cart so all items (from any source) are present for checkout.
    // This handles the case where guest added items via Shopify cart only.
    if (finalUserId && cartId) {
      try {
        const shopifyData = await shopifyStorefrontFetch(CART_QUERY, { cartId });
        const shopifyLines = shopifyData?.cart?.lines?.edges || [];
        if (shopifyLines.length > 0) {
          const itemsToSync = shopifyLines.map(({ node }) => ({
            variantId: node.merchandise.id,
            productId: node.merchandise.product.id,
            quantity: node.quantity,
            price: Number(node.merchandise.price.amount),
            finalPrice: Number(node.merchandise.price.amount),
            variantTitle: node.merchandise.title,
            title: node.merchandise.product.title,
            sku: node.merchandise.sku || "",
            image: node.merchandise.image?.url || "",
            handle: node.merchandise.product.handle || "",
          }));

          // Sync Shopify cart items into user's MongoDB cart (merging, not replacing)
          await apiFetch("/api/cart/sync", {
            method: "POST",
            body: JSON.stringify({
              userId: finalUserId,
              sessionId,
              context,
              items: itemsToSync
            })
          }).catch(e => console.error("mergeCart Shopify sync error:", e));
        }
      } catch (e) {
        console.error("mergeCart Shopify fetch error:", e);
      }
    }

    // Step 3: Fetch the final merged cart state
    const result = await dispatch(fetchCart({ userId: finalUserId, context })).unwrap();
    return result;
    };

    mergeCartInFlight = run().finally(() => {
      mergeCartInFlight = null;
    });
    return mergeCartInFlight;
  }
);

export const repriceCartForCheckout = createAsyncThunk(
  "cart/repriceCartForCheckout",
  async ({ userId, context = DEFAULT_CONTEXT } = {}, { dispatch, getState }) => {
    const finalUserId = userId || getState().user?.user?.id || null;
    const sessionId = getSessionId();

    // Call backend recalculation endpoint. It re-prices the stored cart against
    // the live metal rates and reports whether anything moved — the fetchCart
    // below will find the prices already settled, so this is the only place the
    // change is observable.
    let pricesChanged = false;
    let stockChanged = false;
    let flippedToMto = [];
    try {
      const repriced = await apiFetch("/api/cart/checkout", {
        method: "POST",
        body: JSON.stringify({
          userId: finalUserId,
          sessionId,
          context
        })
      });
      pricesChanged = Boolean(repriced?.pricesChanged);
      stockChanged = Boolean(repriced?.stockChanged);
      flippedToMto = Array.isArray(repriced?.flippedToMto) ? repriced.flippedToMto : [];
    } catch (e) {
      console.error("repriceCartForCheckout backend error:", e);
    }

    const result = await dispatch(fetchCart({ userId: finalUserId, context })).unwrap();
    return { ...result, pricesChanged, stockChanged, flippedToMto };
  }
);

const initialState = {
  items: [],
  totalQuantity: 0,
  totalAmount: 0,
  // `appliedCoupons` is the source of truth — a cart can hold two offers at
  // once when they cover different metals (see canCombineOffers).
  // `appliedCoupon` is a denormalised "first one" for the many call sites
  // that only ever need a single code to display; every reducer that writes
  // one writes the other, so the two cannot drift.
  appliedCoupons: [],
  appliedCoupon: null,
  nectorPoints: null, // { coin_value: 0, fiat_value: 0, points_label: "" }
  isCartOpen: false,
  loading: false,
  error: null,
  giftTiersConfig: null,
  activeDiscounts: [],
};

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    clearCart: (state) => {
      state.items = [];
      state.totalQuantity = 0;
      state.totalAmount = 0;
      state.appliedCoupons = [];
      state.appliedCoupon = null;
      state.nectorPoints = null;

      // Clear local storage to prevent cart resurrection from Shopify/Backend sync
      if (typeof window !== "undefined") {
        localStorage.removeItem("shopify_cart_id");
        localStorage.removeItem("checkout_selection");
        localStorage.removeItem("checkoutBillingAddressSelection");
      }
    },
    setGiftTiersConfig: (state, action) => {
      state.giftTiersConfig = action.payload;
      if (action.payload?.tiers) {
        setCachedFreeGiftTiers(action.payload.tiers);
      }
    },
    applyCoupon: (state, action) => {
      // Replaces whatever was applied — the one-coupon-at-a-time default.
      state.appliedCoupons = action.payload ? [action.payload] : [];
      state.appliedCoupon = state.appliedCoupons[0] || null;
      // Coins and a coupon are mutually exclusive unless staff ticked
      // "Lucira Coins applicable" on this discount in the dashboard.
      if (!action.payload?.coinsApplicable) state.nectorPoints = null;
    },
    // Adds alongside what's already applied. Callers must have cleared this
    // with canCombineOffers first — the reducer has no view of cart totals,
    // so it can't check the rule itself. Re-applying the same code replaces
    // that entry rather than duplicating it.
    addCoupon: (state, action) => {
      if (!action.payload?.code) return;
      const code = String(action.payload.code).toUpperCase();
      const rest = (state.appliedCoupons || []).filter(
        (c) => String(c?.code || "").toUpperCase() !== code
      );
      state.appliedCoupons = [...rest, action.payload];
      state.appliedCoupon = state.appliedCoupons[0] || null;
      if (!action.payload.coinsApplicable) state.nectorPoints = null;
    },
    // No payload clears every applied coupon (the long-standing behaviour);
    // a code string removes just that one, leaving any combined partner.
    removeCoupon: (state, action) => {
      const code = typeof action?.payload === "string" ? action.payload.toUpperCase() : null;
      state.appliedCoupons = code
        ? (state.appliedCoupons || []).filter((c) => String(c?.code || "").toUpperCase() !== code)
        : [];
      state.appliedCoupon = state.appliedCoupons[0] || null;
    },
    applyPoints: (state, action) => {
      state.nectorPoints = action.payload;
      // Redeeming coins drops every coupon unless each one allowed coins.
      const kept = (state.appliedCoupons || []).filter((c) => c?.coinsApplicable);
      state.appliedCoupons = kept;
      state.appliedCoupon = kept[0] || null;
    },
    removePoints: (state) => {
      state.nectorPoints = null;
    },
    openCart: (state) => {
      state.isCartOpen = true;
    },
    closeCart: (state) => {
      state.isCartOpen = false;
    },
    toggleCart: (state) => {
      state.isCartOpen = !state.isCartOpen;
    },
  },
  extraReducers: (builder) => {
    builder
      // Clear cart on global logout
      .addCase("user/logout", (state, action) => {
        // If the logout was due to session expiry (401), preserve the local cart
        // so the user isn't redirected away from checkout and can seamlessly log back in.
        if (action.payload?.isSessionExpired) {
          return;
        }

        state.items = [];
        state.totalQuantity = 0;
        state.totalAmount = 0;
        state.appliedCoupons = [];
        state.appliedCoupon = null;
        state.nectorPoints = null;
        state.error = null;

        // Clear local storage to prevent cart resurrection for new sessions
        if (typeof window !== "undefined") {
          localStorage.removeItem("shopify_cart_id");
          localStorage.removeItem("checkout_selection");
          localStorage.removeItem("checkoutBillingAddressSelection");
        }
      })
      .addCase(fetchCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCart.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
          state.activeDiscounts = action.payload.activeDiscounts || [];
          if (action.payload?.settingsData) {
            state.giftTiersConfig = action.payload.settingsData;
            if (action.payload.settingsData.tiers) {
              setCachedFreeGiftTiers(action.payload.settingsData.tiers);
            }
          }
        }
      })
      .addCase(fetchCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(addToCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(addToCart.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(addToCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
      })
      .addCase(removeFromCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(removeFromCart.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(removeFromCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      // removeMultipleFromCart
      .addCase(removeMultipleFromCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(removeMultipleFromCart.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(removeMultipleFromCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(updateCartItem.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateCartItem.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(updateCartItem.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(repriceCartForCheckout.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(repriceCartForCheckout.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(repriceCartForCheckout.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(mergeCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(mergeCart.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.items = action.payload.items || [];
          state.totalQuantity = action.payload.totalQuantity || 0;
          state.totalAmount = action.payload.totalAmount || 0;
        }
      })
      .addCase(mergeCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      });
  },
});

export const { 
  clearCart, 
  setGiftTiersConfig,
  applyCoupon, 
  addCoupon,
  removeCoupon, 
  applyPoints,
  removePoints,
  openCart, 
  closeCart, 
  toggleCart 
} = cartSlice.actions;
export default cartSlice.reducer;
