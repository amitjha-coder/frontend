const SHOP = "luciraonline";
const rawStore = process.env.NEXT_PUBLIC_SHOPIFY_STORE || SHOP;
const SHOP_DOMAIN = rawStore.includes(".") ? rawStore : `${rawStore}.myshopify.com`;

export async function shopifyStorefrontFetch(query, variables = {}, retries = 3, delayMs = 500) {
  let token = process.env.NEXT_PUBLIC_STOREFRONT_TOKEN;
  
  const isCustomerOrBlog = /customer|blog|article|address/i.test(query);
  if (isCustomerOrBlog && process.env.NEXT_PUBLIC_SHOPIFY_RW_STOREFRONT_TOKEN) {
    token = process.env.NEXT_PUBLIC_SHOPIFY_RW_STOREFRONT_TOKEN;
  }
  
  if (!token) {
    console.error("NEXT_PUBLIC_STOREFRONT_TOKEN is not defined");
    return null;
  }

  if (process.env.NODE_ENV === "development" && retries === 3) {
    console.log(`[shopifyStorefrontFetch] Fetching from ${SHOP_DOMAIN}`);
  }

  try {
    const res = await fetch(`https://${SHOP_DOMAIN}/api/2024-10/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": token,
      },
      body: JSON.stringify({ query, variables }),
    });

    const data = await res.json();

    if (data.errors) {
      const hasConflict = data.errors.some(e => e.extensions?.code === "CONFLICT");
      
      if (hasConflict && retries > 0) {
        // Add random jitter to delay to prevent concurrent retries from conflicting again
        const jitter = Math.floor(Math.random() * 200);
        const nextDelay = delayMs + jitter;
        
        console.warn(`[shopifyStorefrontFetch] Cart conflict detected. Retrying in ${nextDelay}ms... (${retries} retries left)`);
        await new Promise(resolve => setTimeout(resolve, nextDelay));
        return shopifyStorefrontFetch(query, variables, retries - 1, delayMs * 2);
      }

      if (process.env.NODE_ENV === "development") {
        console.error("[shopifyStorefrontFetch] GraphQL Errors:", JSON.stringify(data.errors, null, 2));
      }
      return null;
    }
    return data.data;
  } catch (err) {
    console.error("Shopify Storefront Fetch Error:", err);
    // On network failure, we could also retry, but CONFLICT is specifically what we want to solve
    if (retries > 0) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
      return shopifyStorefrontFetch(query, variables, retries - 1, delayMs * 2);
    }
    return null;
  }
}

/**
 * Ensures an ID is in Shopify Global ID (GID) format.
 * @param {string|number} id The ID to convert
 * @param {string} type The Shopify resource type (e.g., 'ProductVariant', 'Product', 'Cart')
 * @returns {string} The formatted GID
 */
export function toShopifyGid(id, type = "ProductVariant") {
  if (!id) return id;
  const stringId = String(id);
  if (stringId.startsWith("gid://shopify/")) return stringId;
  return `gid://shopify/${type}/${stringId}`;
}

/* ================= PRODUCT VARIANT PRICE (live PDP price fallback) ================= */

export const VARIANT_PRICE_QUERY = `
  query getVariantPrice($id: ID!) {
    node(id: $id) {
      ... on ProductVariant {
        id
        price { amount }
        compareAtPrice { amount }
      }
    }
  }
`;

/* ================= CART QUERIES & MUTATIONS ================= */

export const CART_QUERY = `
  query getCart($cartId: ID!) {
    cart(id: $cartId) {
      id
      checkoutUrl
      totalQuantity
      lines(first: 100) {
        edges {
          node {
            id
            quantity
            attributes {
              key
              value
            }
            merchandise {
              ... on ProductVariant {
                id
                title
                sku
                availableForSale
                currentlyNotInStock
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
                image { url altText }
                g2d: metafield(namespace: "custom", key: "g2d") { value }
                selectedOptions {
                  name
                  value
                }
                product {
                  id
                  title
                  handle
                  tags
                }
              }
            }
          }
        }
      }
      cost {
        totalAmount { amount currencyCode }
        subtotalAmount { amount currencyCode }
      }
    }
  }
`;

export const CART_CREATE_MUTATION = `
  mutation cartCreate($input: CartInput) {
    cartCreate(input: $input) {
      cart {
        id
        checkoutUrl
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CART_LINES_ADD_MUTATION = `
  mutation cartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
    cartLinesAdd(cartId: $cartId, lines: $lines) {
      cart {
        id
        totalQuantity
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CART_LINES_UPDATE_MUTATION = `
  mutation cartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
    cartLinesUpdate(cartId: $cartId, lines: $lines) {
      cart {
        id
        totalQuantity
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CART_LINES_REMOVE_MUTATION = `
  mutation cartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
    cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
      cart {
        id
        totalQuantity
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CART_ATTRIBUTES_UPDATE_MUTATION = `
  mutation cartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) {
    cartAttributesUpdate(cartId: $cartId, attributes: $attributes) {
      cart {
        id
        attributes {
          key
          value
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const CUSTOMER_QUERY = `
  query getCustomer($customerAccessToken: String!) {
    customer(customerAccessToken: $customerAccessToken) {
      id
      firstName
      lastName
      email
      phone
      defaultAddress {
        id
        address1
        address2
        city
        province
        zip
        country
      }
      addresses(first: 10) {
        edges {
          node {
            id
            address1
            address2
            city
            province
            zip
            country
          }
        }
      }
    }
  }
`;

export const CUSTOMER_ORDERS_QUERY = `
  query getCustomerOrders($customerAccessToken: String!, $first: Int!) {
    customer(customerAccessToken: $customerAccessToken) {
      orders(first: $first, reverse: true) {
        edges {
          node {
            id
            orderNumber
            processedAt
            financialStatus
            fulfillmentStatus
            totalPrice { amount currencyCode }
            lineItems(first: 10) {
              edges {
                node {
                  title
                  quantity
                  customAttributes {
                    key
                    value
                  }
                  variant {
                    id
                    image { url altText }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const ADDRESS_CREATE_MUTATION = `
  mutation customerAddressCreate($customerAccessToken: String!, $address: MailingAddressInput!) {
    customerAddressCreate(customerAccessToken: $customerAccessToken, address: $address) {
      customerAddress { id }
      customerUserErrors { field message }
    }
  }
`;

export const ADDRESS_UPDATE_MUTATION = `
  mutation customerAddressUpdate($customerAccessToken: String!, $id: ID!, $address: MailingAddressInput!) {
    customerAddressUpdate(customerAccessToken: $customerAccessToken, id: $id, address: $address) {
      customerAddress { id }
      customerUserErrors { field message }
    }
  }
`;

export const ADDRESS_DELETE_MUTATION = `
  mutation customerAddressDelete($customerAccessToken: String!, $id: ID!) {
    customerAddressDelete(customerAccessToken: $customerAccessToken, id: $id) {
      deletedCustomerAddressId
      customerUserErrors { field message }
    }
  }
`;

export const ADDRESS_DEFAULT_UPDATE_MUTATION = `
  mutation customerDefaultAddressUpdate($customerAccessToken: String!, $addressId: ID!) {
    customerDefaultAddressUpdate(customerAccessToken: $customerAccessToken, addressId: $addressId) {
      customer { id }
      customerUserErrors { field message }
    }
  }
`;

export const CUSTOMER_UPDATE_MUTATION = `
  mutation customerUpdate($customerAccessToken: String!, $customer: CustomerUpdateInput!) {
    customerUpdate(customerAccessToken: $customerAccessToken, customer: $customer) {
      customer {
        id
        firstName
        lastName
        email
        phone
      }
      customerUserErrors {
        field
        message
      }
    }
  }
`;


