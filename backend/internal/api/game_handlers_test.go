package api

import (
	"testing"

	"github.com/morphatrix/campmenu/internal/models"
)

func TestValidGameVote(t *testing.T) {
	cases := []struct {
		mode  string
		value int
		want  bool
	}{
		{models.GameVoteLike, 1, true},
		{models.GameVoteLike, 0, true},
		{models.GameVoteLike, 2, false},
		{models.GameVoteLevel, 2, true},
		{models.GameVoteLevel, -1, true},
		{models.GameVoteLevel, 3, false},
		{models.GameVoteRank, 1, false}, // ranking has its own endpoint
		{"", 1, false},
	}
	for _, c := range cases {
		if got := validGameVote(c.mode, c.value); got != c.want {
			t.Errorf("validGameVote(%q, %d) = %v, want %v", c.mode, c.value, got, c.want)
		}
	}
}
