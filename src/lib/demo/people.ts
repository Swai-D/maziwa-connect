/** Fictional names and animal names for the demo. Phone numbers are generated, not real. */
export const FIRST_NAMES = [
  "Asha", "John", "Neema", "Elias", "Rehema", "Joseph", "Happiness", "Daniel", "Grace", "Peter", "Mary", "Emmanuel", "Zawadi", "Baraka", "Agnes", "Frank",
  "Salma", "Godfrey", "Upendo", "Isaya", "Lucy", "Samson", "Tumaini", "Veronica", "Yusuph", "Anna", "Hamisi", "Beatrice", "Method", "Doris",
  "Amani", "Faraja", "Gloria", "Hassan", "Irene", "Jackson", "Khadija", "Lazaro", "Mwanaisha", "Nicholaus",
];
export const LAST_NAMES = [
  "Mushi", "Kimaro", "Massawe", "Temba", "Mrema", "Minja", "Lyimo", "Shayo", "Kileo", "Swai", "Mallya", "Urio", "Tarimo", "Mosha", "Kessy", "Msuya",
  "Nnko", "Mwanga", "Kweka", "Marealle", "Mbwambo", "Ngowi", "Uronu", "Kiwelu", "Mkony", "Tesha", "Mtui", "Materu", "Macha", "Lema",
];

/** The nth demo farmer name. Distinct for the first 1,200 farmers. */
export function farmerName(n: number): string {
  return `${FIRST_NAMES[n % FIRST_NAMES.length]} ${LAST_NAMES[(n * 7 + Math.floor(n / FIRST_NAMES.length)) % LAST_NAMES.length]}`;
}

export const COW_NAMES = [
  "Neema", "Tausi", "Zawadi", "Mwanaidi", "Baraka", "Kidawa", "Fatuma", "Rosa", "Bahati", "Subira", "Amani", "Chausiku", "Rehema", "Malkia",
  "Pendo", "Faraja", "Imani", "Mapenzi", "Sifa", "Tumaini", "Furaha", "Jasiri", "Nuru", "Wema", "Aisha", "Mwajuma", "Kiboko", "Madini",
];
