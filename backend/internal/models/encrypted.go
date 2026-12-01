package models

import (
	"database/sql/driver"
	"fmt"

	"github.com/morphatrix/campmenu/internal/secrets"
	"gorm.io/gorm"
)

// FieldCipher encrypts EncryptedString columns at rest. Set once at startup;
// when nil or disabled (no SETTINGS_ENC_KEY) values are stored as is.
var FieldCipher *secrets.Cipher

// EncryptedString is a string encrypted in the database and plain in memory
// and JSON. Legacy plaintext rows are read unchanged (no prefix) and get
// encrypted by EncryptLegacyIBANs or on their next write.
type EncryptedString string

func (e EncryptedString) Value() (driver.Value, error) {
	if FieldCipher == nil {
		return string(e), nil
	}
	return FieldCipher.Encrypt(string(e)), nil
}

func (e *EncryptedString) Scan(src any) error {
	var s string
	switch v := src.(type) {
	case nil:
		s = ""
	case string:
		s = v
	case []byte:
		s = string(v)
	default:
		return fmt.Errorf("EncryptedString: unsupported type %T", src)
	}
	if FieldCipher != nil {
		s = FieldCipher.Decrypt(s)
	}
	*e = EncryptedString(s)
	return nil
}

// EncryptLegacyIBANs rewrites the IBANs still stored in plaintext, so turning
// the key on protects existing data without user action. Returns the count.
func EncryptLegacyIBANs(db *gorm.DB) (int, error) {
	if FieldCipher == nil || !FieldCipher.Enabled() {
		return 0, nil
	}
	var rows []struct {
		ID   string
		IBAN string `gorm:"column:iban"`
	}
	if err := db.Table("users").Select("id, iban").
		Where("COALESCE(iban, '') <> '' AND iban NOT LIKE ?", "enc:v1:%").Scan(&rows).Error; err != nil {
		return 0, err
	}
	for _, r := range rows {
		if err := db.Table("users").Where("id = ?", r.ID).
			UpdateColumn("iban", EncryptedString(r.IBAN)).Error; err != nil {
			return 0, err
		}
	}
	return len(rows), nil
}
