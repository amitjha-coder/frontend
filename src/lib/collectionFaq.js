// Collection FAQ metafields (custom.faqquestion / custom.faqanswers) arrive
// either as a JSON array string, a real array, or a "•"-separated string.
// Same parsing as the FAQ accordion in CollectionPageClient, so the FAQPage
// JSON-LD built on the server describes exactly the questions shown.
function parseList(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.error("Error parsing FAQ:", e);
      return [];
    }
  }
  return raw.split("•").filter(Boolean);
}

export function getCollectionFaqLists(metafields) {
  return {
    questions: parseList(metafields?.["custom.faqquestion"]),
    answers: parseList(metafields?.["custom.faqanswers"]),
  };
}

// FAQPage structured data for the pairs that have both a question and an
// answer. Null when there are none, so the page can skip the script tag.
export function getCollectionFaqSchema(metafields) {
  const { questions, answers } = getCollectionFaqLists(metafields);
  const mainEntity = questions
    .map((q, i) => ({ q: String(q || "").trim(), a: String(answers[i] || "").trim() }))
    .filter(({ q, a }) => q && a)
    .map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    }));
  if (mainEntity.length === 0) return null;
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity };
}
