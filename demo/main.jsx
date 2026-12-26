import React, { useState, useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { cafeTwin, formatMoney } from "./cafe.js";
import "./style.css";
let storage;
try {
  storage = window.localStorage;
} catch {}
const twin = cafeTwin(storage);
const STAGES = ["received", "preparing", "ready", "collected"];
const actions = {
  received: "Start preparing",
  preparing: "Mark ready",
  ready: "Hand over",
};
const labels = {
  received: "Received",
  preparing: "Preparing",
  ready: "Ready for pickup",
  collected: "Collected",
};
function Art({ type }) {
  const drinks = ["coffee", "cold", "matcha"].includes(type);
  return (
    <svg viewBox="0 0 120 98" aria-hidden="true" className={`art ${type}`}>
      <ellipse
        cx="61"
        cy="83"
        rx="35"
        ry="6"
        fill="currentColor"
        opacity=".12"
      />
      {drinks ? (
        <>
          <path
            d="M36 22h48l-6 54q-18 8-36 0z"
            fill={
              type === "coffee"
                ? "#dac2a2"
                : type === "cold"
                  ? "#b78260"
                  : "#97a973"
            }
            stroke="#51483c"
            strokeWidth="1.5"
          />
          <ellipse
            cx="60"
            cy="22"
            rx="24"
            ry="7"
            fill={
              type === "coffee"
                ? "#785038"
                : type === "cold"
                  ? "#4d3023"
                  : "#5d783f"
            }
            stroke="#51483c"
          />
          <path
            d="M42 27l6 43"
            stroke="white"
            opacity=".45"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {type === "coffee" ? (
            <>
              <path
                d="M84 34c21-10 27 18-2 20"
                fill="none"
                stroke="#51483c"
                strokeWidth="5"
              />
              <path
                d="M51 20c2-5 6-4 9 2 5-5 10-5 12-1"
                stroke="#f3e5d3"
                strokeWidth="2.5"
                fill="none"
              />
            </>
          ) : (
            <>
              <path
                d="M65 12l8-8"
                stroke="#51483c"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M46 39l13-6 9 12-11 9zM63 59l11-6 5 11-12 5z"
                stroke="#fff"
                opacity=".65"
                fill="none"
                strokeWidth="2"
              />
            </>
          )}
        </>
      ) : type === "croissant" ? (
        <>
          <path
            d="M22 65c4-27 27-39 41-38 22 2 36 18 37 40L84 55c-9-9-19-12-25-11-16 2-20 7-29 18z"
            fill="#cb8743"
            stroke="#89501e"
            strokeWidth="1.7"
          />
          <path
            d="M40 36l6 15M56 28l2 16M76 33l-6 13M89 44l-11 8"
            stroke="#f0c081"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : type === "toast" ? (
        <>
          <path
            d="M27 39l51-15 24 34-51 21z"
            fill="#ba885a"
            stroke="#795433"
            strokeWidth="3"
          />
          <path d="M34 41l41-12 18 24-42 19z" fill="#d9b582" />
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M${42 + i * 10} ${40 + i * 2}q15-8 17 9l-11 5z`}
              fill="#75935e"
              stroke="#446e41"
              strokeWidth="1.4"
            />
          ))}
        </>
      ) : (
        <>
          <path
            d="M32 42l42-18 20 18v28L48 84 32 65z"
            fill="#e8ba62"
            stroke="#ab7b39"
            strokeWidth="1.8"
          />
          <path
            d="M32 42l42-18 20 18-45 17z"
            fill="#f8e7b2"
            stroke="#ab7b39"
            strokeWidth="1.2"
          />
          <path
            d="M55 40l16-6"
            stroke="#9ca75e"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
function App() {
  const revision = useSyncExternalStore(
    twin.subscribe,
    twin.getRevision,
    twin.getRevision,
  );
  const role = twin.getRole();
  const orders = twin.get("/orders");
  const products = twin.get("/menu");
  const [cart, setCart] = useState({});
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");
  const [last, setLast] = useState(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [showReset, setShowReset] = useState(false);
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("./sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = products.reduce(
    (sum, p) => sum + p.price * (cart[p.id] || 0),
    0,
  );
  const active = orders.filter((o) => o.stage !== "collected");
  const change = (id, d) =>
    setCart((c) => ({
      ...c,
      [id]: Math.max(0, Math.min(20, (c[id] || 0) + d)),
    }));
  const place = () => {
    setError("");
    try {
      const order = twin.post("/orders", {
        items: Object.entries(cart)
          .filter(([, qty]) => qty > 0)
          .map(([id, qty]) => ({ id, qty })),
      });
      setCart({});
      setLast(order.id);
    } catch (e) {
      setError(e.message);
    }
  };
  const advance = (o) => {
    try {
      twin.request("PATCH", "/orders/stage", {
        id: o.id,
        stage: STAGES[STAGES.indexOf(o.stage) + 1],
      });
      setError("");
    } catch (e) {
      setError(e.message);
    }
  };
  const reset = () => {
    twin.reset();
    setCart({});
    setLast(null);
    setError("");
    setShowReset(false);
    setFilter("All");
  };
  return (
    <main>
      <header className="top">
        <div className="brand">
          <span className="twinmark">
            <i />
            <i />
          </span>
          <strong>
            AppTwin<span className="period">.</span>
          </strong>
          <span className="version">0.1</span>
        </div>
        <div className="topright">
          <span
            className="local"
            aria-label={offlineReady ? "Offline shell ready" : "Local demo"}
          >
            <b />{" "}
            {online
              ? offlineReady
                ? "Offline ready"
                : "Local demo"
              : "Offline · working"}
          </span>
          <button className="quiet" onClick={() => setShowReset(!showReset)}>
            Reset demo <span aria-hidden="true">↺</span>
          </button>
        </div>
      </header>
      <div className="mast">
        <div>
          <p className="eyebrow">THE LIVE EXAMPLE / 001</p>
          <h1>
            One café.
            <br />
            Two perspectives.
          </h1>
          <p className="lede">
            Place an order as a guest. Switch to the kitchen and make it real.
            No accounts, server, or payments.
          </p>
        </div>
        <div className="info">
          <div className="status">
            <span className="smallcaps">DEMO ENVIRONMENT</span>
            <span className="green-dot" /> Synthetic data only
          </div>
          <div className="status">
            <span className="smallcaps">NETWORK</span>
            <span>
              {offlineReady ? "Offline shell ready" : "Local API only"}
            </span>
          </div>
          <div className="status">
            <span className="smallcaps">ORDERS THIS SESSION</span>
            <span className="counter">
              {orders.length.toString().padStart(2, "0")}
            </span>
          </div>
        </div>
      </div>
      {showReset && (
        <div className="notice" role="alert">
          <div>
            <strong>Start again?</strong>
            <p>This clears the locally saved synthetic orders for this demo.</p>
          </div>
          <button className="secondary" onClick={() => setShowReset(false)}>
            Cancel
          </button>
          <button className="primary" onClick={reset}>
            Clear demo
          </button>
        </div>
      )}
      {twin.getStorageWarning() && (
        <p role="alert" className="error">
          {twin.getStorageWarning()}
        </p>
      )}
      <div className="workspace">
        <div className="workspace-head">
          <div className="cafelogo">
            <span className="sun">✳</span>
            <div>
              <b>morning.</b>
              <small>NEIGHBORHOOD CAFÉ</small>
            </div>
          </div>
          <div className="segmented" aria-label="Demo role">
            <button
              aria-pressed={role === "guest"}
              onClick={() => {
                twin.setRole("guest");
                setError("");
              }}
            >
              01 / Guest
            </button>
            <button
              aria-pressed={role === "staff"}
              onClick={() => {
                twin.setRole("staff");
                setError("");
              }}
            >
              02 / Kitchen
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {role === "guest" ? (
          <div className="guest layout">
            <div>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">GOOD MORNING</p>
                  <h2>Something delicious?</h2>
                </div>
                <span>6 items</span>
              </div>
              <div className="filters">
                {["All", "Coffee", "Bakery", "Kitchen"].map((f) => (
                  <button
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    key={f}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="menu">
                {products
                  .filter((p) => filter === "All" || p.group === filter)
                  .map((p) => (
                    <article key={p.id} className="product">
                      <div className="artbox">
                        <Art type={p.art} />
                      </div>
                      <div className="productbody">
                        <h3>{p.name}</h3>
                        <p>{p.detail}</p>
                        <div className="product-bottom">
                          <strong>{formatMoney(p.price)}</strong>
                          <div className="quantity">
                            <button
                              aria-label={`Remove ${p.name}`}
                              disabled={!cart[p.id]}
                              onClick={() => change(p.id, -1)}
                            >
                              −
                            </button>
                            <span>{cart[p.id] || 0}</span>
                            <button
                              aria-label={`Add ${p.name}`}
                              disabled={(cart[p.id] || 0) >= 20}
                              onClick={() => change(p.id, 1)}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
              </div>
            </div>
            <aside className="sidebar">
              <section className="receipt">
                <p className="eyebrow">PICKUP / YOUR BAG</p>
                <h2>
                  Your order <small>{count}</small>
                </h2>
                {count === 0 ? (
                  <p className="muted">
                    Add something from the menu to get started.
                  </p>
                ) : (
                  <ul className="lineitems">
                    {products
                      .filter((p) => cart[p.id])
                      .map((p) => (
                        <li key={p.id}>
                          <span>
                            {cart[p.id]} × {p.name}
                          </span>
                          <b>{formatMoney(cart[p.id] * p.price)}</b>
                        </li>
                      ))}
                  </ul>
                )}
                <div className="subtotal">
                  <span>Total</span>
                  <strong>{formatMoney(total)}</strong>
                </div>
                <button
                  className="primary wide"
                  onClick={place}
                  disabled={!count}
                >
                  Place demo order <span>→</span>
                </button>
                <p className="small muted">No real payment will be taken.</p>
              </section>
              <section className="order-watch">
                <p className="eyebrow">TRACK YOUR ORDERS</p>
                {orders.length === 0 ? (
                  <p className="muted">
                    Updates from the kitchen will appear here.
                  </p>
                ) : (
                  orders
                    .slice()
                    .reverse()
                    .map((o) => (
                      <article key={o.id} className="track" data-order={o.id}>
                        <div className="track-head">
                          <strong>Order #{o.id}</strong>
                          <span>{formatMoney(o.total)}</span>
                        </div>
                        <span className={`stage ${o.stage}`}>
                          {labels[o.stage]}
                        </span>
                        <div className="progress">
                          {STAGES.map((s, i) => (
                            <i
                              key={s}
                              className={
                                i <= STAGES.indexOf(o.stage) ? "filled" : ""
                              }
                            />
                          ))}
                        </div>
                        {last === o.id && o.stage === "received" && (
                          <p className="small muted">
                            Switch to Kitchen to advance this order.
                          </p>
                        )}
                      </article>
                    ))
                )}
              </section>
            </aside>
          </div>
        ) : (
          <div className="kitchen">
            <div className="section-heading">
              <div>
                <p className="eyebrow">BEHIND THE COUNTER</p>
                <h2>Kitchen board</h2>
              </div>
              <span>{active.length} active</span>
            </div>
            <p className="muted">
              A real local order queue. Advance each ticket and switch back to
              the guest view.
            </p>
            <div className="lanes">
              {STAGES.map((s) => (
                <section className="lane" key={s}>
                  <h3>
                    {labels[s]}{" "}
                    <span>{orders.filter((o) => o.stage === s).length}</span>
                  </h3>
                  {orders.filter((o) => o.stage === s).length === 0 ? (
                    <p className="empty">No orders</p>
                  ) : (
                    orders
                      .filter((o) => o.stage === s)
                      .map((o) => (
                        <article
                          className="kitchen-ticket"
                          key={o.id}
                          data-order={o.id}
                        >
                          <div className="track-head">
                            <strong>#{o.id}</strong>
                            <b>{formatMoney(o.total)}</b>
                          </div>
                          <ul>
                            {o.items.map((i) => (
                              <li key={i.id}>
                                {i.qty} × {i.name}
                              </li>
                            ))}
                          </ul>
                          {actions[o.stage] && (
                            <button
                              className="primary wide"
                              onClick={() => advance(o)}
                            >
                              {actions[o.stage]} <span>→</span>
                            </button>
                          )}
                        </article>
                      ))
                  )}
                </section>
              ))}
            </div>
          </div>
        )}
        <div className="workspace-foot">
          <span>
            <b /> Local state · no production API
          </span>
          <span>DEMO DATA / RESET ANYTIME</span>
        </div>
      </div>
      <footer>
        <div>
          <strong>AppTwin</strong> · one explicit local API, real interactive
          flows.
        </div>
        <nav className="footer-links" aria-label="Developer resources">
          <a href="https://github.com/Axiki/apptwin#use-the-engine-in-your-app" target="_blank" rel="noopener noreferrer">Use AppTwin in your app</a>
          <a href="https://github.com/Axiki/apptwin/labels/good%20first%20issue" target="_blank" rel="noopener noreferrer">Pick a first issue</a>
        </nav>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
