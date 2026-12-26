import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const CHIPS = ["משנה ברורה", "סט ש״ס", "סידור", "פניני הלכה", "חומש מקראות גדולות", "ליקוטי מוהר״ן", "שו״ע", "תהילים"];
const fmt = (n) => "₪" + (Number.isInteger(n) ? n : n.toFixed(2));

function App() {
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [inStockOnly, setInStockOnly] = useState(true);
  const [store, setStore] = useState("הכול");
  const [sort, setSort] = useState("price");

  async function search(term) {
    const t = (term ?? q).trim();
    if (!t) return;
    setQ(t); setLoading(true); setError(""); setStore("הכול");
    try {
      const r = await fetch(`/api/search?q=${encodeURIComponent(t)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "החיפוש נכשל");
      setData(j);
    } catch (e) { setError(e.message); setData(null); }
    setLoading(false);
  }

  const offers = useMemo(() => {
    if (!data) return [];
    let list = data.offers.filter((o) => (!inStockOnly || o.inStock) && (store === "הכול" || o.store === store));
    if (sort === "discount") list = [...list].sort((a, b) => b.discount - a.discount);
    if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [data, inStockOnly, store, sort]);

  const stores = data ? ["הכול", ...new Set(data.offers.map((o) => o.store))] : [];
  const cheapest = offers[0];
  const median = offers.length ? offers[Math.floor(offers.length / 2)].price : null;

  return (
    <div className="page">
      <header className="hero">
        <div className="brand">📚 ספר־מחיר</div>
        <h1>השוואת מחירי ספרי קודש</h1>
        <p>מחפשים ספר, רואים מחירים חיים בכל החנויות, קונים בזול.</p>
        <form className="search" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="למשל: משנה ברורה, סט ש״ס, סידור…" aria-label="חיפוש ספר" />
          <button disabled={loading}>{loading ? "מחפש…" : "חפש מחירים"}</button>
        </form>
        <div className="chips">{CHIPS.map((c) => <button key={c} onClick={() => search(c)}>{c}</button>)}</div>
      </header>

      <main>
        {error && <div className="msg err">{error}. נסו שוב בעוד רגע.</div>}
        {loading && <div className="msg">בודק מחירים בחנויות… זה לוקח כמה שניות.</div>}
        {!data && !loading && !error && (
          <section className="how">
            <div><b>1</b><span>מחפשים ספר או סט</span></div>
            <div><b>2</b><span>משווים מחירים חיים בין החנויות</span></div>
            <div><b>3</b><span>לוחצים וקונים בחנות הזולה</span></div>
          </section>
        )}
        {data && !loading && (
          <>
            <div className="summary">
              <div><span>תוצאות</span><b>{offers.length}</b></div>
              <div><span>הזול ביותר</span><b>{cheapest ? fmt(cheapest.price) : "—"}</b></div>
              <div><span>מחיר חציוני</span><b>{median ? fmt(median) : "—"}</b></div>
              <div><span>חנויות שנבדקו</span><b>{data.storesChecked.length}</b></div>
            </div>
            <p className="note">⚠️ {data.note}</p>
            <div className="filters">
              <select value={store} onChange={(e) => setStore(e.target.value)} aria-label="חנות">
                {stores.map((s) => <option key={s}>{s}</option>)}
              </select>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="מיון">
                <option value="price">מהזול ליקר</option>
                <option value="discount">הנחה גדולה קודם</option>
                <option value="price-desc">מהיקר לזול</option>
              </select>
              <label><input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} /> רק במלאי</label>
            </div>
            {offers.length === 0 && <div className="msg">לא נמצאו תוצאות. נסו שם קצר יותר של הספר.</div>}
            <section className="grid">
              {offers.map((o, i) => (
                <article className="card" key={o.id}>
                  {i === 0 && sort === "price" && <div className="badge">הזול ביותר</div>}
                  {o.image ? <img src={o.image} alt="" loading="lazy" /> : <div className="noimg">📖</div>}
                  <h3>{o.title}</h3>
                  <div className="store">{o.store} · {o.inStock ? "במלאי" : "אזל"}</div>
                  <div className="price">{fmt(o.price)}
                    {o.regular && <s>{fmt(o.regular)}</s>}
                    {o.discount > 0 && <span className="disc">−{o.discount}%</span>}
                  </div>
                  <a className="buy" href={o.url} target="_blank" rel="noopener noreferrer">לקנייה בחנות ←</a>
                </article>
              ))}
            </section>
            {data.storesFailed.length > 0 && <p className="note">חנויות שלא הגיבו הפעם: {data.storesFailed.join(", ")}</p>}
          </>
        )}
      </main>
      <footer>המחירים נשלפים חיים מהחנויות ועשויים להשתנות. הקנייה מתבצעת בחנות עצמה.</footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
