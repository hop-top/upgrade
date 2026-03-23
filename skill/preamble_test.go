package skill

import (
	"strings"
	"testing"
)

func TestGenerate_ContainsBinaryName(t *testing.T) {
	out := Generate(PreambleOptions{BinaryName: "tlc", Snooze: SnoozeNever})
	if !strings.Contains(out, "tlc") {
		t.Error("expected binary name in preamble")
	}
	if !strings.Contains(out, "## Upgrade Preamble") {
		t.Error("expected header")
	}
}

func TestGenerate_WhatsNew(t *testing.T) {
	out := Generate(PreambleOptions{
		BinaryName:      "aps",
		Snooze:          SnoozeOnce,
		WhatsNewSection: "- Fixed bug X",
	})
	if !strings.Contains(out, "What's New") {
		t.Error("expected whats new section")
	}
	if !strings.Contains(out, "Fixed bug X") {
		t.Error("expected release notes")
	}
}

func TestInlineFlow_AllLevels(t *testing.T) {
	for _, lvl := range []SnoozeLevel{SnoozeNever, SnoozeOnce, SnoozeAlways} {
		out := InlineFlow("tlc", "", lvl)
		if out == "" {
			t.Errorf("level %d: empty flow", lvl)
		}
	}
}
