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

// Shipping verified from the stores' own pages (checked 2026-12-26/27):
// derechaim product pages ₪38 regular / ₪60 large sets; kodeshbook home
// courier ₪37 / heavy sets ₪74; tashmishei shipping-policy ₪39;
// artscroll shipping-returns ₪29, free over ₪199; zolsefer page7 home
// courier ₪30 (up to 5 books) / ₪35 (6+) / ₪60 sets. seferkodesh shows
// shipping only at checkout and kodeshli publishes no price in production,
// so both stay honestly unknown.
const SHIPPING = {
  yefe: { cost: 30, note: "משלוח עד הבית ₪30" },
  lomdim: { cost: 50, freeOver: 1000, note: "שליח ₪50 · חינם מעל ₪1,000" },
  derechaim: { cost: 38, note: "משלוח רגיל ₪38 (סטים גדולים ₪60)" },
  kodeshbook: { cost: 37, note: "שליח עד הבית ₪37 (סטים כבדים ₪74)" },
  sifreikodesh: { cost: 37, note: "שליח ₪37 (סט גדול ₪59)" },
  tashmishei: { cost: 39, note: "משלוח לכל הארץ ₪39" },
  breslov: { cost: 42, note: "משלוח עד הבית ₪42" },
  artscroll: { cost: 29, freeOver: 199, freeStrict: true, note: "משלוח ₪29 · חינם מעל ₪199" },
  dshir: { cost: null, freeOver: 300, note: "משלוח חינם עד הבית מעל ₪300" },
  zolsefer: { cost: 30, note: "שליח עד הבית ₪30 (סטים ₪60)" },
};
function shippingFor(store, pr) {
  const sh = SHIPPING[store.id];
  if (!sh) return { shipping: null, shippingNote: "משלוח לא ידוע — המחיר מוצג בחנות", total: null };
  const free = sh.freeOver && (sh.freeStrict ? pr > sh.freeOver : pr >= sh.freeOver);
  if (free) return { shipping: 0, shippingNote: sh.note, total: pr };
  if (sh.cost == null) return { shipping: null, shippingNote: sh.note, total: null };
  return { shipping: sh.cost, shippingNote: sh.note, total: Math.round((pr + sh.cost) * 100) / 100 };
}
// Edition grouping v2: normalize the many ways stores name the same edition
// (noise words, colors, materials, sizes, SKU codes, descriptive suffixes,
// Hebrew numerals, ה-prefix, final letters) while keeping the attributes
// that really separate editions: brand/publisher, volume count, part,
// format, nusach, vocalization and binding.
const BRANDS = ["עוז והדר","איש מצליח","אור המזרח","משנת חכמים","משנה אחרונה","פסקי תשובות","שווה הלכות","שונה הלכות","כוונת הלב","שפתי תפתח","עבודת השם","עבודת הלב","בינת הלב","מכון ירושלים","אור החיים","שירת דבורה","לב שמחה","ידיעות ספרים","שוטנשטיין","ארטסקרול","פלדהיים","יפה נוף","הר ברכה","אל המקורות","שם עולם","תפארת","דרשו","לשם","מאורות","אוצרות","קהת","חבד","מגיד","קורן","ברסלב","הידברות","פרידמן","פנינים","המבואר","המבורר","למעשה","פאר הלכה","ברכת מרדכי","זהב שבא","אור עולם","נתיבות התפילה","ויברך דוד","תפילת כל פה","משיבת נפש","שערי רצון","אבותינו","כתר מלכות","בית מלכות","צאן קדשים"];
const HEB_NUM = { "א":1,"ב":2,"ג":3,"ד":4,"ה":5,"ו":6,"ז":7,"ח":8,"ט":9,"י":10,"יא":11,"יב":12,"יג":13,"יד":14,"טו":15,"טז":16,"יז":17,"יח":18,"יט":19,"כ":20,"ל":30,"מ":40,"נ":50,"ס":60 };
const NOISE = new Set(["סט","מהדורת","מהדורה","הוצאת","הוצאה","חדש","חדשה","החדש","החדשה","עם","עמ","של","את","על","לפי","בכריכה","כריכה","מארז","מפואר","מהודר","מהודרת","בקרטון","בקופסא","בקופסה","מתנה","למינציה","פלקסי","סקאי","קורדרוי","טוויד","יוטה","דמוי","עור","pu","דגם","מעוצב","מעוצבת","צבעוני","צבעונית","בהטבעה","הטבעה","מגנט","מגנטית","סגירה","ארנק","מדליה","ריבועים","עתיק","קלאסי","פרחים","שחור","לבן","לבנה","כחול","כחולה","אדום","ורוד","ירוק","צהוב","חום","אפור","סגול","כתום","תכלת","בורדו","טורקיז","מנטה","קאמל","מרווה","בז","מוקה","שמנת","כסף","זהב","רוזגולד","מטאלי","גינס","משופשף","אבן","יין","בהיר","כהה","שליטא","זצל","זצוקל","הרב","רבי","מאת","עפ","עי","מקט","סמ","אינץ"]);
function canonWord(w) {
  const map = { "המנוקד":"מנוקד","מנוקדת":"מנוקד","המבואר":"מבואר","השלם":"שלם","השלמה":"שלם","תהילים":"תהלים","כרכי":"כרכים","כר":"כרכים","חוברות":"חוברות","ספרדים":"ספרד","אשכנזי":"אשכנז","ספרדי":"ספרד" };
  return map[w] || w;
}
function editionOf(title) {
  const raw = decode(title || "");
  // Descriptive suffix after " / " or " | " usually repeats publisher/author;
  // keep it only for attribute detection, not for the core name.
  const main = raw.split(/\s+[|/]\s+/)[0];
  const full = norm(raw);
  const brand = BRANDS.find((b) => full.includes(norm(b))) || null;
  const volsM = full.match(/(\d+)\s*(?:כרכים|כר|חוברות)/) || full.match(/(?:^| )([א-ת]{1,2})\s+(?:כרכים|חוברות)(?: |$)/);
  let vols = volsM ? String(HEB_NUM[volsM[1]] || volsM[1]) : null;
  if (!vols && /(^| )סט( |$)/.test(full)) vols = "סט";
  const partM = full.match(/חלק\s+([א-ת]{1,2}|\d+|ראשון|שני|שלישי|רביעי|חמישי|שישי)(?: |$)/);
  const partWords = { "ראשון":"א","שני":"ב","שלישי":"ג","רביעי":"ד","חמישי":"ה","שישי":"ו" };
  const part = partM ? (partWords[partM[1]] || partM[1]) : null;
  const format = /(פורמט|גודל|מהדורת|מהדורה)\s+(כיס|מיני)/.test(full) || /(^| )כיס( |$)/.test(full) || /סט קטן|קטן כריכה/.test(full) ? "כיס"
    : /(פורמט|גודל)\s+בינוני/.test(full) || /(^| )בינוני( |$)/.test(full) ? "בינוני"
    : /(פורמט|גודל)\s+גדול/.test(full) || /(^| )גדול( |$)/.test(full) ? "גדול" : null;
  const nusach = /עדות המזרח|עדותמזרח/.test(full) || /ע["״]מ/.test(raw) ? "עדות המזרח"
    : /אשכנז/.test(full) ? "אשכנז" : /מרוקו/.test(full) ? "מרוקו"
    : /(^| )ספרד( |$)|ספרדים|ספרדי/.test(full) ? "ספרד" : null;
  const vocal = /לא מנוקד/.test(full) ? "לא מנוקד" : /מנוקד/.test(full) ? "מנוקד" : null;
  const binding = /כריכה רכה/.test(full) ? "רכה" : /כריכה קשה/.test(full) ? "קשה" : null;
  const brandWords = new Set(brand ? norm(brand).split(" ") : []);
  const attrWords = new Set(["חלק","כרכים","כר","חוברות","פורמט","גודל","כיס","מיני","בינוני","גדול","אשכנז","ספרד","ספרדים","עדות","המזרח","מרוקו","נוסח","מנוקד","המנוקד","מנוקדת","רכה","קשה","ראשון","שני","שלישי","רביעי","חמישי","שישי"]);
  const coreTokens = norm(main).split(" ")
    .map(canonWord)
    .filter((w) => w && !NOISE.has(w) && !brandWords.has(w) && !attrWords.has(w)
      && !/^\d+$/.test(w) && !/^\d+x\d+$/.test(w) && w.length > 1);
  // Sorted unique core: word order and repeated words differ between stores.
  const core = [...new Set(coreTokens)].sort().join(" ");
  const key = [core, brand ? norm(brand) : "", vols || "", part || "", format || "", nusach || "", vocal || "", binding || ""].join("|");
  const label = [brand, vols && (vols === "סט" ? "סט" : `${vols} כרכים`), part && `חלק ${part}׳`,
    format && `פורמט ${format}`, nusach && `נוסח ${nusach}`, vocal, binding && `כריכה ${binding}`]
    .filter(Boolean).join(" · ");
  return { editionKey: key, editionLabel: label || null, publisher: brand, volumes: vols, format, nusach };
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
    signal: AbortSignal.timeout(9000),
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
  return decode(s)
    .replace(/[֑-ׇ]/g, "") // nikud / cantillation
    .replace(/["״'׳`]/g, "")
    .replace(/ך/g, "כ").replace(/ם/g, "מ").replace(/ן/g, "נ").replace(/ף/g, "פ").replace(/ץ/g, "צ")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();
}
export { editionOf };
// Second pass: merge edition groups whose attributes are compatible
// (a missing attribute in one store's title is a wildcard, "סט" matches a
// numeric volume count) and whose core names are the same or near-subsets.
// Conflicting part/format/nusach/vocalization/binding never merges.
export function clusterEditions(offers) {
  const items = offers.map((o) => ({ o, e: editionOf(o.title), core: new Set((o.editionKey || "").split("|")[0].split(" ").filter(Boolean)) }));
  // Recompute core from editionOf key for consistency
  for (const it of items) it.core = new Set(it.e.editionKey.split("|")[0].split(" ").filter(Boolean));
  const parent = items.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const conflict = (a, b) => {
    const volsOk = !a.volumes || !b.volumes || a.volumes === b.volumes || a.volumes === "סט" || b.volumes === "סט";
    return !(volsOk
      && (!a.publisher || !b.publisher || a.publisher === b.publisher)
      && (!partOf(a) || !partOf(b) || partOf(a) === partOf(b))
      && (!a.format || !b.format || a.format === b.format)
      && (!a.nusach || !b.nusach || a.nusach === b.nusach));
  };
  const partOf = (e) => e.editionKey.split("|")[3] || null;
  const vocalOf = (e) => e.editionKey.split("|")[6] || null;
  const bindOf = (e) => e.editionKey.split("|")[7] || null;
  function compatible(A, B) {
    // core similarity
    const inter = [...A.core].filter((w) => B.core.has(w)).length;
    const union = new Set([...A.core, ...B.core]).size;
    if (!inter || inter / union < 0.7) return false;
    const diff = [...A.core, ...B.core].filter((w) => !A.core.has(w) || !B.core.has(w));
    if (diff.some((w) => ["לתלמידימ","לילדימ","למעשה","מחולק","המקוצר","מקוצר"].includes(w))) return false;
    if (Math.min(A.core.size, B.core.size) <= 2 && (!A.e.publisher || A.e.publisher !== B.e.publisher)) return false;
    if (A.o.price && B.o.price && Math.max(A.o.price, B.o.price) / Math.min(A.o.price, B.o.price) > 2.2) return false;
    const a = A.e, b = B.e;
    if (a.publisher && b.publisher && a.publisher !== b.publisher) return false;
    if (a.volumes && b.volumes && a.volumes !== b.volumes && a.volumes !== "סט" && b.volumes !== "סט") return false;
    if ((partOf(a) || partOf(b)) && partOf(a) !== partOf(b)) return false;
    if (a.format && b.format && a.format !== b.format) return false;
    if (a.nusach && b.nusach && a.nusach !== b.nusach) return false;
    if (vocalOf(a) && vocalOf(b) && vocalOf(a) !== vocalOf(b)) return false;
    if (bindOf(a) && bindOf(b) && bindOf(a) !== bindOf(b)) return false;
    return true;
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (find(i) === find(j)) continue;
      // merge only if compatible with every member of the other cluster
      const membersI = items.filter((_, k) => find(k) === find(i));
      const membersJ = items.filter((_, k) => find(k) === find(j));
      if (membersI.every((a) => membersJ.every((b) => compatible(a, b)))) parent[find(j)] = find(i);
    }
  }
  const clusters = new Map();
  items.forEach((it, i) => {
    const root = find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(it);
  });
  for (const [root, members] of clusters) {
    const key = "cluster-" + root;
    // Prefer the most informative label in the cluster
    const label = members.map((m) => m.e.editionLabel).filter(Boolean).sort((a, b) => b.length - a.length)[0] || null;
    for (const m of members) { m.o.editionKey = key; if (label) m.o.editionLabel = label; }
  }
  return offers;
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
    signal: AbortSignal.timeout(9000),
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

const CACHE = new Map(); // per-instance warm cache; CDN cache is the main layer
const CACHE_TTL = 15 * 60 * 1000;
export default async function handler(req, res) {
  const q = String(req.query.q || "").trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: "חסר חיפוש" });
  const query = EXPAND[q] || q;
  const cacheKey = norm(query);
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=3600");
    res.setHeader("X-Cache", "memory");
    return res.status(200).json(hit.body);
  }
  const started = Date.now();
  const settled = await Promise.allSettled(STORES.map((s) => searchStore(s, query)));
  const offers = [];
  const checked = [], failed = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") { checked.push(STORES[i].name); offers.push(...r.value); }
    else failed.push(STORES[i].name);
  });
  // dedupe same store+url, sort cheapest first, relevance as tiebreak boost
  const seen = new Set();
  const clean = clusterEditions(offers.filter((o) => !seen.has(o.url) && seen.add(o.url))
    .sort((a, b) => a.price - b.price).slice(0, 120));
  const body = {
    query: q, expanded: query !== q ? query : null,
    storesChecked: checked, storesFailed: failed,
    count: clean.length, offers: clean, tookMs: Date.now() - started,
    note: "קיבוץ מהדורות מבוסס על שם המוצר; בדקו את שם המוצר בחנות לפני קנייה. מחיר כולל מוצג רק כשהמשלוח ידוע.",
  };
  if (failed.length < STORES.length) CACHE.set(cacheKey, { at: Date.now(), body });
  res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=3600");
  res.setHeader("X-Cache", "miss");
  res.status(200).json(body);
}
