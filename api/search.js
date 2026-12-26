// Live price search across Israeli holy-book stores.
// Most stores use the WooCommerce Store API; דברי שיר and זול ספר are ASP
// catalogs parsed from their public search pages (verified live 2026-12-26).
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
  { id: "dshir", name: "דברי שיר", base: "https://www.dshir.co.il", type: "dshir" },
  { id: "zolsefer", name: "זול ספר", base: "https://www.zolsefer.co.il", type: "zolsefer" },
];

// Shipping verified from store pages 2026-12-26; null = not published/verified.
const SHIPPING = {
  yefe: { cost: 30, note: "משלוח עד הבית ₪30" },
  lomdim: { cost: 50, freeOver: 1000, note: "שליח ₪50 · חינם מעל ₪1,000" },
  sifreikodesh: { cost: 37, note: "שליח ₪37 (סט גדול ₪59)" },
  breslov: { cost: 42, note: "משלוח עד הבית ₪42" },
  dshir: { cost: null, freeOver: 300, note: "משלוח חינם עד הבית מעל ₪300" },
};
function shippingFor(store, pr) {
  const sh = SHIPPING[store.id];
  if (!sh) return { shipping: null, shippingNote: "משלוח לא ידוע", total: null };
  if (sh.freeOver && pr >= sh.freeOver) return { shipping: 0, shippingNote: sh.note, total: pr };
  if (sh.cost == null) return { shipping: null, shippingNote: sh.note, total: null };
  return { shipping: sh.cost, shippingNote: sh.note, total: Math.round((pr + sh.cost) * 100) / 100 };
}
const PUBLISHERS = ["שוטנשטיין","תפארת","עוז והדר","ארטסקרול","קהת","חבד","דברי שיר","פלדהיים","יפה נוף","מכון הר ברכה","אל המקורות","שם עולם","ידיעות","מגיד","קורן","ברסלב","אור החיים","הידברות","שירת דבורה","לב שמחה","אוצרות","מהדורת"];
function editionOf(title) {
  const t = title || "";
  const pub = PUBLISHERS.find((x) => t.includes(x)) || null;
  const vols = t.match(/(\d+)\s*כרכים/)?.[1] || (/(סט|מהדורה שלמה)/.test(t) ? "סט" : null);
  const format = /(כיס|מיני|קטן)/.test(t) ? "כיס" : /(גדול|מורחב)/.test(t) ? "גדול" : /(בינוני)/.test(t) ? "בינוני" : null;
  const nusach = /עדות המזרח/.test(t) ? "עדות המזרח" : /אשכנז/.test(t) ? "אשכנז" : /ספרד/.test(t) ? "ספרד" : null;
  const stop = new Set(["סט","מהדורת","מהדורה","חדשה","חדש","כרכים","כיס","מיני","גדול","בינוני","אשכנז","ספרד","עדות","המזרח","הוצאת","עם","של"]);
  const core = norm(t).split(" ").filter((w) => w && !stop.has(w) && !(pub && norm(pub).split(" ").includes(w))).slice(0, 5).join(" ");
  const key = [core, pub || "", vols || "", format || "", nusach || ""].join("|");
  const label = [pub && `הוצאת ${pub}`, vols && (vols === "סט" ? "סט" : `${vols} כרכים`), format && `פורמט ${format}`, nusach && `נוסח ${nusach}`].filter(Boolean).join(" · ");
  return { editionKey: key, editionLabel: label || null, publisher: pub, volumes: vols, format, nusach };
}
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
  return s.replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#8211;|&ndash;/g, "–")
    .replace(/<[^>]+>/g, "").trim();
}
function relevanceOf(title, query) {
  const tokens = norm(query).split(" ").filter((t) => t.length > 1);
  const nt = norm(title);
  return tokens.filter((t) => nt.includes(t)).length;
}
function offer(store, { id, title, price: pr, regular, inStock, image, url }, query) {
  const relevance = relevanceOf(title, query);
  return {
    id: `${store.id}-${id}`, store: store.name, storeId: store.id,
    title, price: pr, regular: regular > pr ? regular : null,
    discount: regular > pr ? Math.round((1 - pr / regular) * 100) : 0,
    inStock, image: image || null, url, relevance,
    group: norm(title).split(" ").slice(0, 6).join(" "),
    ...shippingFor(store, pr), ...editionOf(title),
  };
}
async function fetchText(url) {
  const r = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; SeferPriceCompare/1.0)" },
    signal: AbortSignal.timeout(14000),
  });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.text();
}

// דברי שיר (dshir.co.il): search page /Cat/0?keyword=… with product-thumb cards.
async function searchDshir(store, query) {
  const html = await fetchText(`${store.base}/Cat/0?keyword=${encodeURIComponent(query)}`);
  const blocks = html.split('class="product-thumb').slice(1);
  const out = [];
  for (const b of blocks) {
    const id = b.match(/href="\/product\/(\d+)"/)?.[1];
    const title = decode(b.match(/class="product-name" href="\/product\/\d+">([^<]+)</)?.[1] || "");
    const pr = Number(b.match(/class="current-price">([\d,]+\.?\d*)(?:₪|&#x20AA;|&#8362;)/)?.[1]?.replace(/,/g, ""));
    const regular = Number(b.match(/class="org-price[^"]*">([\d,]+\.?\d*)(?:₪|&#x20AA;|&#8362;)/)?.[1]?.replace(/,/g, "")) || null;
    const img = b.match(/<img class="back" src="([^"]+)"/)?.[1];
    if (!id || !title || !pr) continue;
    out.push(offer(store, {
      id, title, price: pr, regular,
      inStock: !/אזל|אין במלאי/.test(b),
      image: img ? new URL(decode(img), store.base).href : null,
      url: `${store.base}/product/${id}`,
    }, query));
    if (out.length >= 20) break;
  }
  return out.filter((o) => o.relevance > 0);
}

// זול ספר (zolsefer.co.il): catalog.asp search with hidden PicID/Price/Special/PicD fields.
async function searchZolsefer(store, query) {
  const html = await fetchText(`${store.base}/catalog.asp?Action=Search&SW=${encodeURIComponent(query)}`);
  const forms = html.split('name="PicID"').slice(1);
  const out = [];
  for (const f of forms) {
    const id = f.match(/value="(\d+)"/)?.[1];
    const regular = Number(f.match(/name="Price" value="([\d.]+)"/)?.[1]) || null;
    const special = Number(f.match(/name="Special" value="([\d.]+)"/)?.[1]) || null;
    const title = decode(f.match(/name="PicD" value="([^"]*)"/)?.[1] || "");
    const img = f.match(/<img[^>]+src="([^"]+)"/)?.[1];
    const pr = special && special > 0 ? special : regular;
    if (!id || !title || !pr) continue;
    out.push(offer(store, {
      id, title, price: pr, regular,
      inStock: !/אזל במלאי|אזל מהמלאי|לא ניתן לספקו/.test(f.slice(0, 4000)),
      image: img ? new URL(decode(img), store.base).href : null,
      url: `${store.base}/catalog.asp?page=newshowprod.asp&prodid=${id}`,
    }, query));
    if (out.length >= 40) break;
  }
  return out.filter((o) => o.relevance > 0).slice(0, 20);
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
  if (store.type === "dshir") return searchDshir(store, query);
  if (store.type === "zolsefer") return searchZolsefer(store, query);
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
      ...shippingFor(store, pr), ...editionOf(title),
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
    note: "קיבוץ מהדורות מבוסס על שם המוצר המלא; בדקו את שם המוצר בחנות לפני קנייה. מחיר כולל מוצג רק כשהמשלוח ידוע.",
  });
}
