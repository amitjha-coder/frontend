import { shopifyStorefrontFetch, getAllCollectionHandles } from "@/lib/shopify";
import CollectionPageClient from "./CollectionPageClient";
import { getCollectionSchema, getBreadcrumbSchema } from "@/lib/seo";
import { notFound } from "next/navigation";
import { getStorePages } from "@/lib/storeContent";
import { getMenu } from "@/lib/menus";
import { buildCategoryGroups } from "@/lib/categoryGroups";
import { getDashboardStore, getDashboardStoreCollection, storeMetadata, inHandWithin, getInHandCollection } from "@/lib/dashboardStores";
import { getCollectionFaqSchema } from "@/lib/collectionFaq";

export const revalidate = 86400; // 24 hours

async function getCollectionData(handle) {
  const query = `
    query CollectionSchema($handle: String!) {
      collectionByHandle(handle: $handle) {
        title
        handle
        description
        descriptionHtml
        seo { title description }
        image { url altText }
        products(first: 24) {
          nodes {
            title
            handle
            description
          }
        }
      }
    }
  `;

  // Revalidate frequently so Shopify admin updates reflect quickly
  const data = await shopifyStorefrontFetch(
    query, 
    { handle }, 
    process.env.NODE_ENV === 'development' 
      ? { cache: 'no-store' } 
      : { next: { revalidate: 60 } }
  );
  return data?.collectionByHandle;
}

export async function generateMetadata({ params }) {
  const { handle } = await params;

  // Store pages served from the dashboard database.
  const dashboardStore = await getDashboardStore(handle);
  if (dashboardStore) return storeMetadata(dashboardStore, handle);

  const collection = await getCollectionData(handle);

  if (handle === "jewellery-on-emi") {
    const title = collection?.seo?.title || collection?.title || "Jewelry on EMI: 0-Cost EMI on Diamond Jewelry | Lucira";
    const description = collection?.seo?.description || collection?.description?.slice(0, 160) || "Buy jewelry on EMI where eligible: 0-cost EMI on the diamond component, tenures of 3, 6, 9 and 12 months, ₹0 processing fee. Try the EMI calculator.";
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: collection?.image ? [collection.image.url] : [],
      },
      alternates: {
        canonical: `/collections/${handle}`,
      },
    };
  }
  if (handle === "jewelry" || handle === "all") {
    const title = collection?.seo?.title || "Lab Grown Diamond Jewellery Collection: Rings to Pendants | Lucira";
    const description = collection?.seo?.description || "Browse the full Lucira lab grown diamond jewellery collection: rings, earrings, bracelets, pendants and more. Pick a category and shop modern luxury.";
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        images: collection?.image ? [collection.image.url] : [],
      },
      alternates: {
        canonical: `/collections/${handle}`,
      },
    };
  }

  if (!collection) {
    // Fast Shipping collections render from the dashboard even when the
    // Shopify collection is gone; give them their default title/description.
    const within = inHandWithin(handle);
    if (within === null) return {};
    const header = inHandHeader(handle, within, null);
    return {
      title: header.seo.title,
      description: header.seo.description,
      openGraph: { title: header.title, description: header.seo.description, images: [] },
      alternates: { canonical: `/collections/${handle}` },
    };
  }

  return {
    title: collection.seo?.title || `${collection.title} | Lucira Jewelry`,
    description: collection.seo?.description || collection.description?.slice(0, 160),
    openGraph: {
      title: collection.seo?.title || collection.title,
      description: collection.seo?.description || collection.description?.slice(0, 160),
      images: collection.image ? [collection.image.url] : [],
    },
    alternates: {
      canonical: `/collections/${handle}`,
    },
  };
}

export async function generateStaticParams() {
  return [
    { handle: "rings" },
    { handle: "bestsellers" },
    { handle: "gemstone-jewelry" },
    { handle: "sports-collection" },
    { handle: "cotton-candy" },
    { handle: "hexa" },
    { handle: "9kt-collection" },
    { handle: "lucira-express" },
    { handle: "necklaces" },
    { handle: "bracelets" },
    { handle: "pendants" },
    { handle: "jewellery-on-emi" }
  ];
}

export default async function Page({ params }) {
  const { handle } = await params;

  // A handle that belongs to a dashboard store (store_inventory.locations) is a
  // store page: products, filters and header all come from the dashboard DB.
  // The Store Pickup filters (?in=rings, ?also=<stores>) are applied in the
  // browser: this route is cached (ISR), and reading searchParams here makes
  // Next.js fail the render with DYNAMIC_SERVER_USAGE (500).
  const dashboardStore = await getDashboardStore(handle);
  if (dashboardStore) {
    return <DashboardStorePage params={params} handle={handle} store={dashboardStore} />;
  }

  // "Fast Shipping" collections (lucira-express, fast-shipping, fast-shipping-<category>):
  // all product data from the dashboard's in-hand stock. Only if the dashboard
  // can't be reached does the page fall through to the backend flow below.
  const inHand = inHandWithin(handle);
  if (inHand !== null) {
    const inHandPage = await renderInHandCollectionPage({ params, handle, within: inHand });
    if (inHandPage) return inHandPage;
  }

  const collection = await getCollectionData(handle);

  if (!collection && handle !== "all" && handle !== "jewellery-on-emi") {
    notFound();
  }

  const collectionSchema = collection ? getCollectionSchema(collection, collection.products?.nodes || []) : [];
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: collection?.title || "All Products", url: `/collections/${handle}` }
  ];
  const breadcrumbLd = getBreadcrumbSchema(breadcrumbs);

  const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== "")
    ? process.env.NEXT_PUBLIC_BACKEND_URL
    : "http://127.0.0.1:8080";
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;

  // Dashboard-managed store content — decides whether this collection renders
  // the store hero, and supplies everything in it.
  const storePages = await getStorePages();

  // "Shop by …" carousels for this collection, built here from the menu so the
  // client never has to import the menu JSON. Same function, same input the
  // client used to call on mount, so the groups are identical.
  const categoryGroups = buildCategoryGroups(await getMenu("main-menu-official"), handle);

  let initialData = null;
  try {
    const [collRes, filterRes, plpBannersRes, emiSettingsRes] = await Promise.all([
      fetch(`${base}/api/collection?handle=${handle}&limit=16&sort=manual`, { cache: 'force-cache' }),
      fetch(`${base}/api/products/filters?handle=${handle}`, { cache: 'force-cache' }),
      fetch(`${base}/api/settings/plp-banners`, { cache: 'force-cache' }),
      handle === "jewellery-on-emi"
        ? fetch(`${base}/api/settings/jewellery-on-emi`, { cache: 'force-cache' }).catch(() => null)
        : Promise.resolve(null),
    ]);
    let plpBanners = null;
    if (plpBannersRes.ok) {
      plpBanners = await plpBannersRes.json().catch(() => null);
    }
    let emiSettings = null;
    if (emiSettingsRes && emiSettingsRes.ok) {
      emiSettings = await emiSettingsRes.json().catch(() => null);
    }
    if (collRes.ok && filterRes.ok) {
      const collData = await collRes.json();
      const filterDataObj = await filterRes.json();

      // Prune massive unused data to save Vercel bandwidth
      if (collData?.collection) {
        // delete collData.collection.descriptionHtml;
        if (collData.collection.metafields?.custom) {
          delete collData.collection.metafields.custom.bestsellers_html;
          delete collData.collection.metafields.custom.seo_content_data;
        }
        if (!collData.collection.descriptionHtml && collection?.descriptionHtml) {
          collData.collection.descriptionHtml = collection.descriptionHtml;
        }
      } else if (collData && collection) {
        collData.collection = {
          title: collection.title,
          handle: collection.handle,
          description: collection.description,
          descriptionHtml: collection.descriptionHtml,
          seo: collection.seo,
          image: collection.image,
        };
      }

      // Keep product descriptions lean in the grid and filter hidden products
      if (collData?.products) {
        collData.products = collData.products.filter(p => !p.tags?.some(t => t?.toLowerCase() === 'hidden'));
        collData.products.forEach(p => {
          delete p.descriptionHtml;
        });
      }

      initialData = { collData, filterData: filterDataObj || {}, plpBanners, emiSettings };
    }
  } catch (e) {
    console.error("Failed to fetch initial data for SSG", e);
  }

  // Check if collection is empty after fetching data
  if (handle !== "jewellery-on-emi" && initialData?.collData && (!initialData.collData.products || initialData.collData.products.length === 0)) {
    if (!initialData.collData.pageInfo?.hasNextPage) {
      notFound();
    }
  }

  // FAQPage markup from the same metafields the FAQ accordion renders. Built
  // from the backend payload already fetched above: no extra request.
  const faqLd = getCollectionFaqSchema(initialData?.collData?.collection?.metafields);

  return (
    <>
      {faqLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }}
        />
      )}
      {collectionSchema.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <CollectionPageClient
        params={params}
        initialData={initialData}
        storePages={storePages}
        collectionData={collection}
        categoryGroups={categoryGroups}
      />
    </>
  );
}

/** Header for a Fast Shipping collection: Shopify's own text when the collection exists there, else defaults. */
function inHandHeader(handle, within, shopifyCollection) {
  if (shopifyCollection) {
    return {
      title: shopifyCollection.title,
      handle: shopifyCollection.handle || handle,
      description: shopifyCollection.description,
      descriptionHtml: shopifyCollection.descriptionHtml,
      seo: shopifyCollection.seo,
      image: shopifyCollection.image,
    };
  }
  const category = String(within || "")
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  const title = category ? `Fast Shipping - ${category}` : "Fast Shipping";
  const description = category
    ? `${category} in hand at our Lucira stores, ready to ship fast.`
    : "Lab grown diamond jewellery in hand at our Lucira stores, ready to ship fast.";
  return {
    title,
    handle,
    description,
    descriptionHtml: "",
    seo: { title: `${title} | Lucira Jewelry`, description },
    image: null,
  };
}

/**
 * Fast Shipping collection page: products, filters, count, paging and the SEO
 * product list all come from the dashboard (pieces in hand at any website
 * store). No backend /api/collection or /api/products/filters call. Returns
 * null when the dashboard can't be reached, so the caller can use the backend.
 * A missing Shopify collection is not a 404: default header text is used.
 */
async function renderInHandCollectionPage({ params, handle, within }) {
  let dash;
  try {
    dash = await getInHandCollection({ within, limit: 16, sort: "manual", order: handle });
  } catch (e) {
    console.error("Dashboard in-hand collection unavailable, using backend data", e);
    return null;
  }
  if (!dash || !Array.isArray(dash.products)) return null;

  const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== "")
    ? process.env.NEXT_PUBLIC_BACKEND_URL
    : "http://127.0.0.1:8080";
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;

  // Header text and banners only (no stock): Shopify collection if it exists,
  // the dashboard-managed store content, the menu and the PLP banners.
  const [shopifyCollection, storePages, menu, plpBanners] = await Promise.all([
    getCollectionData(handle).catch(() => null),
    getStorePages(),
    getMenu("main-menu-official"),
    fetch(`${base}/api/settings/plp-banners`, { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  // No Shopify collection and nothing in hand: not a real page (e.g. a typo'd
  // fast-shipping-<category>), so a proper 404 instead of an empty 200.
  if (!shopifyCollection && !(Number(dash.totalProducts) > 0)) notFound();

  const header = inHandHeader(handle, within, shopifyCollection);
  const categoryGroups = buildCategoryGroups(menu, handle);
  const initialData = {
    collData: { ...dash, collection: header },
    filterData: {},
    plpBanners,
    emiSettings: null,
  };

  // SEO: the products Google sees are the pieces actually in hand.
  const collectionSchema = getCollectionSchema(
    header,
    dash.products.slice(0, 24).map((p) => ({ title: p.title, handle: p.handle, description: "" }))
  );
  const breadcrumbLd = getBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: header.title, url: `/collections/${handle}` },
  ]);

  return (
    <>
      {collectionSchema.map((schema, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <CollectionPageClient
        params={params}
        initialData={initialData}
        storePages={storePages}
        collectionData={header}
        categoryGroups={categoryGroups}
        inHand={within}
      />
    </>
  );
}

// Store page: everything from the dashboard database, nothing from Shopify.
async function DashboardStorePage({ params, handle, store, within = "", also = "" }) {
  const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== "")
    ? process.env.NEXT_PUBLIC_BACKEND_URL
    : "http://127.0.0.1:8080";
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;

  const collection = {
    title: store.heading || store.name,
    handle,
    description: store.short_text || "",
    descriptionHtml: store.description_html || "",
    seo: { title: store.seo_title || store.name, description: store.seo_description || store.short_text || "" },
    image: store.banner_desktop ? { url: store.banner_desktop, altText: store.name } : null,
  };
  // Store FAQ from the dashboard, in the shape the collection page's FAQ block reads.
  const faqs = Array.isArray(store.faqs) ? store.faqs.filter((f) => f && f.question && f.answer) : [];
  if (faqs.length) {
    collection.metafields = {
      "custom.faqquestion": faqs.map((f) => f.question),
      "custom.faqanswers": faqs.map((f) => f.answer),
    };
  }

  let initialData = null;
  let alsoStores = [];
  try {
    const [collData, plpBannersRes] = await Promise.all([
      getDashboardStoreCollection(handle, { limit: 16, sort: "manual", within, also }),
      fetch(`${base}/api/settings/plp-banners`, { cache: "force-cache" }).catch(() => null),
    ]);
    const plpBanners = plpBannersRes && plpBannersRes.ok ? await plpBannersRes.json().catch(() => null) : null;
    initialData = { collData: { ...collData, collection }, filterData: {}, plpBanners, emiSettings: null };
    alsoStores = Array.isArray(collData?.alsoStores) ? collData.alsoStores : [];
  } catch (e) {
    console.error("Failed to fetch dashboard store page", e);
  }

  const breadcrumbLd = getBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: store.name, url: `/collections/${handle}` },
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <CollectionPageClient
        params={params}
        initialData={initialData}
        storePages={null}
        collectionData={collection}
        categoryGroups={[]}
        dashboardStore={{ ...store, alsoStores }}
      />
    </>
  );
}
