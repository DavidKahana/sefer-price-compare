// Today's deals: real on-sale products from WooCommerce stores.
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
  { id: "artscroll", name: "ארטסקרול ישראל", base: "https://artscrollisrael.co.il" },
];
function decode(s = "") {
  return s.replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/<[^>]+>/g, "").trim();
}
async function dealsFrom(store) {
  const r = await fetch(`${store.base}/wp-json/wc/store/v1/products?on_sale=true&per_page=30&orderby=popularity`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; SeferPriceCompare/1.0)" },
    signal: AbortSignal.timeout(14000),
  });
  if (!r.ok) throw new Error(`${store.name} ${r.status}`);
  const items = await r.json();
  if (!Array.isArray(items)) return [];
  return items.map((it) => {
    const minor = it.prices?.currency_minor_unit ?? 2;
    const pr = Number(it.prices?.price) / 10 ** minor;
    const reg = Number(it.prices?.regular_price) / 10 ** minor;
    return {
      id: `${store.id}-${it.id}`, store: store.name, storeId: store.id,
      title: decode(it.name), price: pr, regular: reg > pr ? reg : null,
      discount: reg > pr ? Math.round((1 - pr / reg) * 100) : 0,
      inStock: it.is_in_stock !== false, image: it.images?.[0]?.src || null, url: it.permalink,
    };
  }).filter((o) => o.price > 0 && o.url && o.inStock && o.discount >= 15);
}
export default async function handler(req, res) {
  const settled = await Promise.allSettled(STORES.map(dealsFrom));
  const deals = [], checked = [], failed = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") { checked.push(STORES[i].name); deals.push(...r.value); }
    else failed.push(STORES[i].name);
  });
  const seen = new Set();
  const clean = deals.filter((o) => !seen.has(o.url) && seen.add(o.url))
    .sort((a, b) => b.discount - a.discount || a.price - b.price).slice(0, 24);
  res.setHeader("Cache-Control", "s-maxage=1800, stale-while-revalidate=7200");
  res.status(200).json({ deals: clean, storesChecked: checked, storesFailed: failed, date: new Date().toISOString().slice(0, 10) });
}
