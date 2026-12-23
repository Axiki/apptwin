import { createTwin } from "../src/index.js";
export const menu = Object.freeze([
  {
    id: "flatwhite",
    name: "Flat white",
    detail: "Double espresso, silky milk",
    price: 450,
    group: "Coffee",
    art: "coffee",
  },
  {
    id: "coldbrew",
    name: "Cold brew",
    detail: "Slow steeped, over ice",
    price: 500,
    group: "Coffee",
    art: "cold",
  },
  {
    id: "matcha",
    name: "Iced matcha",
    detail: "Ceremonial green tea, milk",
    price: 550,
    group: "Coffee",
    art: "matcha",
  },
  {
    id: "croissant",
    name: "Butter croissant",
    detail: "Flaky, baked this morning",
    price: 380,
    group: "Bakery",
    art: "croissant",
  },
  {
    id: "toast",
    name: "Avocado toast",
    detail: "Lemon, sea salt, sourdough",
    price: 800,
    group: "Kitchen",
    art: "toast",
  },
  {
    id: "cake",
    name: "Lemon loaf",
    detail: "Bright citrus, soft crumb",
    price: 420,
    group: "Bakery",
    art: "cake",
  },
]);
export const formatMoney = (cents) => `$${(cents / 100).toFixed(2)}`;
const stages = ["received", "preparing", "ready", "collected"];
const check = (condition, error, message, status = 400) => {
  if (!condition) error(status, message);
};
export function cafeTwin(storage) {
  return createTwin({
    id: "morning-cafe-demo",
    version: 1,
    seed: () => ({ nextOrder: 101, orders: [] }),
    roles: ["guest", "staff"],
    initialRole: "guest",
    storage,
    routes: [
      {
        method: "GET",
        path: "/menu",
        roles: ["guest", "staff"],
        handle: () => menu,
      },
      {
        method: "GET",
        path: "/orders",
        roles: ["guest", "staff"],
        handle: ({ state }) => state.orders,
      },
      {
        method: "POST",
        path: "/orders",
        roles: ["guest"],
        handle: ({ state, body, error }) => {
          check(
            body &&
              Array.isArray(body.items) &&
              body.items.length > 0 &&
              body.items.length <= menu.length,
            error,
            "Choose at least one item.",
          );
          const seen = new Set();
          const items = body.items.map(({ id, qty }) => {
            const product = menu.find((x) => x.id === id);
            check(
              product &&
                Number.isInteger(qty) &&
                qty > 0 &&
                qty <= 20 &&
                !seen.has(id),
              error,
              "Invalid or duplicate item.",
            );
            seen.add(id);
            return { id, name: product.name, qty, unitPrice: product.price };
          });
          const order = {
            id: state.nextOrder++,
            items,
            total: items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0),
            stage: "received",
          };
          state.orders.push(order);
          return order;
        },
      },
      {
        method: "PATCH",
        path: "/orders/stage",
        roles: ["staff"],
        handle: ({ state, body, error }) => {
          const order = state.orders.find((x) => x.id === body?.id);
          check(order, error, "Order not found.", 404);
          const i = stages.indexOf(order.stage);
          check(
            i < stages.length - 1 && stages[i + 1] === body.stage,
            error,
            "Only the next stage is allowed.",
            409,
          );
          order.stage = body.stage;
          return order;
        },
      },
    ],
  });
}
