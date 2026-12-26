// Live price search across Israeli holy-book stores (WooCommerce Store API).
const STORES = [
  { id: "yefe", name: "יפה נוף פלדהיים", base: "https://yefe.co.il" },
  { id: "lomdim", name: "לומדים", base: "https://lomdim.org" },
  { id: "derechaim", name: "ספריית דרך חיים", base: "https://www.derechaimss.co.il" },
  { id: "kodeshbook", name: "קודשבוק", base: "https://www.kodeshbook.co.il" },
  { id: "seferkodesh", name: "המרכז לספרי קודש", base: "https://www.seferkodesh.co.il" },
  { id: "sifreikodesh", name: "ספרי קודש", base: "https://sifrei-kodesh.com" },
  { id: "tashmishei", name: "החנות המרכזית", base: "https://tashmishei-kedusha.co.il" },
  { id: "breslov", name: "ספריית ברסלב", base: "https://breslovbooks.co.il" },
  { id: "kodeshli", name: "קודש־לי", base: "https://kodeshli.co.il" },
  { id: "artscroll", name: "ארטסקרול ישראל", base: "https://artscrollisrael.co.il", english: true },
];

const EXPAND = {
  'ש"ס': "תלמוד בבלי סט", "שס": "תלמוד בבלי סט", 'שו"ע': "שולחן ערוך",
  'רמב"ם': "משנה תורה רמבם", 'מ"ב': "משנה ברורה", 'תהילים': "תהלים",
};
const EN = {
  "משנה ברורה": "Mishnah Berurah", "משניות": "Mishnah", "משנה": "Mishnah",
  "סידור": "Siddur", "חומש": "Chumash", "תהלים": "Tehillim", "תהילים": "Tehillim",
  "גמרא": "Talmud", "תלמוד": "Talmud", "שולחן ערוך": "Shulchan Aruch", "רמבם": "Rambam",
};

function decode(s = "") {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–")
    .replace(/<[^>]+>/g, "").trim();
}
function norm(s = "") {
  return decode(s).replace(/["״'׳`]/g, "").replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();
}
function price(p) {
  if (!p) return null;
  const minor = p.currency_minor_unit ?? 2;
  const v = Number(p.price) / 10 ** minor;
  const reg = Number(p.regular_price) / 10 ** minor;
  return { price: v > 0 ? v : null, regular: reg > v ? reg : null };
}

async function searchStore(store, query) {
  let q = query;
  if (store.english) {
    q = EN[query] || Object.entries(EN).find(([h]) => query.includes(h))?.[1] || query;
  }
  const url = `${store.base}/wp-json/wc/store/v1/products?search=${encodeURIComponent(q)}&per_page=20`;
  const r = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; SeferPriceCompare/1.0)" },
    signal: AbortSignal.timeout(14000),
  });
  if (!r.ok) throw new Error(`${store.name} ${r.status}`);
  const items = await r.json();
  if (!Array.isArray(items)) return [];
  const tokens = norm(query).split(" ").filter((t) => t.length > 1);
  return items.map((it) => {
    const { price: pr, regular } = price(it.prices);
    const title = decode(it.name);
    const nt = norm(title);
    const hits = tokens.filter((t) => nt.includes(t)).length;
    const relevance = store.english ? 1 : hits;
    return {
      id: `${store.id}-${it.id}`, store: store.name, storeId: store.id,
      title, price: pr, regular,
      discount: regular && pr ? Math.round((1 - pr / regular) * 100) : 0,
      inStock: it.is_in_stock !== false,
      image: it.images?.[0]?.src || null,
      url: it.permalink,
      relevance,
      group: nt.split(" ").slice(0, 6).join(" "),
    };
  }).filter((o) => o.price && o.url && o.relevance > 0);
}

export default async function handler(req, res) {
  const q = String(req.query.q || "").trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: "חסר חיפוש" });
  const query = EXPAND[q] || q;
  const settled = await Promise.allSettled(STORES.map((s) => searchStore(s, query)));
  const offers = [];
  const checked = [], failed = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") { checked.push(STORES[i].name); offers.push(...r.value); }
    else failed.push(STORES[i].name);
  });
  // dedupe same store+url, sort cheapest first, relevance as tiebreak boost
  const seen = new Set();
  const clean = offers.filter((o) => !seen.has(o.url) && seen.add(o.url))
    .sort((a, b) => a.price - b.price).slice(0, 120);
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=3600");
  res.status(200).json({
    query: q, expanded: query !== q ? query : null,
    storesChecked: checked, storesFailed: failed,
    count: clean.length, offers: clean,
    note: "התוצאות עשויות לערבב מהדורות, כרכים ופורמטים שונים של אותו ספר. בדקו את שם המוצר המלא בחנות לפני קנייה.",
  });
}
