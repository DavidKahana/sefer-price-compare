import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CHIPS = ["משנה ברורה", "סט ש״ס", "סידור", "פניני הלכה", "חומש מקראות גדולות", "ליקוטי מוהר״ן", "שו״ע", "תהילים"];
const fmt = (n) => "₪" + (Number.isInteger(n) ? n.toLocaleString("he-IL") : n.toFixed(2));

function Ornament() {
  return (
    <div className="ornament" aria-hidden="true">
      <span className="orn-line" /><span className="orn-diamond" /><span className="orn-line" />
    </div>
  );
}

function Skeleton() {
  return (
    <section className="grid" aria-label="טוען תוצאות">
      {Array.from({ length: 8 }).map((_, i) => (
        <article className="card skeleton" key={i}>
          <div className="sk-img" /><div className="sk-line wide" /><div className="sk-line" />
          <div className="sk-line price" /><div className="sk-btn" />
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
  const resultsRef = useRef(null);

  async function search(term) {
    const t = (term ?? q).trim();
    if (!t) return;
    setQ(t); setLoading(true); setError(""); setStore("הכול");
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(t)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "החיפוש נכשל");
      setData(j);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { setError(e.message); setData(null); }
    setLoading(false);
  }

  const offers = useMemo(() => {
    if (!data) return [];
    let list = data.offers.filter((o) => (!inStockOnly || o.inStock) && (store === "הכול" || o.store === store));
    if (sort === "discount") list = [...list].sort((a, b) => b.discount - a.discount);
    if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    if (sort === "price") list = [...list].sort((a, b) => a.price - b.price);
    return list;
  }, [data, inStockOnly, store, sort]);

  const stores = data ? ["הכול", ...new Set(data.offers.map((o) => o.store))] : [];
  const cheapest = offers.length ? Math.min(...offers.map((o) => o.price)) : null;
  const sortedPrices = offers.map((o) => o.price).sort((a, b) => a - b);
  const median = sortedPrices.length ? sortedPrices[Math.floor(sortedPrices.length / 2)] : null;
  const saving = median && cheapest && median > cheapest ? Math.round(((median - cheapest) / median) * 100) : 0;

  return (
    <div className="page">
      <header className="hero">
        <div className="hero-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">ס</span>
            <span className="brand-name">ספר־מחיר</span>
          </div>
          <Ornament />
          <h1>אותו ספר.<br />מחיר אחר לגמרי.</h1>
          <p className="sub">משווים מחירים חיים בין חנויות ספרי הקודש בישראל — וקונים בזול, בלי לעבור חנות־חנות.</p>
          <form className="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.2"/><path d="m20 20-3.8-3.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="איזה ספר מחפשים? למשל: משנה ברורה" aria-label="חיפוש ספר" />
            <button disabled={loading}>{loading ? "בודק…" : "השוו מחירים"}</button>
          </form>
          <div className="chips" aria-label="חיפושים פופולריים">
            {CHIPS.map((c) => <button key={c} onClick={() => search(c)}>{c}</button>)}
          </div>
          <div className="trust">
            <span>מחירים חיים מהחנויות</span><i aria-hidden="true">◆</i>
            <span>בלי הרשמה</span><i aria-hidden="true">◆</i>
            <span>קנייה ישירה בחנות</span>
          </div>
        </div>
      </header>

      <main ref={resultsRef}>
        {error && <div className="msg err" role="alert">{error}. נסו שוב בעוד רגע.</div>}
        {loading && (
          <>
            <p className="loading-note"><span className="spinner" aria-hidden="true" /> בודק מחירים בכל החנויות…</p>
            <Skeleton />
          </>
        )}
        {!data && !loading && !error && (
          <section className="how">
            <div className="how-card"><span className="how-num">א</span><h2>מחפשים ספר</h2><p>שם הספר, הסט או אפילו קיצור — שו״ע, ש״ס, רמב״ם.</p></div>
            <div className="how-card"><span className="how-num">ב</span><h2>משווים הכול</h2><p>מחירים חיים מכל החנויות, ממוינים מהזול ליקר.</p></div>
            <div className="how-card"><span className="how-num">ג</span><h2>קונים בזול</h2><p>לחיצה אחת ואתם בחנות עם המחיר הטוב ביותר.</p></div>
          </section>
        )}
        {data && !loading && (
          <>
            <div className="results-head">
              <h2>תוצאות עבור ״{data.query || q}״</h2>
              {saving > 0 && <p className="saving">המחיר הזול נמוך ב־{saving}% מהמחיר החציוני</p>}
            </div>
            <div className="summary">
              <div className="stat"><span>הצעות</span><b>{offers.length}</b></div>
              <div className="stat gold"><span>הזול ביותר</span><b>{cheapest ? fmt(cheapest) : "—"}</b></div>
              <div className="stat"><span>מחיר חציוני</span><b>{median ? fmt(median) : "—"}</b></div>
              <div className="stat"><span>חנויות שנבדקו</span><b>{data.storesChecked.length}</b></div>
            </div>
            <p className="note">{data.note}</p>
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
                <span className="toggle-dot" /> רק במלאי
              </button>
            </div>
            {offers.length === 0 && (
              <div className="empty">
                <div className="empty-mark" aria-hidden="true">?</div>
                <h3>לא נמצאו תוצאות</h3>
                <p>נסו שם קצר יותר של הספר, או כבו את סינון המלאי.</p>
              </div>
            )}
            <section className="grid">
              {offers.map((o, i) => (
                <article className={"card" + (i === 0 && sort === "price" ? " best" : "")} key={o.id}>
                  {i === 0 && sort === "price" && <div className="badge">הזול ביותר</div>}
                  <div className="img-wrap">
                    {o.image ? <img src={o.image} alt={o.title} loading="lazy" /> : <div className="noimg" aria-hidden="true">ס</div>}
                    {o.discount > 0 && <span className="disc">−{o.discount}%</span>}
                  </div>
                  <h3>{o.title}</h3>
                  <div className="meta">
                    <span className="store">{o.store}</span>
                    <span className={"stock" + (o.inStock ? "" : " out")}><i aria-hidden="true" />{o.inStock ? "במלאי" : "אזל מהמלאי"}</span>
                  </div>
                  <div className="price-row">
                    <span className="price">{fmt(o.price)}</span>
                    {o.regular && o.regular > o.price && <s>{fmt(o.regular)}</s>}
                  </div>
                  <a className="buy" href={o.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות <span aria-hidden="true">←</span></a>
                </article>
              ))}
            </section>
            {data.storesFailed.length > 0 && <p className="note failed">חנויות שלא הגיבו הפעם: {data.storesFailed.join(", ")}</p>}
          </>
        )}
      </main>
      <footer>
        <Ornament />
        <p>המחירים נשלפים חיים מהחנויות ועשויים להשתנות. הקנייה מתבצעת בחנות עצמה.</p>
        <p className="foot-brand">ספר־מחיר · השוואת מחירי ספרי קודש</p>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
