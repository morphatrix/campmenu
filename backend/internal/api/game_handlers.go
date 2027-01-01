package api

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/morphatrix/campmenu/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type gameReq struct {
	Name     string `json:"name"`
	PhotoURL string `json:"photoUrl"`
}

// handleListGames returns the permanent, shared game catalog.
func (s *Server) handleListGames(w http.ResponseWriter, _ *http.Request) {
	games := []models.Game{}
	s.DB.Order("LOWER(name) asc").Find(&games)
	writeJSON(w, http.StatusOK, games)
}

// gameNameTaken reports whether another catalog entry already has this name.
func (s *Server) gameNameTaken(name string, except uuid.UUID) bool {
	var n int64
	s.DB.Model(&models.Game{}).Where("LOWER(name) = LOWER(?) AND id <> ?", name, except).Count(&n)
	return n > 0
}

// handleCreateGame adds a game to the catalog. Open to every signed-in user.
func (s *Server) handleCreateGame(w http.ResponseWriter, r *http.Request) {
	var req gameReq
	if err := decode(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "corps de requête invalide")
		return
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		writeError(w, http.StatusBadRequest, "nom requis")
		return
	}
	if s.gameNameTaken(name, uuid.Nil) {
		writeError(w, http.StatusConflict, "ce jeu est déjà dans la liste")
		return
	}
	game := models.Game{Name: name, PhotoURL: strings.TrimSpace(req.PhotoURL), CreatedBy: userIDFrom(r)}
	if err := s.DB.Create(&game).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "ajout du jeu impossible")
		return
	}
	writeJSON(w, http.StatusCreated, game)
}

// editableGame loads the game of the URL and checks the caller may change it
// (its author or staff). It writes the error response itself.
func (s *Server) editableGame(w http.ResponseWriter, r *http.Request) (models.Game, bool) {
	var game models.Game
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "id invalide")
		return game, false
	}
	if err := s.DB.First(&game, "id = ?", id).Error; err != nil {
		writeError(w, http.StatusNotFound, "jeu introuvable")
		return game, false
	}
	if game.CreatedBy != userIDFrom(r) && !isStaff(r) {
		writeError(w, http.StatusForbidden, "modification non autorisée")
		return game, false
	}
	return game, true
}

func (s *Server) handleUpdateGame(w http.ResponseWriter, r *http.Request) {
	game, ok := s.editableGame(w, r)
	if !ok {
		return
	}
	var req gameReq
	if err := decode(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "corps de requête invalide")
		return
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		writeError(w, http.StatusBadRequest, "nom requis")
		return
	}
	if s.gameNameTaken(name, game.ID) {
		writeError(w, http.StatusConflict, "ce jeu est déjà dans la liste")
		return
	}
	game.Name, game.PhotoURL = name, strings.TrimSpace(req.PhotoURL)
	if err := s.DB.Save(&game).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "mise à jour impossible")
		return
	}
	writeJSON(w, http.StatusOK, game)
}

func (s *Server) handleDeleteGame(w http.ResponseWriter, r *http.Request) {
	game, ok := s.editableGame(w, r)
	if !ok {
		return
	}
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("game_id = ?", game.ID).Delete(&models.GameVote{}).Error; err != nil {
			return err
		}
		if err := tx.Where("game_id = ?", game.ID).Delete(&models.GamePick{}).Error; err != nil {
			return err
		}
		return tx.Delete(&game).Error
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "suppression impossible")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// ---- votes of an event ----

type gameVoteOut struct {
	UserID uuid.UUID `json:"userId"`
	Mode   string    `json:"mode"`
	Value  int       `json:"value"`
}

type eventGameOut struct {
	models.Game
	Picked bool          `json:"picked"`
	Votes  []gameVoteOut `json:"votes"`
}

// eventForGames parses the event id and checks access, writing any error.
func (s *Server) eventForGames(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	eventID, err := uuid.Parse(chi.URLParam(r, "eventID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "id invalide")
		return uuid.Nil, false
	}
	if !s.canAccessEvent(r, eventID) {
		writeError(w, http.StatusForbidden, "accès refusé")
		return uuid.Nil, false
	}
	return eventID, true
}

// handleListEventGames returns the whole catalog with this event's votes.
func (s *Server) handleListEventGames(w http.ResponseWriter, r *http.Request) {
	eventID, ok := s.eventForGames(w, r)
	if !ok {
		return
	}
	var games []models.Game
	s.DB.Order("LOWER(name) asc").Find(&games)
	var votes []models.GameVote
	s.DB.Where("event_id = ?", eventID).Order("created_at asc").Find(&votes)
	var picks []models.GamePick
	s.DB.Where("event_id = ?", eventID).Find(&picks)

	byGame := map[uuid.UUID][]gameVoteOut{}
	for _, v := range votes {
		byGame[v.GameID] = append(byGame[v.GameID], gameVoteOut{UserID: v.UserID, Mode: v.Mode, Value: v.Value})
	}
	picked := map[uuid.UUID]bool{}
	for _, p := range picks {
		picked[p.GameID] = true
	}
	out := make([]eventGameOut, len(games))
	for i, g := range games {
		vs := byGame[g.ID]
		if vs == nil {
			vs = []gameVoteOut{}
		}
		out[i] = eventGameOut{Game: g, Picked: picked[g.ID], Votes: vs}
	}
	writeJSON(w, http.StatusOK, out)
}

type gameVoteReq struct {
	Mode  string `json:"mode"`
	Value int    `json:"value"` // 0 removes the vote
}

func validGameVote(mode string, value int) bool {
	switch mode {
	case models.GameVoteLike:
		return value == 0 || value == 1
	case models.GameVoteLevel:
		return value == 0 || value == 1 || value == 2 || value == -1
	}
	return false
}

// handleSetGameVote sets (or clears) the caller's like/level vote for a game.
func (s *Server) handleSetGameVote(w http.ResponseWriter, r *http.Request) {
	eventID, ok := s.eventForGames(w, r)
	if !ok {
		return
	}
	gameID, err := uuid.Parse(chi.URLParam(r, "gameID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "id invalide")
		return
	}
	var req gameVoteReq
	if err := decode(r, &req); err != nil || !validGameVote(req.Mode, req.Value) {
		writeError(w, http.StatusBadRequest, "vote invalide")
		return
	}
	if s.DB.First(&models.Game{}, "id = ?", gameID).Error != nil {
		writeError(w, http.StatusNotFound, "jeu introuvable")
		return
	}
	uid := userIDFrom(r)
	if req.Value == 0 {
		err = s.DB.Where("event_id = ? AND user_id = ? AND game_id = ? AND mode = ?", eventID, uid, gameID, req.Mode).
			Delete(&models.GameVote{}).Error
	} else {
		err = s.DB.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "event_id"}, {Name: "user_id"}, {Name: "game_id"}, {Name: "mode"}},
			DoUpdates: clause.AssignmentColumns([]string{"value", "updated_at"}),
		}).Create(&models.GameVote{EventID: eventID, UserID: uid, GameID: gameID, Mode: req.Mode, Value: req.Value}).Error
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "vote impossible")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type gameRankingReq struct {
	GameIDs []uuid.UUID `json:"gameIds"`
}

// handleSetGameRanking replaces the caller's ordered list of favourite games.
func (s *Server) handleSetGameRanking(w http.ResponseWriter, r *http.Request) {
	eventID, ok := s.eventForGames(w, r)
	if !ok {
		return
	}
	var req gameRankingReq
	if err := decode(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "corps de requête invalide")
		return
	}
	var known []uuid.UUID
	s.DB.Model(&models.Game{}).Pluck("id", &known)
	valid := make(map[uuid.UUID]bool, len(known))
	for _, id := range known {
		valid[id] = true
	}
	uid := userIDFrom(r)
	rows := []models.GameVote{}
	for _, id := range req.GameIDs {
		if !valid[id] {
			continue
		}
		valid[id] = false // ignore duplicates
		rows = append(rows, models.GameVote{EventID: eventID, UserID: uid, GameID: id, Mode: models.GameVoteRank, Value: len(rows) + 1})
	}
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("event_id = ? AND user_id = ? AND mode = ?", eventID, uid, models.GameVoteRank).
			Delete(&models.GameVote{}).Error; err != nil {
			return err
		}
		if len(rows) == 0 {
			return nil
		}
		return tx.Create(&rows).Error
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "vote impossible")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

type gamePickReq struct {
	Picked bool `json:"picked"`
}

// handlePickGame (staff) marks a game as taken along for the event, or not.
func (s *Server) handlePickGame(w http.ResponseWriter, r *http.Request) {
	eventID, ok := s.eventForGames(w, r)
	if !ok {
		return
	}
	gameID, err := uuid.Parse(chi.URLParam(r, "gameID"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "id invalide")
		return
	}
	var req gamePickReq
	if err := decode(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "corps de requête invalide")
		return
	}
	if req.Picked {
		err = s.DB.Clauses(clause.OnConflict{DoNothing: true}).
			Create(&models.GamePick{EventID: eventID, GameID: gameID}).Error
	} else {
		err = s.DB.Where("event_id = ? AND game_id = ?", eventID, gameID).Delete(&models.GamePick{}).Error
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "mise à jour impossible")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
