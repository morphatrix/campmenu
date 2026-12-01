package models

import (
	"strings"
	"testing"

	"github.com/morphatrix/campmenu/internal/secrets"
)

func TestEncryptedStringRoundTrip(t *testing.T) {
	FieldCipher = secrets.New("test-key-for-unit-tests-only-0123456789")
	defer func() { FieldCipher = nil }()

	v, err := EncryptedString("FR7630006000011234567890189").Value()
	if err != nil {
		t.Fatal(err)
	}
	stored := v.(string)
	if !strings.HasPrefix(stored, "enc:v1:") || strings.Contains(stored, "FR76") {
		t.Fatalf("not encrypted: %q", stored)
	}
	var got EncryptedString
	if err := got.Scan(stored); err != nil || got != "FR7630006000011234567890189" {
		t.Fatalf("round trip failed: %q %v", got, err)
	}
	var legacy EncryptedString
	if err := legacy.Scan([]byte("FR76 legacy")); err != nil || legacy != "FR76 legacy" {
		t.Fatalf("legacy plaintext not passed through: %q", legacy)
	}
	if v, _ := EncryptedString("").Value(); v.(string) != "" {
		t.Fatalf("empty must stay empty, got %q", v)
	}
	var null EncryptedString
	if err := null.Scan(nil); err != nil || null != "" {
		t.Fatal("nil scan")
	}
}

func TestEncryptedStringNoKey(t *testing.T) {
	FieldCipher = secrets.New("")
	defer func() { FieldCipher = nil }()
	v, _ := EncryptedString("FR76").Value()
	if v.(string) != "FR76" {
		t.Fatalf("without key value must be stored as is, got %q", v)
	}
}
