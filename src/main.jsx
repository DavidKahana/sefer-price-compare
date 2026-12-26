import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CHIPS = ["משנה ברורה", "סט ש״ס", "סידור", "פניני הלכה", "חומש מקראות גדולות", "ליקוטי מוהר״ן", "שו״ע", "תהילים"];
const STORES = ["יפה נוף פלדהיים", "לומדים", "ספריית דרך חיים", "קודשבוק", "המרכז לספרי קודש", "ספרי קודש", "החנות המרכזית", "ספריית ברסלב", "קודש־לי", "ארטסקרול ישראל", "דברי שיר", "זול ספר"];
const fmt = (n) => "₪" + (Number.isInteger(n) ? n.toLocaleString("he-IL") : n.toFixed(2));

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

  async function search(term) {
    const t = (term ?? q).trim();
    if (!t || loading) return;
    setQ(t); setLoading(true); setError(""); setStore("הכול"); setSort("price");
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(t)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "החיפוש נכשל");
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
    <article className="row" key={o.id}>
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
        </div>
      </div>
      <div className="row-side">
        <div className="price-row">
          <span className="price">{fmt(o.price)}</span>
          {o.regular && o.regular > o.price && <s>{fmt(o.regular)}</s>}
        </div>
        <a className="buy" href={o.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות <span aria-hidden="true">←</span></a>
      </div>
    </article>
  );

  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="brand-mark" aria-hidden="true">ס</span>
          <span className="brand-text"><b>ספר־מחיר</b><small>השוואת מחירי ספרי קודש</small></span>
        </a>
        <nav className="topnav" aria-label="ניווט">
          <a href="#how">איך זה עובד</a>
          <a href="#stores">החנויות</a>
        </nav>
        <span className="live-badge"><i aria-hidden="true" /> מחירים חיים</span>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <div className="ornament" aria-hidden="true"><span /><i>◆</i><span /></div>
          <p className="eyebrow">משווים לפני שקונים</p>
          <h1>אותו ספר קודש.<br /><em>מחיר אחר לגמרי.</em></h1>
          <p className="sub">חיפוש אחד בודק את המחיר ב־12 חנויות ספרי קודש בישראל, בזמן אמת, ומציג את הזול ביותר ראשון.</p>
          <form className="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <span className="search-icon"><SearchIcon /></span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="איזה ספר מחפשים? למשל: משנה ברורה" aria-label="חיפוש ספר" enterKeyHint="search" />
            {q && <button type="button" className="clear" aria-label="נקה חיפוש" onClick={() => setQ("")}>×</button>}
            <button className="search-btn" disabled={loading}>{loading ? "בודק מחירים…" : "השוו מחירים"}</button>
          </form>
          <div className="chips" aria-label="חיפושים פופולריים">
            <span className="chips-label">פופולרי:</span>
            {CHIPS.map((c) => <button key={c} onClick={() => search(c)}>{c}</button>)}
          </div>
          <div className="proof" aria-label="נתוני האתר">
            <div><b>12</b><span>חנויות נבדקות</span></div>
            <div><b>חי</b><span>מחירים בזמן אמת</span></div>
            <div><b>₪0</b><span>בלי הרשמה ותשלום</span></div>
          </div>
          <ul className="trust">
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> מחירים חיים מהחנויות</li>
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> בלי הרשמה ובלי תשלום</li>
            <li><Icon d="M20 6 9 17l-5-5" size={16} /> קנייה ישירה בחנות</li>
          </ul>
        </div>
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
              <div className="stat gold"><span>הזול ביותר</span><b>{cheapest ? fmt(cheapest) : "—"}</b></div>
              <div className="stat"><span>מחיר חציוני</span><b>{median ? fmt(median) : "—"}</b></div>
              <div className="stat"><span>הצעות</span><b>{offers.length}</b></div>
              <div className="stat"><span>חנויות</span><b>{data.storesChecked.length}</b></div>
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
                  <option value="discount">הנחה גדולה קודם</option>
                  <option value="price-desc">מהיקר לזול</option>
                </select>
              </label>
              <button type="button" className={"toggle" + (inStockOnly ? " on" : "")} aria-pressed={inStockOnly} onClick={() => setInStockOnly(!inStockOnly)}>
                <span className="toggle-track"><span className="toggle-dot" /></span> רק במלאי
              </button>
            </div>

            <p className="note">{data.note} המחירים אינם כוללים משלוח.</p>

            {offers.length === 0 && (
              <div className="empty">
                <div className="empty-mark" aria-hidden="true">?</div>
                <h3>לא נמצאו תוצאות</h3>
                <p>נסו שם קצר יותר של הספר, או כבו את סינון המלאי.</p>
              </div>
            )}

            {best && (
              <article className="best-card">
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
                    <span className="price big">{fmt(best.price)}</span>
                    {best.regular && best.regular > best.price && <s>{fmt(best.regular)}</s>}
                  </div>
                  <a className="buy gold" href={best.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות <span aria-hidden="true">←</span></a>
                </div>
              </article>
            )}

            <section className="list">
              {rest.map((o, i) => offerRow(o, (best ? 2 : 1) + i))}
            </section>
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
  );
}
createRoot(document.getElementById("root")).render(<App />);
