// Package tui provides Bubble Tea components for the upgrade package.
package tui

import (
	"context"
	"fmt"

	"github.com/charmbracelet/bubbles/spinner"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"hop.top/upgrade"
)

// CheckDoneMsg is sent to the parent program when the background check completes.
type CheckDoneMsg struct {
	Result *upgrade.Result
}

// StartCheckCmd returns a Bubble Tea command that checks for updates in the
// background and sends CheckDoneMsg when done.
func StartCheckCmd(c *upgrade.Checker) tea.Cmd {
	return func() tea.Msg {
		r := c.Check(context.Background())
		return CheckDoneMsg{Result: r}
	}
}

// Badge is a minimal Bubble Tea model that renders an "update available"
// badge. Embed it in your root model to get startup notifications.
//
//	type Model struct {
//	    badge tui.Badge
//	    ...
//	}
//
//	func (m Model) Init() tea.Cmd { return m.badge.Init() }
//	func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
//	    var cmd tea.Cmd
//	    m.badge, cmd = m.badge.Update(msg)
//	    return m, cmd
//	}
//	func (m Model) View() string { return m.badge.View() + yourContent }
type Badge struct {
	checker *upgrade.Checker
	result  *upgrade.Result
	spin    spinner.Model
	loading bool

	// Styles — override as needed.
	BadgeStyle  lipgloss.Style
	NoticeStyle lipgloss.Style
}

// NewBadge returns a Badge wired to checker.
func NewBadge(c *upgrade.Checker) Badge {
	sp := spinner.New()
	sp.Spinner = spinner.Dot

	return Badge{
		checker: c,
		spin:    sp,
		loading: true,
		BadgeStyle: lipgloss.NewStyle().
			Foreground(lipgloss.Color("205")).
			Bold(true).
			Padding(0, 1),
		NoticeStyle: lipgloss.NewStyle().
			Foreground(lipgloss.Color("214")).
			Italic(true),
	}
}

// Init starts the background version check and the spinner.
func (b Badge) Init() tea.Cmd {
	return tea.Batch(b.spin.Tick, StartCheckCmd(b.checker))
}

// Update handles CheckDoneMsg and spinner ticks.
func (b Badge) Update(msg tea.Msg) (Badge, tea.Cmd) {
	switch m := msg.(type) {
	case CheckDoneMsg:
		b.loading = false
		b.result = m.Result
		return b, nil
	case spinner.TickMsg:
		if b.loading {
			var cmd tea.Cmd
			b.spin, cmd = b.spin.Update(m)
			return b, cmd
		}
	}
	return b, nil
}

// View renders the badge. Returns "" when no update or still loading.
func (b Badge) View() string {
	if b.loading {
		return "" // silent while checking
	}
	if b.result == nil || b.result.Err != nil || !b.result.UpdateAvail {
		return ""
	}
	badge := b.BadgeStyle.Render("↑ UPDATE")
	notice := b.NoticeStyle.Render(
		fmt.Sprintf(" %s → %s", b.result.Current, b.result.Latest),
	)
	return badge + notice + "\n"
}
