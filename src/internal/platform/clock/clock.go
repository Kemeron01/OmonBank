package clock

import "time"

type Clock func() time.Time

// system clock
func System() time.Time { return time.Now().UTC().Truncate(time.Second) }
