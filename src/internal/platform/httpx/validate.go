package httpx

import (
	"net/mail"
	"regexp"
	"strings"
	"unicode/utf8"
)

var phone = regexp.MustCompile(`^\+[0-9]{7,15}$`)

// Text trims *s and checks that it is not empty and not too long.
func (f Fields) Text(s *string, field string, maxLen int) {
	*s = strings.TrimSpace(*s)
	f.Check(*s != "", field, "Is required.")
	f.Check(utf8.RuneCountInString(*s) <= maxLen, field, "Is too long.")
}

// Email checks *s and turns it to lower case, so that one address is one user.
func (f Fields) Email(s *string, field string) {
	*s = strings.ToLower(strings.TrimSpace(*s))
	a, err := mail.ParseAddress(*s)
	f.Check(err == nil && a.Address == *s && len(*s) <= 254, field, "Must be an email address.")
}

// Password checks a new password. bcrypt cannot use more than 72 bytes.
func (f Fields) Password(s, field string) {
	f.Check(utf8.RuneCountInString(s) >= 10, field, "Must have at least 10 characters.")
	f.Check(len(s) <= 72, field, "Is too long.")
}

// Phones checks a list of phone numbers.
func (f Fields) Phones(list []string, field string) {
	f.Check(len(list) >= 1 && len(list) <= 5, field, "Must have from 1 to 5 numbers.")
	seen := map[string]bool{}
	for _, p := range list {
		f.Check(phone.MatchString(p), field, "Each number must look like +998901112233.")
		f.Check(!seen[p], field, "Has the same number twice.")
		seen[p] = true
	}
}
