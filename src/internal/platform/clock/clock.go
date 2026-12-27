// Package clock lets tests move the time.
package clock

import "time"

// Clock returns the current time in UTC without fractions of a second. DATETIME in
// MySQL has none either: it would round 09:00:00.7 up to a moment in the future.
type Clock func() time.Time

func System() time.Time { return time.Now().UTC().Truncate(time.Second) }
