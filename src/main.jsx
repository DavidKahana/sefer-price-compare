import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import { LazyMotion, domAnimation, m, MotionConfig } from "motion/react";
import NumberFlow from "@number-flow/react";

const CHIPS = ["משנה ברורה", "סט ש״ס", "סידור", "פניני הלכה", "חומש מקראות גדולות", "ליקוטי מוהר״ן", "שו״ע", "תהילים"];
const STORES = ["יפה נוף פלדהיים", "לומדים", "ספריית דרך חיים", "קודשבוק", "המרכז לספרי קודש", "ספרי קודש", "החנות המרכזית", "ספריית ברסלב", "קודש־לי", "ארטסקרול ישראל", "דברי שיר", "זול ספר"];
const fmt = (n) => "₪" + (Number.isInteger(n) ? n.toLocaleString("he-IL") : n.toFixed(2));
const WATCH_KEY = "sefer-watchlist-v1";
function loadWatch() {
  try {
    const hash = location.hash.match(/watch=([A-Za-z0-9+/=]+)/);
    if (hash) return JSON.parse(decodeURIComponent(escape(atob(hash[1]))));
    return JSON.parse(localStorage.getItem(WATCH_KEY) || "[]");
  } catch { return []; }
}
function groupEditions(offers) {
  const map = new Map();
  for (const o of offers) {
    const key = o.editionKey || o.title;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(o);
  }
  return [...map.entries()].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => (a.total ?? a.price) - (b.total ?? b.price));
    const prices = list.map((o) => o.price);
    return {
      key, offers: sorted, best: sorted[0],
      title: sorted[0].title, label: sorted[0].editionLabel,
      stores: new Set(list.map((o) => o.store)).size,
      saving: list.length > 1 ? Math.max(...prices) - Math.min(...prices) : 0,
    };
  }).sort((a, b) => (a.best.total ?? a.best.price) - (b.best.total ?? b.best.price));
}

function Price({ value, className }) {
  if (value == null || Number.isNaN(value)) return <span className={className}>—</span>;
  return <NumberFlow className={className} value={value} locales="he-IL" format={{ style: "currency", currency: "ILS", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }} aria-label={fmt(value)} />;
}
const rise = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } };

function BookImg({ src }) {
  const [ok, setOk] = useState(Boolean(src));
  if (!ok) return <span className="noimg" aria-hidden="true">ס</span>;
  return <img src={src} alt="" loading="lazy" onError={() => setOk(false)} />;
}

const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const SearchIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>
);

function Skeleton() {
  return (
    <section className="list" aria-label="טוען תוצאות">
      {Array.from({ length: 6 }).map((_, i) => (
        <article className="row skeleton" key={i}>
          <div className="sk-img" />
          <div className="sk-body"><div className="sk-line wide" /><div className="sk-line" /><div className="sk-line short" /></div>
          <div className="sk-side"><div className="sk-line price" /><div className="sk-btn" /></div>
        </article>
      ))}
    </section>
  );
}

function App() {
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [inStockOnly, setInStockOnly] = useState(true);
  const [store, setStore] = useState("הכול");
  const [sort, setSort] = useState("price");
  const [searchedAt, setSearchedAt] = useState(null);
  const resultsRef = useRef(null);
  const fileRef = useRef(null);
  const [view, setView] = useState("grouped");
  const [watch, setWatch] = useState(loadWatch);
  const [deals, setDeals] = useState(null);
  const [ocr, setOcr] = useState("");
  const [ocrText, setOcrText] = useState("");
  const [shareMsg, setShareMsg] = useState("");

  useEffect(() => { try { localStorage.setItem(WATCH_KEY, JSON.stringify(watch)); } catch {} }, [watch]);
  useEffect(() => {
    fetch("/api/deals").then((r) => r.json()).then(setDeals).catch(() => setDeals({ deals: [] }));
  }, []);
  // Re-check watched prices on open; notify only while the site is open (no server/account).
  useEffect(() => {
    if (!watch.length) return;
    let cancelled = false;
    (async () => {
      const updated = [...watch];
      for (let i = 0; i < updated.length; i++) {
        const w = updated[i];
        try {
          const r = await fetch(`/api/search?q=${encodeURIComponent(w.title.split(" ").slice(0, 4).join(" "))}`);
          const j = await r.json();
          const match = (j.offers || []).find((o) => o.url === w.url) || (j.offers || []).find((o) => o.id === w.id);
          if (match && !cancelled) {
            const prev = w.lastPrice ?? w.price;
            updated[i] = { ...w, lastPrice: match.price, checkedAt: Date.now(), change: match.price - prev };
            if (match.price < prev && "Notification" in window && Notification.permission === "granted") {
              new Notification("ירידת מחיר בספר ששמרת", { body: `${w.title} — עכשיו ${fmt(match.price)} ב${w.store}` });
            }
          }
        } catch {}
      }
      if (!cancelled) setWatch(updated);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isWatched = (o) => watch.some((w) => w.url === o.url);
  function toggleWatch(o) {
    setWatch((prev) => isWatched(o)
      ? prev.filter((w) => w.url !== o.url)
      : [...prev, { id: o.id, title: o.title, store: o.store, price: o.price, lastPrice: o.price, url: o.url, image: o.image, savedAt: Date.now() }]);
  }
  async function shareWatch() {
    const link = location.origin + location.pathname + "#watch=" + btoa(unescape(encodeURIComponent(JSON.stringify(watch))));
    try { await navigator.clipboard.writeText(link); setShareMsg("הקישור הועתק"); }
    catch { setShareMsg(link); }
  }
  async function onImage(file) {
    if (!file) return;
    setOcr("קורא את הכריכה…"); setOcrText("");
    try {
      const T = await import("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js");
      const { data } = await T.recognize(file, "heb+eng");
      const lines = (data.text || "").split("\n").map((l) => l.trim()).filter((l) => l.length > 2);
      const guess = lines.sort((a, b) => b.length - a.length)[0] || "";
      setOcrText(guess.replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60));
      setOcr(guess ? "זיהינו טקסט מהכריכה. בדקו ותקנו לפני חיפוש — הזיהוי לא מושלם." : "לא זוהה טקסט. כתבו את שם הספר ידנית.");
    } catch { setOcr("קריאת התמונה נכשלה. כתבו את שם הספר ידנית."); }
  }

  async function search(term) {
    const t = (term ?? q).trim();
    if (!t || loading) return;
    setQ(t); setError(""); setStore("הכול"); setSort("price");
    // Instant repeat searches from session cache (10 minutes)
    try {
      const cached = JSON.parse(sessionStorage.getItem("sefer-search:" + t) || "null");
      if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
        setData(cached.body); setSearchedAt(new Date(cached.at));
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        return;
      }
    } catch {}
    setLoading(true);
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(t)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "החיפוש נכשל");
      try { sessionStorage.setItem("sefer-search:" + t, JSON.stringify({ at: Date.now(), body: j })); } catch {}
      setData(j);
      setSearchedAt(new Date());
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { setError(e.message); setData(null); }
    setLoading(false);
  }

  const offers = useMemo(() => {
    if (!data) return [];
    let list = data.offers.filter((o) => (!inStockOnly || o.inStock) && (store === "הכול" || o.store === store));
    if (sort === "discount") list = [...list].sort((a, b) => b.discount - a.discount || a.price - b.price);
    if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sort === "price") list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "total") list = [...list].sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity) || a.price - b.price);
    return list;
  }, [data, inStockOnly, store, sort]);

  const stores = data ? ["הכול", ...new Set(data.offers.map((o) => o.store))] : [];
  const cheapest = offers.length ? Math.min(...offers.map((o) => o.price)) : null;
  const sortedPrices = offers.map((o) => o.price).sort((a, b) => a - b);
  const median = sortedPrices.length ? sortedPrices[Math.floor(sortedPrices.length / 2)] : null;
  const best = sort === "price" && offers.length ? offers[0] : null;
  const rest = best ? offers.slice(1) : offers;
  const timeStr = searchedAt ? searchedAt.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) : "";

  const offerRow = (o, rank) => (
    <m.article className="row" key={o.id} initial={rank <= 8 ? { opacity: 0, y: 10 } : false} whileInView={rank <= 8 ? { opacity: 1, y: 0 } : undefined} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.32, delay: Math.min(rank - 1, 7) * 0.035, ease: [0.22, 1, 0.36, 1] }}>
      <span className={"rank" + (rank <= 3 ? " medal-" + rank : "")} aria-hidden="true">{rank}</span>
      <div className="thumb">
        <BookImg src={o.image} />
        {o.discount > 0 && <span className="disc">−{o.discount}%</span>}
      </div>
      <div className="row-body">
        <h3>{o.title}</h3>
        <div className="meta">
          <span className="store">{o.store}</span>
          <span className={"stock" + (o.inStock ? "" : " out")}><i aria-hidden="true" />{o.inStock ? "במלאי" : "אזל מהמלאי"}</span>
          {o.editionLabel && <span className="edition">{o.editionLabel}</span>}
        </div>
        <div className="ship-line">{o.total != null
          ? <>כולל משלוח: <b>{fmt(o.total)}</b> <span>({o.shippingNote})</span></>
          : <span>{o.shippingNote || "משלוח לא ידוע"}</span>}</div>
      </div>
      <div className="row-side">
        <div className="price-row">
          <Price className="price" value={o.price} />
          {o.regular && o.regular > o.price && <s>{fmt(o.regular)}</s>}
        </div>
        <a className="buy" href={o.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות <span aria-hidden="true">←</span></a>
        <button type="button" className={"save-btn" + (isWatched(o) ? " on" : "")} onClick={() => toggleWatch(o)} aria-pressed={isWatched(o)}>
          {isWatched(o) ? "♥ נשמר להתראה" : "♡ שמור להתראת מחיר"}
        </button>
      </div>
    </m.article>
  );

  return (
    <LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user">
    <div className="page">
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="brand-mark" aria-hidden="true">ס</span>
          <span className="brand-text"><b>ספר־מחיר</b><small>השוואת מחירי ספרי קודש</small></span>
        </a>
        <nav className="topnav" aria-label="ניווט">
          <a href="#deals">מבצעים</a>
          <a href="#watch">השמורים שלי{watch.length ? ` (${watch.length})` : ""}</a>
          <a href="#stores">החנויות</a>
        </nav>
        <span className="live-badge"><i aria-hidden="true" /> מחירים חיים</span>
      </header>

      <section className="hero">
        <m.div className="hero-inner" {...rise}>
          <div className="ornament" aria-hidden="true"><span /><i>◆</i><span /></div>
          <p className="eyebrow">12 חנויות · מחיר אחד מנצח</p>
          <h1>הספר שאתם רוצים.<br /><em>במחיר שלא צריך לנחש.</em></h1>
          <p className="sub">אנחנו סורקים בשבילכם 12 חנויות ספרי קודש בישראל בזמן אמת, מקבצים מהדורות, מוסיפים משלוח כשידוע — ומציגים את הזול ביותר ראשון.</p>
          <form className="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <span className="search-icon"><SearchIcon /></span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="איזה ספר מחפשים?" aria-label="חיפוש ספר" enterKeyHint="search" />
            {q && <button type="button" className="clear" aria-label="נקה חיפוש" onClick={() => setQ("")}>×</button>}
            <button className="search-btn" disabled={loading}>{loading ? "בודק מחירים…" : "מצאו את המחיר הזול"}</button>
          </form>
          <div className="img-search">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
              onChange={(e) => onImage(e.target.files?.[0])} />
            <button type="button" className="img-btn" onClick={() => fileRef.current?.click()}>📷 חיפוש לפי תמונת כריכה</button>
            {ocr && <p className="ocr-note" role="status">{ocr}</p>}
            {ocrText !== "" && (
              <form className="ocr-form" onSubmit={(e) => { e.preventDefault(); search(ocrText); }}>
                <input value={ocrText} onChange={(e) => setOcrText(e.target.value)} aria-label="שם הספר שזוהה" />
                <button type="submit" className="search-btn">חפש את זה</button>
              </form>
            )}
          </div>
          <div className="chips" aria-label="חיפושים פופולריים">
            <span className="chips-label">פופולרי:</span>
            {CHIPS.map((c) => <m.button key={c} whileTap={{ scale: 0.96 }} onClick={() => search(c)}>{c}</m.button>)}
          </div>
          <div className="proof" aria-label="נתוני האתר">
            <div><b><NumberFlow value={12} locales="he-IL" /></b><span>חנויות נבדקות</span></div>
            <div><b>חי</b><span>מחירים בזמן אמת</span></div>
            <div><b>₪0</b><span>בלי הרשמה ותשלום</span></div>
          </div>
          <ul className="trust">
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> מחירים חיים מהחנויות</li>
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> בלי הרשמה ובלי תשלום</li>
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> קנייה ישירה בחנות</li>
          </ul>
        </m.div>
        <m.aside className="hero-visual" aria-hidden="true" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}>
          <div className="hero-card">
            <div className="hero-card-head">
              <span className="hero-card-tag">הזול ביותר ראשון</span>
              <span className="hero-ring"><b>12</b><small>חנויות</small></span>
            </div>
            <b className="hero-card-title">אותה מהדורה, כל החנויות</b>
            <p>מחיר · משלוח · מלאי · הנחה</p>
            <div className="hero-rows">
              <div className="hero-row win"><span className="hero-check">✓</span><span>המחיר הזול ביותר</span><b>ראשון</b></div>
              <div className="hero-row"><span className="hero-dot" /><span>כולל משלוח כשידוע</span><b>מושווה</b></div>
              <div className="hero-row"><span className="hero-dot" /><span>מלאי והנחות בזמן אמת</span><b>חי</b></div>
            </div>
            <div className="hero-bars"><i style={{width:"42%"}} /><i style={{width:"68%"}} /><i style={{width:"88%"}} /></div>
          </div>
          <div className="hero-float f1">✓ במלאי</div>
          <div className="hero-float f2">בלי הרשמה</div>
        </m.aside>
      </section>

      <section className="store-strip" id="stores" aria-label="חנויות שנבדקות">
        <p>נבדק בכל חיפוש</p>
        <div className="store-names">{STORES.map((s) => <span key={s}>{s}</span>)}</div>
      </section>

      <main ref={resultsRef}>
        {error && <div className="msg err" role="alert">{error}. נסו שוב בעוד רגע.</div>}
        {loading && (
          <>
            <p className="loading-note"><span className="spinner" aria-hidden="true" /> בודק מחירים ב־12 חנויות…</p>
            <Skeleton />
          </>
        )}
        <section className="watch-section" id="watch">
          <h2 className="section-title">הספרים השמורים שלי</h2>
          {watch.length === 0 ? (
            <p className="note">שמרו ספר מהתוצאות ונסמן כאן ירידת מחיר בכל פתיחה של האתר. בלי חשבון ובלי שרת — ההתראה עובדת כשהאתר פתוח.</p>
          ) : (
            <>
              <div className="watch-actions">
                <button type="button" className="new-search" onClick={shareWatch}>שתף רשימה בקישור</button>
                {"Notification" in window && Notification.permission !== "granted" && (
                  <button type="button" className="new-search" onClick={() => Notification.requestPermission()}>אפשר התראות בדפדפן</button>
                )}
                {shareMsg && <span className="share-msg">{shareMsg}</span>}
              </div>
              <section className="list">
                {watch.map((w) => (
                  <article className="row" key={w.url}>
                    <div className="thumb"><BookImg src={w.image} /></div>
                    <div className="row-body">
                      <h3>{w.title}</h3>
                      <div className="meta"><span className="store">{w.store}</span>
                        {w.change < 0 && <span className="change down">ירד ב־{fmt(-w.change)} מאז הבדיקה הקודמת</span>}
                        {w.change > 0 && <span className="change up">עלה ב־{fmt(w.change)}</span>}
                        {w.change === 0 && <span className="change">ללא שינוי בבדיקה האחרונה</span>}
                      </div>
                    </div>
                    <div className="row-side">
                      <div className="price-row"><Price className="price" value={w.lastPrice ?? w.price} />
                        {w.lastPrice && w.lastPrice !== w.price && <s>{fmt(w.price)}</s>}</div>
                      <a className="buy" href={w.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות ←</a>
                      <button type="button" className="save-btn on" onClick={() => setWatch(watch.filter((x) => x.url !== w.url))}>הסר</button>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )}
        </section>

        <section className="deals-section" id="deals">
          <h2 className="section-title">המבצעים של היום</h2>
          {!deals ? <p className="note">טוען מבצעים חיים מהחנויות…</p>
            : deals.deals.length === 0 ? <p className="note">לא נמצאו מבצעים כרגע.</p>
            : (
              <>
                <p className="note">הנחות אמיתיות מהחנויות כרגע, מהגדולה לקטנה. נבדקו {deals.storesChecked?.length || 0} חנויות.</p>
                <section className="list">
                  {deals.deals.slice(0, 12).map((o, i) => offerRow({ ...o, shippingNote: "משלוח לא ידוע", total: null }, i + 1))}
                </section>
              </>
            )}
        </section>

        {!data && !loading && !error && (
          <section className="how" id="how">
            <h2 className="section-title">איך זה עובד</h2>
            <div className="how-grid">
              <div className="how-card"><span className="how-num">1</span><h3>מחפשים ספר</h3><p>שם הספר, הסט או אפילו קיצור — שו״ע, ש״ס, רמב״ם.</p></div>
              <div className="how-card"><span className="how-num">2</span><h3>משווים הכול</h3><p>מחירים חיים מ־12 חנויות, ממוינים מהזול ליקר, עם מלאי והנחות.</p></div>
              <div className="how-card"><span className="how-num">3</span><h3>קונים בזול</h3><p>לחיצה אחת ואתם בחנות עם המחיר הטוב ביותר. בלי מתווכים.</p></div>
            </div>
            <div className="popular">
              <h2 className="section-title">מחפשים עכשיו</h2>
              <div className="popular-grid">
                {CHIPS.map((c) => (
                  <button key={c} className="pop-card" onClick={() => search(c)}>
                    <span>{c}</span><span className="pop-arrow" aria-hidden="true">←</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
        {data && !loading && (
          <>
            <div className="results-head">
              <div>
                <h2>תוצאות עבור ״{data.query || q}״</h2>
                <p className="results-sub" aria-live="polite">{offers.length} הצעות · {data.storesChecked.length} חנויות נבדקו{timeStr ? ` · עודכן ${timeStr}` : ""}</p>
              </div>
              <button type="button" className="new-search" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>חיפוש חדש ↑</button>
            </div>

            <div className="summary">
              <m.div className="stat gold" {...rise}><span>הזול ביותר</span><b><Price value={cheapest} /></b></m.div>
              <m.div className="stat" {...rise} transition={{ ...rise.transition, delay: 0.04 }}><span>מחיר חציוני</span><b><Price value={median} /></b></m.div>
              <m.div className="stat" {...rise} transition={{ ...rise.transition, delay: 0.08 }}><span>הצעות</span><b><NumberFlow value={offers.length} locales="he-IL" /></b></m.div>
              <m.div className="stat" {...rise} transition={{ ...rise.transition, delay: 0.12 }}><span>חנויות</span><b><NumberFlow value={data.storesChecked.length} locales="he-IL" /></b></m.div>
            </div>

            <div className="filters">
              <label className="field"><span>חנות</span>
                <select value={store} onChange={(e) => setStore(e.target.value)}>
                  {stores.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="field"><span>מיון</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="price">מהזול ליקר</option>
                  <option value="total">מחיר כולל משלוח</option>
                  <option value="discount">הנחה גדולה קודם</option>
                  <option value="price-desc">מהיקר לזול</option>
                </select>
              </label>
              <div className="view-toggle" role="group" aria-label="תצוגה">
                <button type="button" className={view === "grouped" ? "on" : ""} onClick={() => setView("grouped")}>לפי מהדורה</button>
                <button type="button" className={view === "list" ? "on" : ""} onClick={() => setView("list")}>כל ההצעות</button>
              </div>
              <button type="button" className={"toggle" + (inStockOnly ? " on" : "")} aria-pressed={inStockOnly} onClick={() => setInStockOnly(!inStockOnly)}>
                <span className="toggle-track"><span className="toggle-dot" /></span> רק במלאי
              </button>
            </div>

            <p className="note">{data.note}</p>

            {offers.length === 0 && (
              <div className="empty">
                <div className="empty-mark" aria-hidden="true">?</div>
                <h3>לא נמצאו תוצאות</h3>
                <p>נסו שם קצר יותר של הספר, או כבו את סינון המלאי.</p>
              </div>
            )}

            {view === "grouped" && offers.length > 0 && (
              <section className="groups">
                {groupEditions(offers).map((g) => (
                  <article className="group-card" key={g.key}>
                    <header className="group-head">
                      <div>
                        <h3>{g.title}</h3>
                        <div className="meta">
                          {g.label && <span className="edition">{g.label}</span>}
                          <span>{g.offers.length} הצעות · {g.stores} חנויות</span>
                          {g.saving > 0 && <span className="change down">חיסכון עד {fmt(g.saving)} באותה מהדורה</span>}
                        </div>
                      </div>
                      <div className="group-best">
                        <span>הזול ביותר למהדורה זו</span>
                        <b><Price value={g.best.price} /></b>
                        {g.best.total != null && <small>כולל משלוח {fmt(g.best.total)}</small>}
                      </div>
                    </header>
                    <div className="group-offers">
                      {g.offers.map((o, i) => offerRow(o, i + 1))}
                    </div>
                  </article>
                ))}
              </section>
            )}
            {view === "list" && best && (
              <m.article className="best-card" {...rise}>
                <div className="best-badge">◆ המחיר הזול ביותר ◆</div>
                <div className="best-thumb">
                  <BookImg src={best.image} />
                  {best.discount > 0 && <span className="disc">−{best.discount}%</span>}
                </div>
                <div className="best-body">
                  <h3>{best.title}</h3>
                  <div className="meta">
                    <span className="store">{best.store}</span>
                    <span className={"stock" + (best.inStock ? "" : " out")}><i aria-hidden="true" />{best.inStock ? "במלאי" : "אזל מהמלאי"}</span>
                  </div>
                </div>
                <div className="best-side">
                  <div className="price-row">
                    <Price className="price big" value={best.price} />
                    {best.regular && best.regular > best.price && <s>{fmt(best.regular)}</s>}
                  </div>
                  <a className="buy gold" href={best.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות <span aria-hidden="true">←</span></a>
                </div>
              </m.article>
            )}

            {view === "list" && (
              <section className="list">
                {rest.map((o, i) => offerRow(o, (best ? 2 : 1) + i))}
              </section>
            )}
            {data.storesFailed.length > 0 && <p className="note failed">חנויות שלא הגיבו הפעם: {data.storesFailed.join(", ")}</p>}
          </>
        )}
      </main>

      <footer>
        <div className="foot-inner">
          <div className="brand light">
            <span className="brand-mark" aria-hidden="true">ס</span>
            <span className="brand-text"><b>ספר־מחיר</b><small>השוואת מחירי ספרי קודש</small></span>
          </div>
          <p>המחירים נשלפים חיים מהחנויות ועשויים להשתנות. הקנייה והמשלוח מתבצעים בחנות עצמה.</p>
        </div>
      </footer>
    </div>
    </MotionConfig></LazyMotion>
  );
}
createRoot(document.getElementById("root")).render(<App />);
