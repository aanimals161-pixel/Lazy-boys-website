/**
 * Lazy Boys seed data - initial categories, products, add-ons and site details.
 * The catalog is seeded into Supabase with supabase/seed.sql; after that, the
 * live menu, prices and tax settings are managed from /admin.
 */

export type Category = "burger" | "chicken-burger" | "wrap" | "fries";
export type Tone = "mustard" | "sky" | "peach" | "mint" | "lilac" | "cream";

export type AddOn = {
  id: string;
  name: string;
  price: number;
  emoji: string;
  note: string;
};

export type MenuItem = {
  id: string;
  category: Category;
  name: string;
  price: number;
  desc: string;
  emoji: string;
  image: string;
  tags: string[];
  tone: Tone;
  customizable: boolean;
};

export const site = {
  name: "Lazy Boys",
  tagline: "Freshly cooked burgers, wraps and fries. Delivered to your door.",
  phone: "",
  whatsapp: "",
  instagram: "",
  hours: "12:00 PM - 11:30 PM",
  areas: "Delivery area to be confirmed",
  deliveryFee: 0,
  freeDeliveryAbove: 0,
} as const;

export const categories: { id: "all" | Category | "addons"; label: string; icon: string }[] = [
  { id: "all", label: "All", icon: "✦" },
  { id: "burger", label: "Beef burgers", icon: "🍔" },
  { id: "chicken-burger", label: "Chicken burgers", icon: "🍗" },
  { id: "wrap", label: "Wrap", icon: "🌯" },
  { id: "fries", label: "Fries", icon: "🍟" },
  { id: "addons", label: "Add-ons", icon: "＋" },
];

export const addOns: AddOn[] = [
  { id: "chicken-tenders", name: "Chicken Tenders (3 pcs)", price: 89, emoji: "🍗", note: "Crispy, golden, and made for dipping." },
  { id: "spicy-saucy-tenders", name: "Spicy Saucy Tenders (3 pcs)", price: 99, emoji: "🔥", note: "Saucy, spicy, and seriously addictive." },
  { id: "extra-dip-sauce", name: "Extra Dip Sauce", price: 29, emoji: "🥣", note: "One more dunk won't hurt." },
  { id: "extra-patty", name: "Extra Beef Patty", price: 89, emoji: "🥩", note: "Because one is never enough." },
];

export const menuItems: MenuItem[] = [
  {
    id: "classic-smash",
    category: "burger",
    name: "Lazy Boys Classic Burger",
    price: 149,
    desc: "Juicy beef patty, melted cheese, fresh toppings, and our signature sauce.",
    emoji: "🍔",
    image: "/images/burger-classic.jpg",
    tags: ["Bestseller"],
    tone: "mustard",
    customizable: true,
  },
  {
    id: "double-trouble",
    category: "burger",
    name: "Butter Garlic Burger",
    price: 229,
    desc: "Beef patty loaded with buttery garlic flavor, melted cheese, and a rich finish.",
    emoji: "🍔",
    image: "/images/burger-double.jpg",
    tags: ["Most loved"],
    tone: "sky",
    customizable: true,
  },
  {
    id: "smoky-bbq",
    category: "burger",
    name: "Lazy Cheese Burger",
    price: 249,
    desc: "A cheesy beef burger made for comfort cravings, stacked and satisfying.",
    emoji: "🍔",
    image: "/images/burger-bbq.jpg",
    tags: ["Cheesy"],
    tone: "peach",
    customizable: true,
  },
  {
    id: "truffle-af",
    category: "burger",
    name: "Lazzinger Burger",
    price: 279,
    desc: "Crispy, saucy, and bold — a lazy favorite with a serious crunch.",
    emoji: "🍔",
    image: "/images/burger-truffle.jpg",
    tags: ["Signature"],
    tone: "lilac",
    customizable: true,
  },
  {
    id: "firestarter",
    category: "chicken-burger",
    name: "Laidback Chick Burger",
    price: 259,
    desc: "Crispy chicken, fresh layers, and creamy sauce in a perfectly laidback bite.",
    emoji: "🍗",
    image: "/images/burger-spicy.jpg",
    tags: ["Chicken"],
    tone: "mint",
    customizable: true,
  },
  {
    id: "lazy-kebab-wrap",
    category: "wrap",
    name: "Chipotle Chicken Wrap",
    price: 189,
    desc: "Grilled chicken, chipotle-style sauce, and fresh crunch wrapped warm.",
    emoji: "🌯",
    image: "/images/wrap.jpg",
    tags: ["Wrap"],
    tone: "mustard",
    customizable: true,
  },
  {
    id: "fries-classic",
    category: "fries",
    name: "Curly Fries",
    price: 79,
    desc: "Golden curly fries, crispy on the outside and fluffy inside.",
    emoji: "🍟",
    image: "/images/fries-classic.jpg",
    tags: ["Crispy"],
    tone: "cream",
    customizable: false,
  },
  {
    id: "fries-masala",
    category: "fries",
    name: "Saucy Curly",
    price: 99,
    desc: "Curly fries tossed in a saucy, crave-worthy coating.",
    emoji: "🍟",
    image: "/images/fries-masala.jpg",
    tags: ["Saucy"],
    tone: "mustard",
    customizable: false,
  },
  {
    id: "fries-cheesy",
    category: "fries",
    name: "Loaded Curly",
    price: 139,
    desc: "Curly fries loaded with toppings for a bigger, messier bite.",
    emoji: "🍟",
    image: "/images/fries-loaded.jpg",
    tags: ["Loaded"],
    tone: "sky",
    customizable: false,
  },
  {
    id: "fries-peri",
    category: "fries",
    name: "Straight Fries",
    price: 109,
    desc: "Classic straight-cut fries, golden and perfectly salted.",
    emoji: "🍟",
    image: "/images/fries-spicy.jpg",
    tags: ["Classic"],
    tone: "peach",
    customizable: false,
  },
  {
    id: "fries-chilli-garlic",
    category: "fries",
    name: "Saucy Straight",
    price: 109,
    desc: "Straight fries coated in sauce for extra flavor in every bite.",
    emoji: "🍟",
    image: "/images/fries-garlic.jpg",
    tags: ["Saucy"],
    tone: "mint",
    customizable: false,
  },
  {
    id: "fries-truffle",
    category: "fries",
    name: "Loaded Straight",
    price: 159,
    desc: "Straight fries piled with loaded toppings for the full Lazy Boys treatment.",
    emoji: "🍟",
    image: "/images/fries-truffle.jpg",
    tags: ["Loaded"],
    tone: "lilac",
    customizable: false,
  },
];

export const addOnById = new Map(addOns.map((addOn) => [addOn.id, addOn]));
export const menuItemById = new Map(menuItems.map((item) => [item.id, item]));

export function priceFor(itemId: string, addOnIds: string[] = []): number {
  const item = menuItemById.get(itemId);
  if (!item) return 0;
  const extras = addOnIds.reduce((sum, id) => sum + (addOnById.get(id)?.price ?? 0), 0);
  return item.price + extras;
}

export function deliveryFeeFor(subtotal: number): number {
  if (site.freeDeliveryAbove > 0 && subtotal >= site.freeDeliveryAbove) return 0;
  return site.deliveryFee;
}

export function money(value: number): string {
  return `PKR ${value}`;
}
