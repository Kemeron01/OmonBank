// Package clock lets tests move the time.
package clock

import "time"

// Clock returns the current time in UTC with a precision that MySQL can keep.
type Clock func() time.Time

func System() time.Time { return time.Now().UTC().Truncate(time.Millisecond) }
