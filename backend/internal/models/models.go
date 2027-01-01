package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Base is embedded in every entity: UUID primary key + timestamps.
type Base struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// BeforeCreate generates a UUID when one was not supplied.
func (b *Base) BeforeCreate(tx *gorm.DB) error {
	if b.ID == uuid.Nil {
		b.ID = uuid.New()
	}
	return nil
}

type Role string

const (
	RoleAdmin        Role = "ADMIN"
	RoleCollaborator Role = "COLLABORATOR"
	RoleUser         Role = "USER"
)

// IsStaff reports whether the role has management rights (admin or collaborator).
func (r Role) IsStaff() bool {
	return r == RoleAdmin || r == RoleCollaborator
}

// User is a participant/account.
type User struct {
	Base
	Email             string          `gorm:"uniqueIndex;not null" json:"email"`
	PasswordHash      string          `gorm:"not null" json:"-"`
	EmailConfirmed    bool            `gorm:"not null;default:false" json:"emailConfirmed"`
	ConfirmationToken string          `gorm:"index" json:"-"`
	Role              Role            `gorm:"type:text;not null;default:'USER'" json:"role"`
	FirstName         string          `json:"firstName"`
	LastName          string          `json:"lastName"`
	BirthDate         *time.Time      `json:"birthDate"`
	ShoeSize          *float64        `json:"shoeSize"`
	Weight            *float64        `json:"weight"`
	PhotoURL          string          `json:"photoUrl"`
	Theme             string          `gorm:"default:'auto'" json:"theme"`           // light | dark | auto
	ColorPalette      string          `gorm:"default:'default'" json:"colorPalette"` // default | palette2..4
	Nickname          string          `json:"nickname"`
	IBAN              EncryptedString `gorm:"type:text" json:"iban"`
	// IBANVisibility controls who may see this user's IBAN: "public" (everyone),
	// "selected" (an explicit grant list) or "request" (granted on accepted ask).
	IBANVisibility string `gorm:"column:iban_visibility;default:'request'" json:"ibanVisibility"`
	ColorblindMode bool   `gorm:"default:false" json:"colorblindMode"`
	Language       string `gorm:"default:'fr'" json:"language"`
	// Dietary needs shared with fellow participants (menu warnings).
	Diets            JSONStrings `gorm:"type:jsonb;default:'[]'" json:"diets"`     // vegetarian | vegan | gluten_free | lactose_free | no_pork
	Allergies        JSONStrings `gorm:"type:jsonb;default:'[]'" json:"allergies"` // free words matched against ingredient names
	ResetToken       string      `gorm:"index" json:"-"`
	ResetTokenExpiry *time.Time  `json:"-"`
	// Impersonating is transient (not stored): set on /me when an admin is
	// currently impersonating this user.
	Impersonating bool `gorm:"-" json:"impersonating"`
	// IBANHidden is transient: set true when the IBAN was withheld from the
	// viewer (so the UI can offer to request access).
	IBANHidden bool `gorm:"-" json:"ibanHidden"`
}

// ApiToken is a long-lived credential a user (typically an admin) generates
// to call the API without a browser session — e.g. for scripted/automation
// access. Only the SHA-256 hash is stored; the plaintext token is shown once
// at creation time and never again.
type ApiToken struct {
	Base
	UserID     uuid.UUID  `gorm:"type:uuid;index" json:"userId"`
	Label      string     `gorm:"not null" json:"label"`
	TokenHash  string     `gorm:"uniqueIndex;not null" json:"-"`
	LastUsedAt *time.Time `json:"lastUsedAt"`
}

// IBANGrant authorizes ViewerID to see OwnerID's IBAN (populated by an explicit
// "selected" list or by an accepted access request).
type IBANGrant struct {
	Base
	OwnerID  uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_iban_owner_viewer" json:"ownerId"`
	ViewerID uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_iban_owner_viewer" json:"viewerId"`
}

// IBANRequest is a pending/answered ask from RequesterID to see OwnerID's IBAN.
type IBANRequest struct {
	Base
	OwnerID     uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_iban_req" json:"ownerId"`
	RequesterID uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_iban_req" json:"requesterId"`
	Status      string    `gorm:"default:'pending'" json:"status"` // pending | accepted | denied
	Requester   *User     `json:"requester,omitempty"`
}

// Image stores an uploaded picture (recipe/profile) directly in PostgreSQL,
// so no external object storage is required for the homelab.
type Image struct {
	Base
	ContentType string `gorm:"not null" json:"contentType"`
	Data        []byte `gorm:"type:bytea" json:"-"`
}

// Invite is a registration link. It can be reused: valid while not expired and
// (MaxUses == 0 [unlimited]) or (UseCount < MaxUses).
type Invite struct {
	Base
	Code      string     `gorm:"uniqueIndex;not null" json:"code"`
	Email     string     `json:"email"`
	Role      Role       `gorm:"type:text;default:'USER'" json:"role"`
	CreatedBy uuid.UUID  `gorm:"type:uuid" json:"createdBy"`
	MaxUses   int        `gorm:"default:0" json:"maxUses"` // 0 = unlimited
	UseCount  int        `gorm:"default:0" json:"useCount"`
	Revoked   bool       `gorm:"default:false" json:"revoked"`
	UsedAt    *time.Time `json:"usedAt"` // first use, kept for reference
	ExpiresAt *time.Time `json:"expiresAt"`
}

// Exhausted reports whether the invite can no longer be used.
func (i *Invite) Exhausted() bool {
	if i.Revoked {
		return true
	}
	if i.MaxUses > 0 && i.UseCount >= i.MaxUses {
		return true
	}
	if i.ExpiresAt != nil && i.ExpiresAt.Before(time.Now()) {
		return true
	}
	return false
}

// Event is a trip with a date range and a roster of participants.
type Event struct {
	Base
	Name                string             `gorm:"not null" json:"name"`
	StartDate           time.Time          `gorm:"not null" json:"startDate"`
	EndDate             time.Time          `gorm:"not null" json:"endDate"`
	InitialParticipants int                `json:"initialParticipants"`
	PhotoURL            string             `json:"photoUrl"`
	VoteWeights         string             `gorm:"default:'3,2,1'" json:"voteWeights"` // CSV weights for location podium votes
	VenueAddress        string             `json:"venueAddress"`
	VenueMapsURL        string             `json:"venueMapsUrl"`
	VenuePhone          string             `json:"venuePhone"`
	VenueInfo           string             `json:"venueInfo"`
	CreatedBy           uuid.UUID          `gorm:"type:uuid" json:"createdBy"`
	Participants        []EventParticipant `gorm:"constraint:OnDelete:CASCADE" json:"participants,omitempty"`
	Tabs                []EventTab         `gorm:"constraint:OnDelete:CASCADE" json:"tabs,omitempty"`
}

// EventParticipant links a user to an event (the invited roster).
type EventParticipant struct {
	Base
	EventID uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_event_user" json:"eventId"`
	UserID  uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_event_user" json:"userId"`
	User    *User     `json:"user,omitempty"`
	Counted bool      `gorm:"default:true" json:"counted"` // counted in quantity computations
}

type TabKind string

const (
	TabMenus     TabKind = "MENUS"     // day x meal grid
	TabShopping  TabKind = "SHOPPING"  // mandatory, non-removable
	TabMatrix    TabKind = "MATRIX"    // breakfast / slopes / custom: participant x article grid
	TabLocations TabKind = "LOCATIONS" // candidate lodgings + weighted podium votes
	TabGames     TabKind = "GAMES"     // shared game catalog + participants' preferences
)

// EventTab is a modular tab attached to an event.
type EventTab struct {
	Base
	EventID           uuid.UUID    `gorm:"type:uuid;index" json:"eventId"`
	Kind              TabKind      `gorm:"type:varchar(16);not null" json:"kind"`
	Name              string       `gorm:"not null" json:"name"`
	Icon              string       `json:"icon"`
	Position          int          `gorm:"not null;default:0" json:"position"`
	Removable         bool         `gorm:"default:true" json:"removable"`
	WithRecipes       bool         `gorm:"default:false" json:"withRecipes"` // custom tab: free list vs recipe-backed
	Voted             bool         `gorm:"default:true" json:"voted"`        // true: participant consumption; false: organizer-set totals
	Adhoc             bool         `gorm:"default:false" json:"adhoc"`       // participant top-up list (mobile), never voted, not on desktop
	ListID            *uuid.UUID   `gorm:"type:uuid" json:"listId"`          // source ProductList, if any
	Sections          JSONStrings  `gorm:"type:jsonb" json:"sections"`       // ordered section names for grouping
	ConsumptionLabels JSONMap      `gorm:"type:jsonb" json:"consumptionLabels"`
	Articles          []TabArticle `gorm:"foreignKey:TabID;constraint:OnDelete:CASCADE" json:"articles,omitempty"`
	Recipes           []TabRecipe  `gorm:"foreignKey:TabID;constraint:OnDelete:CASCADE" json:"recipes,omitempty"`
}

// TabArticle is one row of a matrix tab (e.g. "croissants", "café").
type TabArticle struct {
	Base
	TabID        uuid.UUID  `gorm:"type:uuid;index" json:"tabId"`
	IngredientID *uuid.UUID `gorm:"type:uuid" json:"ingredientId"`
	Name         string     `gorm:"not null" json:"name"`
	Unit         string     `json:"unit"`
	Section      string     `json:"section"` // grouping within the tab (e.g. Cuisine, Hygiène)
	// Quantity per person per day for each consumption level, e.g. {"1":1,"2":2,"3":3} (voted tabs).
	// The admin defines as many or as few levels as needed — there's no fixed count.
	QtyPerLevel JSONNum `gorm:"type:jsonb" json:"qtyPerLevel"`
	// AllowCustomQty lets a participant type an arbitrary per-day quantity
	// instead of picking one of QtyPerLevel's preset choices (voted tabs).
	AllowCustomQty bool `gorm:"default:false" json:"allowCustomQty"`
	// Quantity is the organizer-set total for the whole event (non-voted tabs).
	Quantity float64 `json:"quantity"`
	Position int     `json:"position"`
}

// TabRecipe attaches a recipe (e.g. a cocktail) to a tab section with a serving count.
type TabRecipe struct {
	Base
	TabID            uuid.UUID `gorm:"type:uuid;index" json:"tabId"`
	RecipeID         uuid.UUID `gorm:"type:uuid;index" json:"recipeId"`
	Recipe           *Recipe   `json:"recipe,omitempty"`
	Section          string    `json:"section"`
	ParticipantCount int       `json:"participantCount"` // servings to prepare
	Position         int       `json:"position"`
}

// TabConsumption is a participant's chosen level (0-3) for an article.
type TabConsumption struct {
	Base
	TabID     uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_tab_article_user" json:"tabId"`
	ArticleID uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_tab_article_user" json:"articleId"`
	UserID    uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_tab_article_user" json:"userId"`
	// Level: 0 = aucun, N = the QtyPerLevel["N"] preset, -1 = custom (see CustomQty).
	Level int `gorm:"default:0" json:"level"`
	// CustomQty holds the participant's own value when Level == -1 (article.AllowCustomQty only).
	CustomQty *float64 `json:"customQty"`
}

// Location is a candidate lodging proposed by a participant for an event,
// later promoted to the final venue.
type Location struct {
	Base
	EventID     uuid.UUID   `gorm:"type:uuid;index" json:"eventId"`
	CreatedBy   uuid.UUID   `gorm:"type:uuid" json:"createdBy"`
	Title       string      `gorm:"not null" json:"title"`
	Address     string      `json:"address"`
	WebsiteURL  string      `json:"websiteUrl"`
	MapsURL     string      `json:"mapsUrl"`
	Beds        int         `json:"beds"`
	SingleBeds  int         `json:"singleBeds"`
	DoubleBeds  int         `json:"doubleBeds"`
	Toilets     int         `json:"toilets"`
	Price       float64     `json:"price"` // total price for the stay
	Phone       string      `json:"phone"`
	UsefulInfo  string      `json:"usefulInfo"`
	Description string      `json:"description"`
	Observation string      `json:"observation"` // free personal remarks
	Amenities   JSONStrings `gorm:"type:jsonb" json:"amenities"`
	Pros        JSONStrings `gorm:"type:jsonb;default:'[]'" json:"pros"` // strengths (thumbs up)
	Cons        JSONStrings `gorm:"type:jsonb;default:'[]'" json:"cons"` // weaknesses (thumbs down)
	Images      JSONStrings `gorm:"type:jsonb" json:"images"`
	IsWinner    bool        `json:"isWinner"`
	// Number is a stable per-event identifier assigned once at creation — unlike
	// display order (sorted by score), it never changes as votes come in.
	Number int `gorm:"default:0" json:"number"`
	// Precise map point of the lodging. Nil when nobody placed it yet — hence
	// pointers rather than 0,0 (a real spot in the Atlantic). Altitude is
	// resolved from the coordinates at pick time and cached here.
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
	Altitude  *float64 `json:"altitude"` // metres
}

// LocationVote is one ranked vote (1=best) of a participant for a location.
// The weight comes from the event's VoteWeights config.
type LocationVote struct {
	Base
	EventID    uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_event_user_rank" json:"eventId"`
	UserID     uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_event_user_rank" json:"userId"`
	Rank       int       `gorm:"uniqueIndex:idx_event_user_rank" json:"rank"`
	LocationID uuid.UUID `gorm:"type:uuid;index" json:"locationId"`
}

// Game is an entry of the permanent game catalog, shared by every event.
type Game struct {
	Base
	Name      string    `gorm:"not null" json:"name"`
	PhotoURL  string    `json:"photoUrl"`
	CreatedBy uuid.UUID `gorm:"type:uuid" json:"createdBy"`
}

// Ways of voting for games. PROTOTYPE: the three coexist so they can be compared
// on the dev site; only the chosen one is meant to stay.
const (
	GameVoteLike  = "like"  // value 1
	GameVoteLevel = "level" // 2 = keen, 1 = why not, -1 = no thanks
	GameVoteRank  = "rank"  // value = position in the user's ordered list, 1 = favourite
)

// GameVote is a participant's preference for a game at an event.
type GameVote struct {
	Base
	EventID uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_game_vote" json:"eventId"`
	UserID  uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_game_vote" json:"userId"`
	GameID  uuid.UUID `gorm:"type:uuid;index;uniqueIndex:idx_game_vote" json:"gameId"`
	Mode    string    `gorm:"type:varchar(8);not null;uniqueIndex:idx_game_vote" json:"mode"`
	Value   int       `gorm:"not null" json:"value"`
}

// GamePick marks a game the organizers decided to take along to an event.
type GamePick struct {
	Base
	EventID uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_game_pick" json:"eventId"`
	GameID  uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_game_pick" json:"gameId"`
}

// ProductList is a catalog of articles (e.g. "Sur les pistes") from which matrix
// tabs are populated. When EventID is nil the list belongs to the shared global
// catalog (visible on the Lists page); when set it is private to one event and
// hidden from the catalog until an organizer "saves" it (clears EventID).
type ProductList struct {
	Base
	Name     string            `gorm:"not null;index" json:"name"`
	EventID  *uuid.UUID        `gorm:"type:uuid;index" json:"eventId"` // nil = global catalog
	Voted    bool              `gorm:"default:true" json:"voted"`      // tabs created from it default to this mode
	Sections JSONStrings       `gorm:"type:jsonb" json:"sections"`
	Items    []ProductListItem `gorm:"foreignKey:ListID;constraint:OnDelete:CASCADE" json:"items,omitempty"`
}

// ProductListItem is one catalog entry of a ProductList.
type ProductListItem struct {
	Base
	ListID         uuid.UUID `gorm:"type:uuid;index" json:"listId"`
	Name           string    `gorm:"not null" json:"name"`
	Unit           string    `json:"unit"`
	Section        string    `json:"section"`
	QtyPerLevel    JSONNum   `gorm:"type:jsonb" json:"qtyPerLevel"`
	AllowCustomQty bool      `gorm:"default:false" json:"allowCustomQty"`
	Quantity       float64   `json:"quantity"` // default total for non-voted lists
	Position       int       `json:"position"`
}

// Unit is the canonical units referential (the Excel "data" sheet).
type Unit struct {
	Base
	Name string `gorm:"uniqueIndex;not null" json:"name"`
}

// Ingredient is the centralized ingredient referential (global rename source).
type Ingredient struct {
	Base
	CanonicalName string `gorm:"uniqueIndex;not null" json:"canonicalName"`
	DefaultUnit   string `json:"defaultUnit"`
}

// Recipe is a shared library recipe (approval-gated).
type Recipe struct {
	Base
	Name         string             `gorm:"not null" json:"name"`
	BasePersons  int                `gorm:"default:1" json:"basePersons"`
	Coefficient  float64            `gorm:"default:1" json:"coefficient"`
	PhotoURL     string             `json:"photoUrl"`
	SourceURL    string             `json:"sourceUrl"` // optional link to the original recipe page
	Instructions string             `json:"instructions"`
	Kind         string             `json:"kind"`                   // legacy single category (kept in sync with tags)
	Tags         JSONStrings        `gorm:"type:jsonb" json:"tags"` // apéro | entrée | plat | dessert | cocktail | …
	Approved     bool               `gorm:"default:false" json:"approved"`
	CreatedBy    uuid.UUID          `gorm:"type:uuid" json:"createdBy"`
	Ingredients  []RecipeIngredient `gorm:"constraint:OnDelete:CASCADE" json:"ingredients,omitempty"`
}

// RecipeIngredient is a line of a recipe.
type RecipeIngredient struct {
	Base
	RecipeID     uuid.UUID   `gorm:"type:uuid;index" json:"recipeId"`
	IngredientID uuid.UUID   `gorm:"type:uuid;index" json:"ingredientId"`
	Ingredient   *Ingredient `json:"ingredient,omitempty"`
	Quantity     float64     `json:"quantity"`
	Unit         string      `json:"unit"`
}

type MealType string

const (
	MealBreakfast MealType = "BREAKFAST"
	MealLunch     MealType = "LUNCH"
	MealDinner    MealType = "DINNER"
	MealAperitif  MealType = "APERITIF"
	MealDessert   MealType = "DESSERT"
)

// Meal is a single slot in the day x meal-type grid.
type Meal struct {
	Base
	EventID          uuid.UUID     `gorm:"type:uuid;index" json:"eventId"`
	DayIndex         int           `gorm:"not null" json:"dayIndex"` // 0-based from StartDate
	Type             MealType      `gorm:"type:varchar(16);not null" json:"type"`
	Variant          string        `json:"variant"`          // e.g. "principal" / "reloud"
	ParticipantCount *int          `json:"participantCount"` // override; nil => event default
	Recipes          []MealRecipe  `gorm:"constraint:OnDelete:CASCADE" json:"recipes,omitempty"`
	RawItems         []MealRawItem `gorm:"constraint:OnDelete:CASCADE" json:"rawItems,omitempty"`
}

// MealRecipe links a recipe to a meal slot with a per-recipe participant weighting.
type MealRecipe struct {
	Base
	MealID           uuid.UUID `gorm:"type:uuid;index" json:"mealId"`
	RecipeID         uuid.UUID `gorm:"type:uuid;index" json:"recipeId"`
	Recipe           *Recipe   `json:"recipe,omitempty"`
	ParticipantCount int       `json:"participantCount"` // how many people this recipe feeds
	Position         int       `json:"position"`
}

// MealRawItem is an ad-hoc ingredient line on a meal with no associated recipe.
type MealRawItem struct {
	Base
	MealID       uuid.UUID  `gorm:"type:uuid;index" json:"mealId"`
	IngredientID *uuid.UUID `gorm:"type:uuid" json:"ingredientId"`
	Name         string     `json:"name"`
	Quantity     float64    `json:"quantity"`
	Unit         string     `json:"unit"`
}

// ShoppingEntry stores the manual overrides for a consolidated shopping line.
// Quantities are computed on the fly; this row only persists editable metadata,
// keyed by (event, ingredient/name, unit).
type ShoppingEntry struct {
	Base
	EventID      uuid.UUID  `gorm:"type:uuid;index;uniqueIndex:idx_event_ing_unit" json:"eventId"`
	IngredientID *uuid.UUID `gorm:"type:uuid;uniqueIndex:idx_event_ing_unit" json:"ingredientId"`
	Section      string     `gorm:"uniqueIndex:idx_event_ing_unit" json:"section"`
	Name         string     `gorm:"uniqueIndex:idx_event_ing_unit" json:"name"`
	Unit         string     `gorm:"uniqueIndex:idx_event_ing_unit" json:"unit"`
	Source       string     `json:"source"`      // Drive | Station | Ramené par X | ...
	Observation  string     `json:"observation"` // free text
	Bought       bool       `gorm:"default:false" json:"bought"`
	// BoughtQuantity is how much has already been bought. A line is "fully bought"
	// only when this reaches the (computed) total, so quantity added later from a
	// new recipe stays unchecked until it too is bought.
	BoughtQuantity float64    `gorm:"default:0" json:"boughtQuantity"`
	BroughtBy      *uuid.UUID `gorm:"type:uuid" json:"broughtBy"`
}

// AisleCache caches an ingredient's supermarket aisle (rayon), classified by the
// AI once per ingredient name, so the shopping list can be grouped by aisle.
type AisleCache struct {
	Name      string    `gorm:"primaryKey;column:name" json:"name"` // lowercased ingredient name
	Aisle     string    `json:"aisle"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// AppSetting is a runtime-editable configuration entry (key/value), overriding
// the env defaults for non-bootstrap settings (SMTP, branding, origins…).
type AppSetting struct {
	Key       string    `gorm:"primaryKey;column:key" json:"key"`
	Value     string    `json:"value"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// AllModels returns every model for AutoMigrate.
func AllModels() []any {
	return []any{
		&AppSetting{},
		&AisleCache{},
		&Image{},
		&User{},
		&ApiToken{},
		&IBANGrant{},
		&IBANRequest{},
		&Invite{},
		&Event{},
		&EventParticipant{},
		&EventTab{},
		&TabArticle{},
		&TabRecipe{},
		&TabConsumption{},
		&Unit{},
		&ProductList{},
		&ProductListItem{},
		&Ingredient{},
		&Recipe{},
		&RecipeIngredient{},
		&Meal{},
		&MealRecipe{},
		&MealRawItem{},
		&ShoppingEntry{},
		&Location{},
		&LocationVote{},
		&Game{},
		&GameVote{},
		&GamePick{},
	}
}
