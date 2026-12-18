import { Fragment } from "react";

/**
 * Renders a Shopify rich text metafield (the JSON `rich_text_field` stores:
 * root > paragraph / heading / list > text / link) as real HTML elements, so
 * the copy is in the server-rendered page for crawlers. No raw HTML is ever
 * injected; anything that is not rich text JSON renders as plain paragraphs.
 *
 * `headingOffset` shifts heading levels down so content inside a page section
 * never adds a second <h1> (offset 2: an h1 in the editor becomes an h3).
 */

const SAFE_URL = /^(https?:\/\/|\/|#|mailto:|tel:)/i;

function parse(value) {
  if (!value) return null;
  if (typeof value === "object") return value.type === "root" ? value : null;
  const s = String(value).trim();
  if (!s.startsWith("{")) return null;
  try {
    const json = JSON.parse(s);
    return json?.type === "root" ? json : null;
  } catch {
    return null;
  }
}

function hasText(node) {
  if (!node) return false;
  if (node.type === "text") return Boolean(String(node.value || "").trim());
  return (node.children || []).some(hasText);
}

/** True when a rich text (or plain text) value has any visible text. */
export function richTextHasContent(value) {
  const root = parse(value);
  if (root) return hasText(root);
  return typeof value === "string" && Boolean(value.trim()) && !value.trim().startsWith("{");
}

function renderNodes(nodes, headingOffset) {
  return (nodes || []).map((node, i) => {
    switch (node.type) {
      case "paragraph":
        return <p key={i} className="mb-3 last:mb-0">{renderNodes(node.children, headingOffset)}</p>;
      case "heading": {
        const Tag = `h${Math.min(6, (Number(node.level) || 1) + headingOffset)}`;
        return (
          <Tag key={i} className="mb-2 mt-4 first:mt-0 text-sm font-semibold text-black">
            {renderNodes(node.children, headingOffset)}
          </Tag>
        );
      }
      case "list": {
        const ordered = node.listType === "ordered";
        const Tag = ordered ? "ol" : "ul";
        return (
          <Tag key={i} className={`mb-3 ml-5 space-y-1 ${ordered ? "list-decimal" : "list-disc"}`}>
            {renderNodes(node.children, headingOffset)}
          </Tag>
        );
      }
      case "list-item":
        return <li key={i}>{renderNodes(node.children, headingOffset)}</li>;
      case "link": {
        const url = String(node.url || "");
        const children = renderNodes(node.children, headingOffset);
        if (!SAFE_URL.test(url)) return <Fragment key={i}>{children}</Fragment>;
        const blank = node.target === "_blank";
        return (
          <a
            key={i}
            href={url}
            title={node.title || undefined}
            target={blank ? "_blank" : undefined}
            rel={blank ? "noopener noreferrer" : undefined}
            className="underline underline-offset-2 hover:text-primary"
          >
            {children}
          </a>
        );
      }
      case "text": {
        let out = node.value || "";
        if (node.italic) out = <em>{out}</em>;
        if (node.bold) out = <strong>{out}</strong>;
        return <Fragment key={i}>{out}</Fragment>;
      }
      default:
        return node.children ? <Fragment key={i}>{renderNodes(node.children, headingOffset)}</Fragment> : null;
    }
  });
}

export default function ShopifyRichText({ value, headingOffset = 2, className = "" }) {
  const root = parse(value);
  if (root) return <div className={className}>{renderNodes(root.children, headingOffset)}</div>;
  if (!richTextHasContent(value)) return null;
  // Plain text (e.g. if the metafield type is ever changed): one paragraph per line block.
  return (
    <div className={className}>
      {String(value).split(/\n\s*\n|\r\n\s*\r\n/).map((para, i) => (
        <p key={i} className="mb-3 last:mb-0 whitespace-pre-line">{para.trim()}</p>
      ))}
    </div>
  );
}
