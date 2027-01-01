export type Role = 'ADMIN' | 'COLLABORATOR' | 'USER'

type WithRole = { role?: Role } | null | undefined
export function isAdmin(u: WithRole): boolean {
  return u?.role === 'ADMIN'
}
// Staff = admin or collaborator: full content management rights.
export function isStaff(u: WithRole): boolean {
  return u?.role === 'ADMIN' || u?.role === 'COLLABORATOR'
}

// Display name shown in participant lists: nickname if set, else first+last, else email.
export function displayName(u?: { nickname?: string; firstName?: string; lastName?: string; email?: string } | null): string {
  if (!u) return ''
  if (u.nickname && u.nickname.trim()) return u.nickname.trim()
  const full = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()
  return full || u.email || ''
}

export interface User {
  id: string
  email: string
  emailConfirmed: boolean
  role: Role
  firstName: string
  lastName: string
  nickname: string
  iban: string
  ibanVisibility?: string // 'public' | 'selected' | 'request'
  ibanHidden?: boolean    // true when the IBAN was withheld from the viewer
  birthDate?: string | null
  shoeSize?: number | null
  weight?: number | null
  photoUrl: string
  theme: string
  colorPalette: string
  colorblindMode: boolean
  language: string
  diets?: string[]
  allergies?: string[]
  impersonating?: boolean
}

export type TabKind = 'MENUS' | 'SHOPPING' | 'MATRIX' | 'LOCATIONS' | 'GAMES'

export interface TabArticle {
  id: string
  tabId: string
  ingredientId?: string | null
  name: string
  unit: string
  section: string
  qtyPerLevel: Record<string, number>
  allowCustomQty: boolean
  quantity: number
  position: number
}

export interface TabRecipe {
  id: string
  tabId: string
  recipeId: string
  recipe?: Recipe
  section: string
  participantCount: number
  position: number
}

export interface EventTab {
  id: string
  eventId: string
  kind: TabKind
  name: string
  icon: string
  position: number
  removable: boolean
  withRecipes: boolean
  voted: boolean
  listId?: string | null
  sections: string[]
  consumptionLabels: Record<string, string>
  articles?: TabArticle[]
  recipes?: TabRecipe[]
}

export interface ProductListItem {
  id: string
  listId: string
  name: string
  unit: string
  section: string
  qtyPerLevel: Record<string, number>
  allowCustomQty: boolean
  quantity: number
  position: number
}

export interface ProductList {
  id: string
  name: string
  eventId?: string | null // null = shared catalog; set = private to one event
  voted: boolean
  sections: string[]
  items?: ProductListItem[]
}

export interface EventParticipant {
  id: string
  eventId: string
  userId: string
  counted: boolean
  user?: User
}

export interface Event {
  id: string
  name: string
  startDate: string
  endDate: string
  initialParticipants: number
  photoUrl: string
  voteWeights: string
  venueAddress: string
  venueMapsUrl: string
  venuePhone: string
  venueInfo: string
  createdBy: string
  participants?: EventParticipant[]
  tabs?: EventTab[]
}

export interface Location {
  id: string
  eventId: string
  createdBy: string
  title: string
  address: string
  websiteUrl: string
  mapsUrl: string
  beds: number
  singleBeds: number
  doubleBeds: number
  toilets: number
  price: number
  phone: string
  usefulInfo: string
  description: string
  observation: string
  amenities: string[]
  pros: string[]
  cons: string[]
  images: string[]
  isWinner: boolean
  number: number
  latitude?: number | null
  longitude?: number | null
  altitude?: number | null
  score: number
  voters?: { userId: string; rank: number }[]
}

export interface Game {
  id: string
  name: string
  photoUrl: string
  createdBy: string
}

export interface GameVote {
  userId: string
  value: number // 2 = keen, 1 = why not, -1 = no thanks
}

export interface EventGame extends Game {
  picked: boolean
  votes: GameVote[]
}

export interface LocationsResponse {
  locations: Location[]
  myVotes: Record<string, string> // rank -> locationId
  voteWeights: number[]
}

export interface Ingredient {
  id: string
  canonicalName: string
  defaultUnit: string
}

export interface RecipeIngredient {
  id: string
  recipeId: string
  ingredientId: string
  ingredient?: Ingredient
  quantity: number
  unit: string
}

export interface Recipe {
  id: string
  name: string
  basePersons: number
  coefficient: number
  photoUrl: string
  sourceUrl: string
  instructions: string
  kind: string
  tags: string[]
  approved: boolean
  createdBy: string
  ingredients?: RecipeIngredient[]
}

export function isCocktail(r: { tags?: string[]; kind?: string }): boolean {
  return (r.tags ?? []).some((t) => t.toLowerCase() === 'cocktail') || r.kind === 'cocktail'
}

export const COCKTAIL_BASES = ['rhum', 'vodka', 'gin', 'tequila', 'whisky', 'absinthe', 'vin', 'liqueur', 'sans alcool']

export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'APERITIF' | 'DESSERT'

export interface MealRecipe {
  id: string
  mealId: string
  recipeId: string
  recipe?: Recipe
  participantCount: number
  position: number
}

export interface MealRawItem {
  id: string
  mealId: string
  name: string
  quantity: number
  unit: string
}

export interface Meal {
  id: string
  eventId: string
  dayIndex: number
  type: MealType
  variant: string
  participantCount?: number | null
  recipes?: MealRecipe[]
  rawItems?: MealRawItem[]
}

export interface ShoppingLine {
  section: string
  name: string
  unit: string
  quantity: number
  ingredientId?: string | null
  source: string
  observation: string
  bought: boolean
  boughtQuantity: number
  broughtBy?: string | null
  aisle?: string
  lists?: string[]
  days?: number[]
  dayQuantities?: Record<string, number>
}

export interface TabConsumption {
  id: string
  tabId: string
  articleId: string
  userId: string
  level: number // -1 = custom (see customQty)
  customQty?: number | null
}

export interface Invite {
  id: string
  code: string
  email: string
  role: Role
  maxUses: number
  useCount: number
  revoked: boolean
  usedAt?: string | null
  expiresAt?: string | null
}

export interface IbanRequest {
  id: string
  ownerId: string
  requesterId: string
  status: string
  requester?: User
}

export interface SiteConfig {
  siteName: string
  logoUrl: string
  defaultTheme: string
  defaultPalette: string
  aiEnabled?: boolean
  maxImportSizeMB?: number
}

// ---- Export / Import (admin data transfer) ----

export interface RecipeExport {
  name: string
  basePersons: number
  coefficient: number
  photoUrl: string
  photoData?: string
  photoContentType?: string
  sourceUrl: string
  instructions: string
  kind: string
  tags: string[]
  approved: boolean
  ingredients: { ingredientName: string; quantity: number; unit: string }[]
}

export interface UserExport {
  email: string
  passwordHash: string
  emailConfirmed: boolean
  role: Role
  firstName: string
  lastName: string
  birthDate?: string | null
  shoeSize?: number | null
  weight?: number | null
  photoUrl: string
  photoData?: string
  photoContentType?: string
  theme: string
  colorPalette: string
  nickname: string
  iban: string
  ibanVisibility: string
  colorblindMode: boolean
  language: string
}

// Nested event internals (tabs/meals/locations/...) are round-tripped as
// opaque data by the frontend — only name/date are shown in the preview list.
export interface EventExport {
  name: string
  startDate: string
  endDate: string
  initialParticipants: number
  photoUrl: string
  voteWeights: string
  venueAddress: string
  venueMapsUrl: string
  venuePhone: string
  venueInfo: string
  participants: unknown[]
  tabs: unknown[]
  meals: unknown[]
  locations: unknown[]
  locationVotes: unknown[]
  shopping: unknown[]
}

export interface ProductListExport {
  name: string
  voted: boolean
  sections: string[]
  items: unknown[]
}

export interface TransferBundle {
  version: number
  exportedAt: string
  recipes: RecipeExport[]
  events: EventExport[]
  users: UserExport[]
  productLists: ProductListExport[]
  games?: { name: string; photoUrl: string }[] // absent from files exported before the games catalog
}

export interface PreviewItem {
  key: string
  label: string
  exists: boolean
}

export interface ImportPreview {
  recipes: PreviewItem[]
  events: PreviewItem[]
  users: PreviewItem[]
  productLists: PreviewItem[]
  games: PreviewItem[]
}

export interface ImportCommitResult {
  importedUsers: number
  importedRecipes: number
  importedEvents: number
  importedProductLists: number
  importedGames: number
  skipped: string[]
}

// ---- Admin: database upgrade (versioned SQL migrations) ----

export interface PendingMigration {
  version: number
  description: string
  appVersion?: string
}

export interface UpgradeStatus {
  currentVersion: number
  pending: PendingMigration[]
}

export interface UpgradeResult {
  ok: boolean
  error?: string
}

// ---- Admin: API tokens ----

export interface ApiToken {
  id: string
  label: string
  createdAt: string
  lastUsedAt?: string | null
}

export interface NewApiToken {
  id: string
  label: string
  token: string
}
