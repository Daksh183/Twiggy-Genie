export type Meal = "breakfast" | "lunch" | "snack" | "dinner";
export function mealAt(now = new Date()): Meal {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hourCycle: "h23",
      hour: "2-digit",
    }).format(now),
  );
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  return "dinner";
}
export function mealFor(text: string, now = new Date()): Meal | undefined {
  if (/\b(?:breakfast|nashta)\b/.test(text)) return "breakfast";
  if (/\b(?:dinner|raat ka khana)\b/.test(text)) return "dinner";
  if (/\blunch\b/.test(text)) return "lunch";
  if (/\bsnacks?\b/.test(text)) return "snack";
  if (
    /\b(?:meal|suggest|recommend|what should i eat|kya khau|kya khaun)\b/.test(
      text,
    )
  )
    return mealAt(now);
}
const meals = {
  breakfast: /idli|dosa|poha|upma|paratha|uttapam/i,
  lunch: /thali|biryani|rice|bowl|rajma|chole/i,
  snack: /chaat|puri|vada|sandwich|chikki|samosa|pakora/i,
  dinner: /thali|biryani|khichdi|rice|bowl|roti|dal |curry/i,
};
export function mealScore(meal: Meal | undefined, name: string) {
  return Number(!!meal && meals[meal].test(name));
}
export function normalizeRequest(input: string) {
  return input
    .replace(
      /\b(?:moongfali|mungfali|moongphali|mungphali|moongphalli|moongfalee|mugfali|moong phali|moong fali)\b/g,
      "peanut",
    )
    .replace(/\b(?:mat daalna|mat dalna|mat daalo|mat dalo)\b/g, "nahi")
    .replace(/\b(?:pehla|pehli|pehle) (?:wala|wali)(?: add kar do)?$/, "first")
    .replace(/\b(?:dosa|idli) (?:chahiye|dikhao)\b/g, (m) => m.split(" ")[0])
    .replace(/\b(?:nashtha|nasta)\b/g, "nashta")
    .replace(/\b(?:breakfast|nashta) (?:dikhao|batao)\b/g, "suggest breakfast")
    .replace(/\b(?:raat ka khana|raat ke liye)\b/g, "dinner")
    .replace(/\b(?:do logon ke liye|do portions|do plate)\b/g, "for two")
    .replace(
      /\b(\d+)\s*(?:rupees?|rs|rupaye)?\s*(?:ke andar|tak)\b/g,
      "up to $1",
    )
    .replace(
      /\b(?:first|second|third) wala add kar do\b/g,
      (x) => "add " + x.split(" ")[0],
    )
    .replace(/[,;]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .replace(
      /\b(dosa|idli|pizza|burger|sandwich|paratha|samosa|biryani|roll|thali|noodle|momo)s\b/g,
      "$1",
    )
    .replace(/\b(?:dosai|dosha)\b/g, "dosa")
    .replace(
      /\b(?:bilkul\s+)?mat\s+(?:dalna|daalna|daalo|dalo|daal|dal)\b/g,
      "nahi",
    )
    .replace(/\b(?:nahi|nahin|nhi) chahiye\b/g, "nahi")
    .replace(
      /\b(peanuts?|dairy|egg|gluten|soy|tree_nut|shellfish)\s+(?:bilkul\s+)?(?:nahi|nahin|nhi|mat)\b/g,
      "avoid $1",
    )
    .replace(
      /\b(ek|do|teen|chaar|one|two|three|four) (?=(?:veg |vegetarian |masala |plain |chicken |paneer |spicy |large )*(?:dosa|pizza|sandwich|biryani|burger|idli|paratha|thali|roll|samosa|pasta|servings?|plates?)\b)/g,
      (word) =>
        (
          ({
            ek: "1",
            do: "2",
            teen: "3",
            chaar: "4",
            one: "1",
            two: "2",
            three: "3",
            four: "4",
          }) as Record<string, string>
        )[word.trim()] + " ",
    )
    .replace(/\b(\d+) (?:plates?|servings?|portions?) (?:of )?/g, "$1 ")
    .trim();
}
const dishWords =
  /\b(?:masala dosa|dosa|idli|poha|upma|paratha|pav bhaji|vada pav|chole bhature|gulab jamun|rasmalai|ice cream|fried rice|biryani|pizza|burger|tikka|sandwich|noodles?|momos?|chaat|pasta|khichdi|thali|samosa|kheer|puri|fries|roll|pulao|dal makhani|dal fry|uttapam|chow mein|dhokla|rajma|chicken curry|paneer butter masala)\b/;
export function requestedDish(text: string) {
  const match = text.match(dishWords);
  if (!match) return;
  const name = match[0];
  const qualifier = text
    .slice(0, match.index)
    .match(
      /\b(chicken|paneer|egg|mutton|prawn|mushroom|masala|mysore|cheese|plain|aloo|veg)\s+$/,
    )?.[1];
  if (
    qualifier &&
    qualifier !== "veg" &&
    !["avoid", "without", "no"].includes(
      text.slice(0, match.index).trim().split(" ").at(-2) ?? "",
    )
  )
    return qualifier + " " + name;
  return name;
}
