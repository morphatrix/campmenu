package api

import "testing"

func TestValidGameVote(t *testing.T) {
	for value, want := range map[int]bool{2: true, 1: true, -1: true, 0: false, 3: false, -2: false} {
		if got := validGameVote(value); got != want {
			t.Errorf("validGameVote(%d) = %v, want %v", value, got, want)
		}
	}
}
