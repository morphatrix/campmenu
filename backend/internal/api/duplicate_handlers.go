package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/morphatrix/campmenu/internal/models"
	"gorm.io/gorm"
)

type duplicateEventReq struct {
	Name         string    `json:"name"`
	StartDate    time.Time `json:"startDate"`
	EndDate      time.Time `json:"endDate"`
	Participants bool      `json:"participants"` // also copy the participant list
}

// handleDuplicateEvent creates a new event from an existing one used as a
// template: same tabs (with their articles, recipes, sections and modes),
// same menus day by day (truncated or padded to the new length), same venue
// details, and optionally the same participants. Nothing tied to the past
// stay is copied: consumptions, votes, candidate locations, shopping state
// (bought / brought by) and participants' ad hoc lists.
func (s *Server) handleDuplicateEvent(w http.ResponseWriter, r *http.Request) {
	srcID, err := uuid.Parse(chi.URLParam(r, "eventID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "id invalide")
		return
	}
	var req duplicateEventReq
	if err := decode(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "corps de requête invalide")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" || req.StartDate.IsZero() || req.EndDate.Before(req.StartDate) {
		writeError(w, http.StatusBadRequest, "nom requis et dates cohérentes")
		return
	}
	var src models.Event
	if err := s.DB.First(&src, "id = ?", srcID).Error; err != nil {
		writeError(w, http.StatusNotFound, "événement introuvable")
		return
	}

	days := int(req.EndDate.Sub(req.StartDate).Hours()/24) + 1
	if days < 1 {
		days = 1
	}

	event := models.Event{
		Name: req.Name, StartDate: req.StartDate, EndDate: req.EndDate,
		InitialParticipants: src.InitialParticipants, PhotoURL: src.PhotoURL,
		VoteWeights: src.VoteWeights, VenueAddress: src.VenueAddress, VenueMapsURL: src.VenueMapsURL,
		VenuePhone: src.VenuePhone, VenueInfo: src.VenueInfo, CreatedBy: userIDFrom(r),
	}

	err = s.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&event).Error; err != nil {
			return err
		}

		if req.Participants {
			var parts []models.EventParticipant
			tx.Where("event_id = ?", srcID).Find(&parts)
			for _, p := range parts {
				np := models.EventParticipant{EventID: event.ID, UserID: p.UserID, Counted: p.Counted}
				if err := tx.Create(&np).Error; err != nil {
					return err
				}
				if !p.Counted {
					tx.Model(&models.EventParticipant{}).Where("id = ?", np.ID).Update("counted", false)
				}
			}
		}

		// Event-private product lists are cloned so the new event gets its own
		// working copy; catalog lists (EventID NULL) are shared and kept as is.
		listMap := map[uuid.UUID]uuid.UUID{}
		var privLists []models.ProductList
		tx.Preload("Items").Where("event_id = ?", srcID).Find(&privLists)
		for _, l := range privLists {
			nl := models.ProductList{Name: l.Name, EventID: &event.ID, Voted: l.Voted, Sections: l.Sections}
			if err := tx.Create(&nl).Error; err != nil {
				return err
			}
			if !l.Voted {
				tx.Model(&models.ProductList{}).Where("id = ?", nl.ID).Update("voted", false)
			}
			for _, it := range l.Items {
				ni := models.ProductListItem{
					ListID: nl.ID, Name: it.Name, Unit: it.Unit, Section: it.Section,
					QtyPerLevel: it.QtyPerLevel, AllowCustomQty: it.AllowCustomQty,
					Quantity: it.Quantity, Position: it.Position,
				}
				if err := tx.Create(&ni).Error; err != nil {
					return err
				}
			}
			listMap[l.ID] = nl.ID
		}

		var tabs []models.EventTab
		tx.Preload("Articles").Preload("Recipes").
			Where("event_id = ? AND adhoc = ?", srcID, false).Order("position asc").Find(&tabs)
		for _, t := range tabs {
			listID := t.ListID
			if listID != nil {
				if mapped, ok := listMap[*listID]; ok {
					listID = &mapped
				}
			}
			nt := models.EventTab{
				EventID: event.ID, Kind: t.Kind, Name: t.Name, Icon: t.Icon, Position: t.Position,
				Removable: t.Removable, WithRecipes: t.WithRecipes, Voted: t.Voted, ListID: listID,
				Sections: t.Sections, ConsumptionLabels: t.ConsumptionLabels,
			}
			if err := tx.Create(&nt).Error; err != nil {
				return err
			}
			// GORM skips false for columns with a default:true, so force them.
			if !t.Removable || !t.Voted {
				tx.Model(&models.EventTab{}).Where("id = ?", nt.ID).
					Updates(map[string]any{"removable": t.Removable, "voted": t.Voted})
			}
			for _, a := range t.Articles {
				na := models.TabArticle{
					TabID: nt.ID, IngredientID: a.IngredientID, Name: a.Name, Unit: a.Unit, Section: a.Section,
					QtyPerLevel: a.QtyPerLevel, AllowCustomQty: a.AllowCustomQty, Quantity: a.Quantity, Position: a.Position,
				}
				if err := tx.Create(&na).Error; err != nil {
					return err
				}
			}
			for _, tr := range t.Recipes {
				nr := models.TabRecipe{
					TabID: nt.ID, RecipeID: tr.RecipeID, Section: tr.Section,
					ParticipantCount: tr.ParticipantCount, Position: tr.Position,
				}
				if err := tx.Create(&nr).Error; err != nil {
					return err
				}
			}
		}

		var meals []models.Meal
		tx.Preload("Recipes").Preload("RawItems").Where("event_id = ? AND day_index < ?", srcID, days).Find(&meals)
		have := map[string]bool{}
		for _, m := range meals {
			nm := models.Meal{EventID: event.ID, DayIndex: m.DayIndex, Type: m.Type, Variant: m.Variant, ParticipantCount: m.ParticipantCount}
			if err := tx.Create(&nm).Error; err != nil {
				return err
			}
			have[mealSlotKey(m.DayIndex, m.Type)] = true
			for _, mr := range m.Recipes {
				if err := tx.Create(&models.MealRecipe{
					MealID: nm.ID, RecipeID: mr.RecipeID, ParticipantCount: mr.ParticipantCount, Position: mr.Position,
				}).Error; err != nil {
					return err
				}
			}
			for _, ri := range m.RawItems {
				if err := tx.Create(&models.MealRawItem{
					MealID: nm.ID, IngredientID: ri.IngredientID, Name: ri.Name, Quantity: ri.Quantity, Unit: ri.Unit,
				}).Error; err != nil {
					return err
				}
			}
		}
		var fill []models.Meal
		for d := 0; d < days; d++ {
			for _, mt := range dayMealTypes {
				if !have[mealSlotKey(d, mt)] {
					fill = append(fill, models.Meal{EventID: event.ID, DayIndex: d, Type: mt})
				}
			}
		}
		if len(fill) > 0 {
			return tx.Create(&fill).Error
		}
		return nil
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "duplication de l'événement impossible")
		return
	}
	s.DB.Preload("Tabs").First(&event, "id = ?", event.ID)
	writeJSON(w, http.StatusCreated, event)
}

// cleanWords trims, drops empties and de-duplicates (case-insensitive) a
// user-supplied list of short words (diets, allergies).
func cleanWords(in []string) models.JSONStrings {
	out := models.JSONStrings{}
	seen := map[string]bool{}
	for _, w := range in {
		w = strings.TrimSpace(w)
		if w == "" || len(w) > 60 {
			continue
		}
		k := strings.ToLower(w)
		if seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, w)
		if len(out) >= 30 {
			break
		}
	}
	return out
}
