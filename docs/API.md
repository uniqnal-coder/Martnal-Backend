# MartNal API contract

Base URL: `http://localhost:4000/api/v1` (production: `https://api.martnal.com/api/v1`).
Swagger UI: `/api/docs`. JSON is camelCase. Money is a number in the store currency (USD) with
two decimals. Times are ISO-8601 strings.

## Auth

Clients sign in with **Supabase Auth** (email + password, Google, Apple) and send
`Authorization: Bearer <supabase access token>`. Sign-up sends `full_name` (and optionally
`phone`) in the user metadata; a `profiles` row is created by a database trigger.

Roles, lowest first: `customer` < `staff` < `admin` < `super_admin`.

- Routes marked **public** work without a token (a valid token still personalises them, e.g.
  `isFavorite`).
- `/me/**` needs any signed-in user.
- `/admin/**` needs `staff` or higher; routes marked **admin** need `admin`; **super** needs
  `super_admin`.
- A suspended account (`suspendedUntil` in the future) can read but cannot write (403).

## Errors

Every error is `{ "code": string, "message": string, "details"?: any, "requestId"?: string }`.
Codes: `validation_failed` (400), `unauthenticated` (401), `forbidden` (403), `not_found` (404),
`conflict` (409), `rate_limited` (429), `service_unavailable` (503), `internal` (500).
Show `message` to people; switch on `code` in code.

## Paging

Lists take `?page=1&limit=20` (limit max 100) and return
`{ "items": T[], "total": number, "page": number, "limit": number }`.

## Shapes

```ts
type CategoryIcon =
  | 'engine'
  | 'brakes'
  | 'filters'
  | 'battery'
  | 'lights'
  | 'electrical'
  | 'suspension'
  | 'cooling'
  | 'belts'
  | 'oils'
  | 'tires'
  | 'body'
  | 'interior'
  | 'exhaust'
  | 'transmission'
  | 'other';

interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: CategoryIcon;
  parentId: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number; // active products in it and its sub-categories
  children: Category[]; // sub-categories (e.g. Brake System -> Disc, Pads, Calipers)
}

interface ProductSummary {
  id: string;
  slug: string;
  sku: string;
  name: string;
  brand: string | null;
  categoryId: string;
  price: number;
  compareAtPrice: number | null;
  discountPercent: number | null; // round((compareAt - price) / compareAt * 100) when on sale
  currency: 'USD';
  imageUrl: string | null; // first image
  rating: number; // 0..5, one decimal
  ratingCount: number;
  stock: number;
  inStock: boolean;
  isFeatured: boolean;
  isNew: boolean; // created in the last 30 days
  isActive: boolean;
  isFavorite: boolean; // false when signed out
}

interface ProductDetail extends ProductSummary {
  description: string;
  images: { id: string; url: string; sortOrder: number }[];
  features: string[]; // e.g. ["High Performance", "Long Life", "Perfect Fit"]
  compatibleWith: string[]; // e.g. ["BMW 5 Series 2017-2023"]
  category: { id: string; name: string; slug: string };
  lowStockThreshold: number;
  createdAt: string;
  updatedAt: string;
}

interface Banner {
  id: string;
  title: string;
  highlight: string | null;
  subtitle: string | null;
  ctaLabel: string;
  imageUrl: string | null;
  linkType: 'none' | 'category' | 'product' | 'offers';
  linkId: string | null; // category or product id
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

interface HomeFeed {
  banners: Banner[]; // active, in their time window
  categories: Category[]; // active top-level categories (children included)
  featured: ProductSummary[]; // up to 10
  specialOffers: ProductSummary[]; // on sale, biggest discount first, up to 10
  newArrivals: ProductSummary[]; // up to 10
}

interface StoreSettings {
  currency: 'USD';
  shippingFee: number;
  freeShippingThreshold: number | null;
  deliveryMinDays: number;
  deliveryMaxDays: number;
  supportPhone: string | null;
  supportEmail: string | null;
}

interface Profile {
  id: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: 'customer' | 'staff' | 'admin' | 'super_admin';
  membership: 'standard' | 'premium';
  suspendedUntil: string | null;
  createdAt: string;
}

interface Address {
  id: string;
  label: string; // "Home", "Work"
  recipientName: string;
  phone: string;
  city: string;
  area: string | null;
  street: string | null;
  details: string | null;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: string;
}

interface CartLine {
  product: ProductSummary;
  quantity: number;
  lineTotal: number;
}
interface Cart {
  items: CartLine[];
  itemCount: number; // sum of quantities
  subtotal: number;
  shippingFee: number;
  total: number;
  currency: 'USD';
  freeShippingThreshold: number | null;
}

type OrderStatus = 'placed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
type PaymentMethod = 'cash_on_delivery' | 'card';
type PaymentStatus = 'pending' | 'paid' | 'refunded';

interface OrderItem {
  id: string;
  productId: string | null;
  name: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}
interface OrderEvent {
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}
interface ShippingAddress {
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  area: string | null;
  street: string | null;
  details: string | null;
  postalCode: string | null;
}
interface Order {
  id: string;
  number: string; // "MN261125-0042"
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  currency: 'USD';
  itemCount: number;
  shippingAddress: ShippingAddress;
  notes: string | null;
  estimatedDelivery: { minDays: number; maxDays: number };
  items: OrderItem[];
  events: OrderEvent[]; // oldest first; the tracking timeline
  placedAt: string;
  updatedAt: string;
  customer?: { id: string; fullName: string; email: string | null; phone: string | null }; // admin only
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  author: { id: string; fullName: string };
  createdAt: string;
  status?: 'published' | 'hidden'; // admin only
  product?: { id: string; name: string }; // admin only
}

interface Notification {
  id: string;
  type: 'order' | 'promo' | 'system';
  title: string;
  body: string;
  data: Record<string, unknown>; // e.g. { orderId }
  readAt: string | null;
  createdAt: string;
}
```

## Public routes

| Method | Path                    | Notes                                                                                                                                                                                        |
| ------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`               | `{ status, dependencies, timestamp }`                                                                                                                                                        |
| GET    | `/catalog/home`         | `HomeFeed`                                                                                                                                                                                   |
| GET    | `/categories`           | `Category[]` (active, top-level with children)                                                                                                                                               |
| GET    | `/categories/:idOrSlug` | `Category`                                                                                                                                                                                   |
| GET    | `/products`             | `?q=&category=<id or slug, includes sub-categories>&sort=popular\|newest\|price_asc\|price_desc\|rating&minPrice=&maxPrice=&onSale=true&featured=true&page=&limit=` → paged `ProductSummary` |
| GET    | `/products/:idOrSlug`   | `ProductDetail`                                                                                                                                                                              |
| GET    | `/products/:id/reviews` | paged `Review` (published)                                                                                                                                                                   |
| GET    | `/settings/store`       | `StoreSettings`                                                                                                                                                                              |

## Signed-in routes

| Method | Path                         | Body / notes                                                                                                                                                                                                              |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/me`                        | `Profile`                                                                                                                                                                                                                 |
| PATCH  | `/me`                        | `{ fullName?, phone? }` → `Profile`                                                                                                                                                                                       |
| DELETE | `/me`                        | deletes the account (orders stay, anonymised) → 204                                                                                                                                                                       |
| GET    | `/me/addresses`              | `Address[]` (default first)                                                                                                                                                                                               |
| POST   | `/me/addresses`              | `{ label, recipientName, phone, city, area?, street?, details?, postalCode?, isDefault? }` → `Address`                                                                                                                    |
| PATCH  | `/me/addresses/:id`          | same fields, all optional → `Address`                                                                                                                                                                                     |
| DELETE | `/me/addresses/:id`          | 204                                                                                                                                                                                                                       |
| GET    | `/me/wishlist`               | `ProductSummary[]`                                                                                                                                                                                                        |
| PUT    | `/me/wishlist/:productId`    | 204                                                                                                                                                                                                                       |
| DELETE | `/me/wishlist/:productId`    | 204                                                                                                                                                                                                                       |
| GET    | `/me/cart`                   | `Cart`                                                                                                                                                                                                                    |
| PUT    | `/me/cart/items/:productId`  | `{ quantity }` (1..99; capped by stock → 409 `conflict` if not enough) → `Cart`                                                                                                                                           |
| DELETE | `/me/cart/items/:productId`  | → `Cart`                                                                                                                                                                                                                  |
| DELETE | `/me/cart`                   | → `Cart` (empty)                                                                                                                                                                                                          |
| POST   | `/me/orders`                 | `{ addressId, paymentMethod: 'cash_on_delivery', notes? }` → `Order` (201). Places the cart atomically: checks stock, snapshots prices + address, clears the cart. 409 when the cart is empty or an item is out of stock. |
| GET    | `/me/orders`                 | `?status=&page=&limit=` → paged `Order`                                                                                                                                                                                   |
| GET    | `/me/orders/:id`             | `Order`                                                                                                                                                                                                                   |
| POST   | `/me/orders/:id/cancel`      | only while `placed` → `Order`                                                                                                                                                                                             |
| POST   | `/products/:id/reviews`      | `{ rating: 1..5, comment? }` → `Review`. Only after a delivered order with that product; one per product (posting again updates it).                                                                                      |
| GET    | `/me/notifications`          | `?page=&limit=` → paged `Notification` plus `unreadCount`                                                                                                                                                                 |
| POST   | `/me/notifications/:id/read` | 204                                                                                                                                                                                                                       |
| POST   | `/me/notifications/read-all` | 204                                                                                                                                                                                                                       |

## Admin routes (`staff`+)

| Method | Path                                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/admin/dashboard`                    | `?days=30` → `{ kpis: { revenue, orders, customers, averageOrderValue, pendingOrders, lowStockProducts, revenueChangePercent, ordersChangePercent }, revenueByDay: { date, revenue, orders }[], ordersByStatus: Record<OrderStatus, number>, topProducts: { productId, name, imageUrl, quantity, revenue }[], recentOrders: Order[], lowStock: ProductSummary[] }`. Revenue counts non-cancelled orders. |
| GET    | `/admin/orders`                       | `?status=&q=<number, name, phone, email>&from=&to=&page=&limit=` → paged `Order` (with `customer`)                                                                                                                                                                                                                                                                                                       |
| GET    | `/admin/orders/:id`                   | `Order`                                                                                                                                                                                                                                                                                                                                                                                                  |
| PATCH  | `/admin/orders/:id/status`            | `{ status, note? }`. Allowed: placed→processing→shipped→delivered; placed/processing/shipped→cancelled (stock is returned). Notifies the customer.                                                                                                                                                                                                                                                       |
| PATCH  | `/admin/orders/:id/payment`           | `{ paymentStatus }`                                                                                                                                                                                                                                                                                                                                                                                      |
| GET    | `/admin/products`                     | `?q=&category=&status=active\|inactive\|low_stock\|out_of_stock&sort=&page=&limit=` → paged `ProductSummary` (inactive included)                                                                                                                                                                                                                                                                         |
| GET    | `/admin/products/:id`                 | `ProductDetail`                                                                                                                                                                                                                                                                                                                                                                                          |
| POST   | `/admin/products`                     | `{ name, sku, categoryId, price, compareAtPrice?, stock, brand?, description?, features?, compatibleWith?, isActive?, isFeatured?, lowStockThreshold? }` → `ProductDetail`                                                                                                                                                                                                                               |
| PATCH  | `/admin/products/:id`                 | same, all optional                                                                                                                                                                                                                                                                                                                                                                                       |
| DELETE | `/admin/products/:id`                 | **admin**. Deletes when never ordered, otherwise deactivates. 204                                                                                                                                                                                                                                                                                                                                        |
| POST   | `/admin/products/:id/images`          | multipart `file` (jpeg/png/webp, ≤ 8 MB) → `ProductDetail`                                                                                                                                                                                                                                                                                                                                               |
| DELETE | `/admin/products/:id/images/:imageId` | → `ProductDetail`                                                                                                                                                                                                                                                                                                                                                                                        |
| PUT    | `/admin/products/:id/images/order`    | `{ imageIds: string[] }` → `ProductDetail`                                                                                                                                                                                                                                                                                                                                                               |
| GET    | `/admin/categories`                   | `Category[]` (all, tree)                                                                                                                                                                                                                                                                                                                                                                                 |
| POST   | `/admin/categories`                   | `{ name, slug?, description?, icon, parentId?, sortOrder?, isActive? }` → `Category`                                                                                                                                                                                                                                                                                                                     |
| PATCH  | `/admin/categories/:id`               | same, optional                                                                                                                                                                                                                                                                                                                                                                                           |
| DELETE | `/admin/categories/:id`               | **admin**. 409 when it still has products or sub-categories                                                                                                                                                                                                                                                                                                                                              |
| POST   | `/admin/categories/:id/image`         | multipart `file` → `Category`                                                                                                                                                                                                                                                                                                                                                                            |
| GET    | `/admin/banners`                      | `Banner[]`                                                                                                                                                                                                                                                                                                                                                                                               |
| POST   | `/admin/banners`                      | `{ title, highlight?, subtitle?, ctaLabel, linkType, linkId?, sortOrder?, isActive?, startsAt?, endsAt? }`                                                                                                                                                                                                                                                                                               |
| PATCH  | `/admin/banners/:id`                  | same, optional                                                                                                                                                                                                                                                                                                                                                                                           |
| DELETE | `/admin/banners/:id`                  | 204                                                                                                                                                                                                                                                                                                                                                                                                      |
| POST   | `/admin/banners/:id/image`            | multipart `file` → `Banner`                                                                                                                                                                                                                                                                                                                                                                              |
| GET    | `/admin/customers`                    | `?q=&role=&page=&limit=` → paged `Profile & { orderCount, totalSpent, lastOrderAt }`                                                                                                                                                                                                                                                                                                                     |
| GET    | `/admin/customers/:id`                | `Profile & { orderCount, totalSpent, lastOrderAt, addresses: Address[], recentOrders: Order[] }`                                                                                                                                                                                                                                                                                                         |
| PATCH  | `/admin/customers/:id`                | `{ membership?, suspendedUntil? (null lifts it) }`; `role` needs **super**                                                                                                                                                                                                                                                                                                                               |
| GET    | `/admin/reviews`                      | `?status=&page=&limit=` → paged `Review`                                                                                                                                                                                                                                                                                                                                                                 |
| PATCH  | `/admin/reviews/:id`                  | `{ status }`                                                                                                                                                                                                                                                                                                                                                                                             |
| DELETE | `/admin/reviews/:id`                  | **admin**. 204                                                                                                                                                                                                                                                                                                                                                                                           |
| GET    | `/admin/settings`                     | `StoreSettings`                                                                                                                                                                                                                                                                                                                                                                                          |
| PATCH  | `/admin/settings`                     | **admin**. Any `StoreSettings` field                                                                                                                                                                                                                                                                                                                                                                     |
| POST   | `/admin/notifications`                | **admin**. `{ title, body }` → sends a promo notification to every customer → `{ sent }`                                                                                                                                                                                                                                                                                                                 |
