package upgrade_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"hop.top/upgrade"
)

func TestChecker_CustomURL(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]string{ //nolint:errcheck
			"version": "2.0.0",
			"url":     "http://example.com/binary",
			"notes":   "Major update",
		})
	}))
	defer srv.Close()

	dir := t.TempDir()
	c := upgrade.New(
		upgrade.WithBinary("tool", "1.0.0"),
		upgrade.WithReleaseURL(srv.URL),
		upgrade.WithStateDir(dir),
	)

	r := c.Check(context.Background())
	if r.Err != nil {
		t.Fatal(r.Err)
	}
	if !r.UpdateAvail {
		t.Error("expected update available")
	}
	if r.Latest != "2.0.0" {
		t.Errorf("latest = %q", r.Latest)
	}
}

func TestChecker_NoUpdate(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]string{ //nolint:errcheck
			"version": "1.0.0",
			"url":     "http://example.com/binary",
		})
	}))
	defer srv.Close()

	dir := t.TempDir()
	c := upgrade.New(
		upgrade.WithBinary("tool", "1.0.0"),
		upgrade.WithReleaseURL(srv.URL),
		upgrade.WithStateDir(dir),
	)

	r := c.Check(context.Background())
	if r.Err != nil {
		t.Fatal(r.Err)
	}
	if r.UpdateAvail {
		t.Error("expected no update")
	}
}

func TestChecker_CacheTTL(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		json.NewEncoder(w).Encode(map[string]string{ //nolint:errcheck
			"version": "2.0.0",
			"url":     "http://example.com/binary",
		})
	}))
	defer srv.Close()

	dir := t.TempDir()
	c := upgrade.New(
		upgrade.WithBinary("tool", "1.0.0"),
		upgrade.WithReleaseURL(srv.URL),
		upgrade.WithStateDir(dir),
		// large TTL → second call should hit cache
	)

	c.Check(context.Background())
	c.Check(context.Background())

	if calls != 1 {
		t.Errorf("expected 1 HTTP call (cache hit on second); got %d", calls)
	}
}
