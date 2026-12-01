import type { Recipe, User } from './types'

export const DIETS = ['vegetarian', 'vegan', 'gluten_free', 'lactose_free', 'no_pork', 'no_alcohol'] as const
export type Diet = (typeof DIETS)[number]

// Heuristic: ingredient names (French and English) that break a diet. Recipes
// carry no diet flags, so warnings are hints to check, never a guarantee.
const PORK = ['porc', 'jambon', 'lardon', 'lard', 'bacon', 'saucisse', 'saucisson', 'chorizo', 'pancetta', 'coppa', 'rillette', 'andouille', 'boudin', 'diot', 'pork', 'ham', 'sausage', 'prosciutto', 'salami', 'speck', 'gelatine', 'gélatine']
const MEAT_FISH = [
  ...PORK, 'viande', 'boeuf', 'bœuf', 'veau', 'agneau', 'mouton', 'poulet', 'volaille', 'dinde', 'canard', 'magret', 'lapin',
  'steak', 'merguez', 'chipolata', 'cordon', 'escalope', 'gibier', 'cerf', 'sanglier', 'foie gras', 'bresaola', 'grison',
  'poisson', 'thon', 'saumon', 'cabillaud', 'colin', 'truite', 'sardine', 'anchois', 'maquereau', 'crevette', 'moule',
  'saint-jacques', 'calamar', 'surimi', 'fruits de mer', 'crabe', 'homard', 'bouillon de volaille', 'fond de veau',
  'beef', 'chicken', 'turkey', 'duck', 'lamb', 'veal', 'meat', 'fish', 'tuna', 'salmon', 'shrimp', 'prawn', 'anchovy',
]
const DAIRY = [
  'lait', 'beurre', 'crème', 'creme', 'fromage', 'yaourt', 'yogourt', 'mascarpone', 'ricotta', 'mozzarella', 'parmesan',
  'gruyère', 'gruyere', 'emmental', 'comté', 'comte', 'beaufort', 'reblochon', 'raclette', 'tomme', 'chèvre', 'chevre',
  'roquefort', 'bleu', 'camembert', 'brie', 'feta', 'cheddar', 'mont d', 'vacherin', 'abondance', 'fondue', 'béchamel',
  'bechamel', 'chantilly', 'fromage blanc', 'faisselle', 'ghee', 'milk', 'butter', 'cream', 'cheese', 'yogurt',
]
const ANIMAL_OTHER = ['oeuf', 'œuf', 'jaune d', 'blanc d', 'miel', 'mayonnaise', 'egg', 'honey']
const GLUTEN = [
  'farine', 'blé', 'pâte', 'pâtes', 'pates', 'spaghetti', 'tagliatelle', 'penne', 'lasagne', 'macaroni',
  'coquillette', 'crozet', 'raviole', 'ravioli', 'gnocchi', 'pain', 'baguette', 'brioche', 'biscuit', 'boudoir', 'spéculoos',
  'chapelure', 'croûton', 'crouton', 'semoule', 'couscous', 'boulgour', 'orge', 'seigle', 'épeautre', 'avoine', 'bière',
  'biere', 'tortilla', 'wrap', 'feuilletée', 'brisée', 'sablée', 'croissant', 'blinis', 'flour', 'wheat', 'bread', 'pasta', 'beer',
]
const ALCOHOL = [
  'vin', 'bière', 'biere', 'rhum', 'vodka', 'gin', 'whisky', 'tequila', 'cognac', 'armagnac', 'calvados', 'liqueur',
  'champagne', 'prosecco', 'crémant', 'cidre', 'kirsch', 'génépi', 'genepi', 'chartreuse', 'pastis', 'porto', 'martini',
  'apérol', 'aperol', 'campari', 'cointreau', 'triple sec', 'amaretto', 'baileys', 'wine', 'rum', 'beer',
]

const RULES: Record<Diet, string[]> = {
  vegetarian: MEAT_FISH,
  vegan: [...MEAT_FISH, ...DAIRY, ...ANIMAL_OTHER],
  gluten_free: GLUTEN,
  lactose_free: DAIRY,
  no_pork: PORK,
  no_alcohol: ALCOHOL,
}

export function normalize(s: string): string {
  return s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A keyword matches at the start of a word; short ones (<= 4 letters, e.g.
// "gin", "vin", "blé") must be the whole word, plural allowed, so "gin"
// does not flag "gingembre" nor "vin" flag "vinaigre".
function matcher(word: string): RegExp {
  const w = normalize(word)
  const tail = w.length <= 4 ? '(?:s|x)?(?![a-z])' : ''
  return new RegExp(`(?:^|[^a-z])${escape(w)}${tail}`)
}

const cache = new Map<string, RegExp>()
function hits(words: string[], names: string[]): string | null {
  for (const n of names) {
    const nn = normalize(n)
    for (const w of words) {
      let re = cache.get(w)
      if (!re) { re = matcher(w); cache.set(w, re) }
      if (re.test(nn)) return n
    }
  }
  return null
}

export function ingredientNames(recipe?: Recipe | null): string[] {
  return (recipe?.ingredients ?? []).map((ri) => ri.ingredient?.canonicalName ?? '').filter(Boolean)
}

export type DietConflict = { user: User; reason: 'diet' | 'allergy'; what: string; ingredient: string }

// Who, among `people`, may not be able to eat `recipe`, and why.
export function recipeConflicts(recipe: Recipe | undefined | null, people: User[]): DietConflict[] {
  const names = ingredientNames(recipe)
  if (names.length === 0) return []
  const out: DietConflict[] = []
  for (const u of people) {
    for (const d of u.diets ?? []) {
      const rule = RULES[d as Diet]
      if (!rule) continue
      const ing = hits(rule, names)
      if (ing) { out.push({ user: u, reason: 'diet', what: d, ingredient: ing }); break }
    }
    for (const a of u.allergies ?? []) {
      const ing = hits([a], names)
      if (ing) out.push({ user: u, reason: 'allergy', what: a, ingredient: ing })
    }
  }
  return out
}
